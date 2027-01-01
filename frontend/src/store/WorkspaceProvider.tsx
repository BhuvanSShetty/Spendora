import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type {
  Account,
  Budget,
  Category,
  Toast,
  Transaction,
  TransactionDraft,
  WorkspaceData,
} from '../types';
import { localToday } from '../lib/dates';
import { ApiClient, ApiError, readMobileAccessToken, saveMobileAccessToken } from '../lib/api';
import type { Density } from '../lib/display';
import { updateCachedData } from '../lib/queryCache';
import { copyBudgetLimits } from '../lib/budgetCopy';
import type { BudgetCopyResult } from '../lib/budgetCopy';

const densityKey = 'spendora.density';

const emptyWorkspace: WorkspaceData = {
  transactions: [],
  categories: [],
  accounts: [],
  budgets: [],
  credentials: [],
  captures: [],
  profile: { name: '', timezone: '', captureEnabled: false, photoVersion: 0, photoStorageEnabled: false },
};

interface WorkspaceContextValue {
  data: WorkspaceData;
  photoUrl: string;
  density: Density;
  setDensity: (density: Density) => void;
  reminderApi: Pick<
    ApiClient,
    | 'getReminder'
    | 'saveReminder'
    | 'sendReminderVerification'
    | 'confirmReminderVerification'
    | 'sendTestReminder'
  > | null;
  captureApi: Pick<ApiClient, 'getCaptureMessage' | 'dismissCapture'> | null;
  gmailApi: Pick<ApiClient, 'gmailStatus' | 'connectGmail' | 'syncGmail' | 'disconnectGmail'> | null;
  loanApi: Pick<
    ApiClient,
    'listLoans' | 'createLoan' | 'listLoanRepayments' | 'recordLoanRepayment'
  > | null;
  sessionId: string;
  signedIn: boolean;
  restoringSession: boolean;
  sessionError: string;
  retrySession: () => void;
  month: string;
  setMonth: (month: string) => void;
  busy: boolean;
  connectedAt: string | null;
  toasts: Toast[];
  notify: (title: string, detail?: string, tone?: Toast['tone']) => void;
  dismissToast: (id: string) => void;
  connect: (token: string) => Promise<void>;
  disconnect: () => Promise<void>;
  refresh: () => Promise<void>;
  setDisplayName: (name: string) => Promise<void>;
  setProfilePhoto: (photo: Blob | null) => Promise<void>;
  saveTransaction: (draft: TransactionDraft, existing?: Transaction) => Promise<void>;
  deleteTransaction: (transaction: Transaction) => Promise<void>;
  confirmTransaction: (
    transaction: Transaction,
    categoryId: string,
    remarks: string,
    kind?: Transaction['kind'],
    accountId?: string | null,
    beforeUpdate?: () => Promise<void>,
  ) => Promise<void>;
  saveBudget: (categoryId: string, limitMinor: number) => Promise<void>;
  copyBudgets: (sourceMonth: string, replace: boolean) => Promise<BudgetCopyResult>;
  createCategory: (input: Omit<Category, 'id'>) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  renameCategory: (id: string, name: string) => Promise<void>;
  setCategoryColor: (id: string, color: string) => Promise<void>;
  createAccount: (input: Omit<Account, 'id'>) => Promise<void>;
  setAccountReference: (id: string, reference: string) => Promise<void>;
  createCredential: (name: string) => Promise<string>;
  revokeCredential: (id: string) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  // Display preferences are stored locally and do not depend on sign-in.
  const [density, setDensity] = useState<Density>(() => {
    try {
      return localStorage.getItem(densityKey) === 'compact' ? 'compact' : 'comfortable';
    } catch {
      return 'comfortable';
    }
  });

  // Each session has its own query cache and workspace state.
  const [sessionId, setSessionId] = useState(() => crypto.randomUUID());
  const workspaceKey = ['workspace', sessionId] as const;
  const [signedIn, setSignedIn] = useState(false);
  const [restoringSession, setRestoringSession] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [month, setSelectedMonth] = useState(() => localToday().slice(0, 7));
  const [busy, setBusy] = useState(false);
  const [connectedAt, setConnectedAt] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [photoUrl, setPhotoUrl] = useState('');

  // Refs track ongoing requests without triggering a render.
  const client = useRef<ApiClient | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const monthRequestId = useRef(0);
  const nameRevision = useRef(0);
  const photoRevision = useRef(0);

  const workspace = useQuery({
    queryKey: workspaceKey,
    queryFn: () => {
      const api = client.current;
      if (!api) throw new Error('Sign in to your workspace first.');
      return api.load(month);
    },
    enabled: signedIn && !!client.current,
    refetchOnMount: false,
  });

  const data = workspace.data ?? emptyWorkspace;

  useEffect(() => {
    let active = true;
    let url = '';
    setPhotoUrl('');
    const api = client.current;
    if (signedIn && data.profile.photoVersion && api) {
      void api.getProfilePhoto().then((photo) => {
        if (!active) return;
        url = URL.createObjectURL(photo);
        setPhotoUrl(url);
      }).catch(() => { /* Keep the initials visible if the image cannot be loaded. */ });
    }
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [signedIn, sessionId, data.profile.photoVersion]);

  function setData(update: WorkspaceData | ((current: WorkspaceData) => WorkspaceData)) {
    queryClient.setQueryData<WorkspaceData>(workspaceKey, (current) =>
      typeof update === 'function' ? update(current ?? emptyWorkspace) : update,
    );
  }

  async function updateWorkspace(update: (current: WorkspaceData) => WorkspaceData) {
    // A request started before a successful save must not overwrite the saved result.
    const api = client.current;
    await updateCachedData<WorkspaceData>(
      queryClient,
      workspaceKey,
      () => !!api && client.current === api,
      update,
    );
  }

  function notify(title: string, detail?: string, tone: Toast['tone'] = 'success') {
    const id = crypto.randomUUID();
    setToasts((items) => [...items.slice(-2), { id, title, detail, tone }]);
    timers.current.push(
      setTimeout(() => setToasts((items) => items.filter((item) => item.id !== id)), 5500),
    );
  }

  // Clear outstanding notification timers when the workspace unmounts.
  useEffect(() => {
    return () => {
      timers.current.forEach(clearTimeout);
    };
  }, []);

  // Apply the row-density preference before the browser paints.
  useLayoutEffect(() => {
    document.documentElement.dataset.density = density;
    try {
      localStorage.setItem(densityKey, density);
    } catch {
      /* The selection still applies for this session. */
    }
  }, [density]);

  // Restore the signed-in session and its workspace data on startup.
  useEffect(() => {
    if (!restoringSession) return;
    let active = true;

    async function restore() {
      try {
        const token = readMobileAccessToken() || (await new ApiClient('').restoreSession());
        if (!active) return;

        const api = new ApiClient(token);
        const liveData = await queryClient.fetchQuery({
          queryKey: workspaceKey,
          queryFn: () => api.load(month),
          staleTime: 0,
        });
        if (!active) return;

        client.current = api;
        setData(liveData);
        setSignedIn(true);
        setConnectedAt(new Date().toISOString());
      } catch (error) {
        if (active && !(error instanceof ApiError && error.status === 401)) {
          setSessionError(
            'Couldn’t restore your session. Check that Spendora is running and try again.',
          );
        }
      } finally {
        if (active) setRestoringSession(false);
      }
    }

    void restore();

    return () => {
      active = false;
    };
  }, [month, restoringSession]);

  function retrySession() {
    setSessionError('');
    setRestoringSession(true);
  }

  function setMonth(nextMonth: string) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(nextMonth)) return;
    const api = client.current;
    if (!api) {
      setSelectedMonth(nextMonth);
      return;
    }
    // Ignore an older response if the user switches months or accounts again.
    const requestId = ++monthRequestId.current;
    setBusy(true);
    void queryClient.cancelQueries({ queryKey: workspaceKey });
    queryClient
      .fetchQuery({
        queryKey: ['budgets', sessionId, nextMonth],
        queryFn: () => api.budgets(nextMonth),
      })
      .then(async (budgets) => {
        await queryClient.cancelQueries({ queryKey: workspaceKey });
        if (client.current === api && requestId === monthRequestId.current) {
          setData((current) => ({
            ...current,
            budgets: [...current.budgets.filter((item) => item.month !== nextMonth), ...budgets],
          }));
          setSelectedMonth(nextMonth);
        }
      })
      .catch((error: Error) => {
        if (client.current === api && requestId === monthRequestId.current) {
          notify('Could not load this month’s budgets', error.message, 'error');
        }
      })
      .finally(() => {
        if (requestId === monthRequestId.current) setBusy(false);
      });
  }

  async function connect(token: string) {
    if (!token.trim()) throw new Error('Enter your account access token.');
    if (token.trim().startsWith('et_capture_'))
      throw new Error(
        'A Shortcut key cannot read your workspace. Use a full account access token.',
      );
    setBusy(true);
    try {
      const api = new ApiClient(token.trim());
      const liveData = await queryClient.fetchQuery({
        queryKey: workspaceKey,
        queryFn: () => api.load(month),
        staleTime: 0,
      });
      client.current = api;
      saveMobileAccessToken(token.trim());
      setData(liveData);
      setSignedIn(true);
      setConnectedAt(new Date().toISOString());
      notify('Workspace connected', 'You’re now viewing your own records.');
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    try {
      await client.current?.signOut();
    } catch (error) {
      notify('Could not sign out', (error as Error).message, 'error');
      return;
    }
    client.current = null;
    setSignedIn(false);
    await queryClient.cancelQueries();
    queryClient.clear();
    setSessionId(crypto.randomUUID());
    monthRequestId.current++;
    setConnectedAt(null);
    setBusy(false);
    setToasts([]);
  }

  async function refresh() {
    const api = client.current;
    if (!api) return;
    setBusy(true);
    const revision = nameRevision.current;
    const photoRevisionAtStart = photoRevision.current;
    try {
      await queryClient.cancelQueries({ queryKey: workspaceKey });
      const next = await queryClient.fetchQuery({
        queryKey: workspaceKey,
        queryFn: () => api.load(month),
        staleTime: 0,
      });
      if (client.current === api) {
        const keepSavedName = revision !== nameRevision.current;
        const keepSavedPhoto = photoRevisionAtStart !== photoRevision.current;
        setData((current) => ({
          ...next,
          profile: {
            ...next.profile,
            ...(keepSavedName ? { name: current.profile.name } : {}),
            ...(keepSavedPhoto ? { photoVersion: current.profile.photoVersion } : {}),
          },
        }));
        queryClient.removeQueries({ queryKey: ['budgets', sessionId] });
        void queryClient.invalidateQueries({ queryKey: ['loans', sessionId] });
        void queryClient.invalidateQueries({ queryKey: ['reminders', sessionId] });
        setConnectedAt(new Date().toISOString());
        notify('Workspace refreshed');
      }
    } finally {
      setBusy(false);
    }
  }

  async function setDisplayName(name: string) {
    const api = client.current;
    if (!api) throw new Error('Sign in to your workspace first.');
    const saved = await api.setDisplayName(name);
    if (client.current !== api) return;
    nameRevision.current++;
    await updateWorkspace((current) => ({
      ...current,
      profile: { ...current.profile, name: saved },
    }));
    notify('Display name updated');
  }

  async function setProfilePhoto(photo: Blob | null) {
    const api = client.current;
    if (!api) throw new Error('Sign in to your workspace first.');
    const version = photo ? await api.saveProfilePhoto(photo) : await api.removeProfilePhoto();
    if (client.current !== api) return;
    photoRevision.current++;
    await updateWorkspace((current) => ({
      ...current, profile: { ...current.profile, photoVersion: version },
    }));
    notify(photo ? 'Profile photo updated' : 'Profile photo removed');
  }

  async function saveTransaction(draft: TransactionDraft, existing?: Transaction, beforeUpdate?: () => Promise<void>) {
    const api = client.current;
    if (!api) throw new Error('Sign in to your workspace first.');
    const saved: Transaction = await api.saveTransaction(draft, existing);
    if (client.current !== api) return;
    if (beforeUpdate) await beforeUpdate();
    if (client.current !== api) return;
    await updateWorkspace((current) => ({
      ...current,
      transactions: [saved, ...current.transactions.filter((item) => item.id !== saved.id)],
    }));
    notify(
      existing ? 'Transaction updated' : 'Expense added',
      'Your charts and budgets have been updated.',
    );
  }

  async function deleteTransaction(transaction: Transaction) {
    const api = client.current;
    if (!api) throw new Error('Sign in to your workspace first.');
    await api.deleteTransaction(transaction);
    if (client.current !== api) return;
    await updateWorkspace((current) => ({
      ...current,
      transactions: current.transactions.filter((item) => item.id !== transaction.id),
    }));
    notify('Transaction removed');
  }

  async function confirmTransaction(
    transaction: Transaction,
    categoryId: string,
    remarks: string,
    kind: Transaction['kind'] = transaction.kind,
    accountId: string | null = transaction.accountId,
    beforeUpdate?: () => Promise<void>,
  ) {
    await saveTransaction(
      { ...transaction, kind, categoryId: categoryId || null, accountId, remarks, reviewStatus: 'confirmed' },
      transaction,
      beforeUpdate,
    );
  }

  async function saveBudget(categoryId: string, limitMinor: number) {
    const existing = data.budgets.find(
      (item) => item.categoryId === categoryId && item.month === month,
    );
    const api = client.current;
    if (!api) throw new Error('Sign in to your workspace first.');
    const saved: Budget = await api.saveBudget(
      categoryId,
      month,
      limitMinor,
      existing?.version ?? 0,
    );
    if (client.current !== api) return;
    await updateWorkspace((current) => ({
      ...current,
      budgets: [
        ...current.budgets.filter(
          (item) => !(item.categoryId === categoryId && item.month === month),
        ),
        saved,
      ],
    }));
    await queryClient.cancelQueries({ queryKey: ['budgets', sessionId, month], exact: true });
    if (client.current !== api) return;
    queryClient.setQueryData<Budget[]>(['budgets', sessionId, month], (items) => [
      ...(items ?? []).filter((item) => item.categoryId !== categoryId),
      saved,
    ]);
    notify('Budget updated');
  }

  async function copyBudgets(sourceMonth: string, replace: boolean): Promise<BudgetCopyResult> {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(sourceMonth) || sourceMonth === month)
      throw new Error('Choose a different source month.');
    const api = client.current;
    if (!api) throw new Error('Sign in to your workspace first.');
    setBusy(true);
    try {
      // Always read both months fresh so existing limits and their versions are current.
      const [source, destination] = await Promise.all([
        api.budgets(sourceMonth),
        api.budgets(month),
      ]);
      if (client.current !== api)
        throw new Error('The workspace disconnected before copying began.');
      await queryClient.cancelQueries({ queryKey: ['budgets', sessionId, month], exact: true });
      if (client.current !== api)
        throw new Error('The workspace disconnected before copying began.');
      queryClient.setQueryData(['budgets', sessionId, month], destination);
      await updateWorkspace((current) => ({
        ...current,
        budgets: [...current.budgets.filter((item) => item.month !== month), ...destination],
      }));
      if (client.current !== api)
        throw new Error('The workspace disconnected before copying began.');
      const available = new Set(
        data.categories
          .filter((category) => category.kind === 'expense')
          .map((category) => category.id),
      );
      const result = await copyBudgetLimits(
        source,
        destination,
        available,
        replace,
        async (item, version) => {
          if (client.current !== api) throw new Error('The workspace disconnected while copying.');
          const saved = await api.saveBudget(item.categoryId, month, item.limitMinor, version);
          if (client.current !== api) throw new Error('The workspace disconnected while copying.');
          await updateWorkspace((current) => ({
            ...current,
            budgets: [
              ...current.budgets.filter(
                (budget) => !(budget.categoryId === saved.categoryId && budget.month === month),
              ),
              saved,
            ],
          }));
          if (client.current !== api) throw new Error('The workspace disconnected while copying.');
          queryClient.setQueryData<Budget[]>(['budgets', sessionId, month], (items) => [
            ...(items ?? []).filter((budget) => budget.categoryId !== saved.categoryId),
            saved,
          ]);
        },
      );
      if (result.error && client.current === api) {
        // A failed request may have reached the server; reconcile before allowing a retry.
        try {
          const latest = await api.budgets(month);
          if (client.current === api) {
            queryClient.setQueryData(['budgets', sessionId, month], latest);
            await updateWorkspace((current) => ({
              ...current,
              budgets: [...current.budgets.filter((item) => item.month !== month), ...latest],
            }));
          }
        } catch {
          result.refreshFailed = true;
        }
      }
      return result;
    } finally {
      setBusy(false);
    }
  }

  async function createCategory(input: Omit<Category, 'id'>) {
    const api = client.current;
    if (!api) throw new Error('Sign in to your workspace first.');
    const saved = await api.createCategory(input);
    if (client.current !== api) return;
    await updateWorkspace((current) => ({
      ...current,
      categories: [...current.categories, saved],
    }));
    notify('Category added');
  }

  async function deleteCategory(id: string) {
    const api = client.current;
    if (!api) throw new Error('Sign in to your workspace first.');
    await api.deleteCategory(id);
    if (client.current !== api) return;
    // Old month requests must not restore budgets removed on the server.
    monthRequestId.current++;
    await queryClient.cancelQueries({ queryKey: ['budgets', sessionId] });
    if (client.current !== api) return;
    await updateWorkspace((current) => ({
      ...current,
      categories: current.categories.filter((category) => category.id !== id),
      budgets: current.budgets.filter((budget) => budget.categoryId !== id),
      transactions: current.transactions.map((transaction) =>
        transaction.categoryId === id
          ? { ...transaction, categoryId: null, version: transaction.version + 1 }
          : transaction,
      ),
    }));
    if (client.current !== api) return;
    queryClient.removeQueries({ queryKey: ['budgets', sessionId] });
    setBusy(false);
    notify('Category deleted', 'Transactions were kept as uncategorised.');
  }

  async function renameCategory(id: string, name: string) {
    const api = client.current;
    if (!api) throw new Error('Sign in to your workspace first.');
    const saved = await api.renameCategory(id, name);
    if (client.current !== api) return;
    await updateWorkspace((current) => ({
      ...current,
      categories: current.categories.map((item) => (item.id === id ? saved : item)),
    }));
    notify('Category name updated');
  }

  async function setCategoryColor(id: string, color: string) {
    const api = client.current;
    if (!api) throw new Error('Sign in to your workspace first.');
    const saved = await api.setCategoryColor(id, color);
    if (client.current !== api) return;
    await updateWorkspace((current) => ({
      ...current,
      categories: current.categories.map((item) => (item.id === id ? saved : item)),
    }));
    notify('Category colour updated');
  }

  async function createAccount(input: Omit<Account, 'id'>) {
    const api = client.current;
    if (!api) throw new Error('Sign in to your workspace first.');
    const saved = await api.createAccount(input);
    if (client.current !== api) return;
    await updateWorkspace((current) => ({ ...current, accounts: [...current.accounts, saved] }));
    notify('Account added');
  }

  async function setAccountReference(id: string, reference: string) {
    const api = client.current;
    if (!api) throw new Error('Sign in to your workspace first.');
    const saved = await api.setAccountReference(id, reference);
    if (client.current !== api) return;
    await updateWorkspace((current) => ({ ...current, accounts: current.accounts.map((account) => account.id === id ? saved : account) }));
    notify('Account updated');
  }

  async function createCredential(name: string) {
    const api = client.current;
    if (!api) throw new Error('Sign in to your workspace first.');
    const result = await api.createCredential(name);
    if (client.current !== api)
      throw new Error('The workspace disconnected before this request finished.');
    await updateWorkspace((current) => ({
      ...current,
      credentials: [result.credential, ...current.credentials],
    }));
    return result.token;
  }

  async function revokeCredential(id: string) {
    const api = client.current;
    if (!api) throw new Error('Sign in to your workspace first.');
    await api.revokeCredential(id);
    if (client.current !== api) return;
    await updateWorkspace((current) => ({
      ...current,
      credentials: current.credentials.map((item) =>
        item.id === id ? { ...item, revokedAt: new Date().toISOString() } : item,
      ),
    }));
    notify('Connection key revoked');
  }

  return (
    <WorkspaceContext.Provider
      value={{
        data,
        photoUrl,
        density,
        setDensity,
        reminderApi: client.current,
        captureApi: client.current,
        gmailApi: client.current,
        loanApi: client.current,
        sessionId,
        signedIn,
        restoringSession,
        sessionError,
        retrySession,
        month,
        setMonth,
        busy,
        connectedAt,
        toasts,
        notify,
        dismissToast: (id) => setToasts((items) => items.filter((item) => item.id !== id)),
        connect,
        disconnect,
        refresh,
        setDisplayName,
        setProfilePhoto,
        saveTransaction,
        deleteTransaction,
        confirmTransaction,
        saveBudget,
        copyBudgets,
        createCategory,
        deleteCategory,
        renameCategory,
        setCategoryColor,
        createAccount,
        setAccountReference,
        createCredential,
        revokeCredential,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('WorkspaceProvider is required.');
  return context;
}
