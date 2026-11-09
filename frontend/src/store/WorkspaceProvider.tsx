import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Account, Budget, Category, Credential, Loan, Mode, Toast, Transaction, TransactionDraft, WorkspaceData } from '../types';
import { createDemoWorkspace } from '../data/demo';
import { ApiClient } from '../lib/api';

const STORAGE_KEY = 'spendora.demo.v1';

function readDemo(): WorkspaceData {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const data = JSON.parse(saved) as WorkspaceData;
      if (Array.isArray(data.transactions) && Array.isArray(data.categories) && Array.isArray(data.budgets) && Array.isArray(data.loans) && Array.isArray(data.accounts) && Array.isArray(data.credentials) && data.profile && data.transactions.every((item) => Number.isSafeInteger(item.amountMinor) && item.amountMinor > 0)) return { ...data, captures: data.captures ?? [] };
    }
  } catch { /* A fresh demo is safer than a partially corrupted dataset. */ }
  return createDemoWorkspace();
}

interface WorkspaceContextValue {
  data: WorkspaceData;
  mode: Mode;
  month: string;
  setMonth: (month: string) => void;
  busy: boolean;
  connectedAt: string | null;
  toasts: Toast[];
  notify: (title: string, detail?: string, tone?: Toast['tone']) => void;
  dismissToast: (id: string) => void;
  connect: (token: string) => Promise<void>;
  disconnect: () => void;
  refresh: () => Promise<void>;
  saveTransaction: (draft: TransactionDraft, existing?: Transaction) => Promise<void>;
  deleteTransaction: (transaction: Transaction) => Promise<void>;
  confirmTransaction: (transaction: Transaction, categoryId: string, remarks: string) => Promise<void>;
  saveBudget: (categoryId: string, limitMinor: number) => Promise<void>;
  createCategory: (input: Omit<Category, 'id'>) => Promise<void>;
  createAccount: (input: Omit<Account, 'id'>) => Promise<void>;
  saveLoan: (loan: Omit<Loan, 'id'>, existing?: Loan) => void;
  settleLoan: (loan: Loan) => void;
  createCredential: (name: string) => Promise<string>;
  revokeCredential: (id: string) => Promise<void>;
  resetDemo: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<WorkspaceData>(readDemo);
  const [mode, setMode] = useState<Mode>('demo');
  const [month, setSelectedMonth] = useState('2026-11');
  const [busy, setBusy] = useState(false);
  const [connectedAt, setConnectedAt] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const client = useRef<ApiClient | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const storageWarning = useRef(false);
  const monthRequest = useRef(0);

  function notify(title: string, detail?: string, tone: Toast['tone'] = 'success') {
    const id = crypto.randomUUID();
    setToasts((items) => [...items.slice(-2), { id, title, detail, tone }]);
    timers.current.push(setTimeout(() => setToasts((items) => items.filter((item) => item.id !== id)), 5500));
  }

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    try { document.documentElement.dataset.density = localStorage.getItem('spendora.density') === 'compact' ? 'compact' : 'comfortable'; }
    catch { document.documentElement.dataset.density = 'comfortable'; }
  }, []);
  useEffect(() => {
    if (mode !== 'demo') return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
    catch { if (!storageWarning.current) { storageWarning.current = true; notify('Browser storage is unavailable', 'Changes will remain in this tab only.', 'info'); } }
  }, [data, mode]);

  function setMonth(next: string) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(next)) return;
    const api = client.current;
    if (!api) { setSelectedMonth(next); return; }
    const request = ++monthRequest.current;
    if (api) {
      setBusy(true);
      api.budgets(next).then((budgets) => {
        if (client.current === api && request === monthRequest.current) {
          setData((current) => ({ ...current, budgets: [...current.budgets.filter((item) => item.month !== next), ...budgets] }));
          setSelectedMonth(next);
        }
      }).catch((error: Error) => { if (client.current === api && request === monthRequest.current) notify('Could not load this month’s budgets', error.message, 'error'); }).finally(() => { if (request === monthRequest.current) setBusy(false); });
    }
  }

  async function connect(token: string) {
    if (!token.trim()) throw new Error('Enter your account access token.');
    if (token.trim().startsWith('et_capture_')) throw new Error('A Shortcut key cannot read your workspace. Use a full account access token.');
    setBusy(true);
    try {
      const api = new ApiClient(token.trim());
      const liveData = await api.load(month);
      client.current = api;
      setData(liveData); setMode('live'); setConnectedAt(new Date().toISOString());
      notify('Workspace connected', 'You’re now viewing your own records.');
    } finally { setBusy(false); }
  }

  function disconnect() {
    client.current = null; setMode('demo'); setData(readDemo()); setConnectedAt(null);
    notify('Workspace disconnected', 'Your local demo is ready to explore.', 'info');
  }

  async function refresh() {
    const api = client.current;
    if (!api) { notify('Everything is up to date', 'Demo changes are saved in this browser.'); return; }
    setBusy(true);
    try { const next = await api.load(month); if (client.current === api) { setData(next); setConnectedAt(new Date().toISOString()); notify('Workspace refreshed'); } }
    finally { setBusy(false); }
  }

  async function saveTransaction(draft: TransactionDraft, existing?: Transaction) {
    const api = client.current;
    const saved: Transaction = api ? await api.saveTransaction(draft, existing) : { ...draft, id: existing?.id ?? crypto.randomUUID(), postingStatus: existing?.postingStatus ?? 'posted', version: (existing?.version ?? 0) + 1 };
    if (client.current !== api) return;
    setData((current) => ({ ...current, transactions: [saved, ...current.transactions.filter((item) => item.id !== saved.id)] }));
    notify(existing ? 'Transaction updated' : 'Expense added', 'Your charts and budgets have been updated.');
  }

  async function deleteTransaction(transaction: Transaction) {
    const api = client.current;
    if (api) await api.deleteTransaction(transaction);
    if (client.current !== api) return;
    setData((current) => ({ ...current, transactions: current.transactions.filter((item) => item.id !== transaction.id) }));
    notify('Transaction removed');
  }

  async function confirmTransaction(transaction: Transaction, categoryId: string, remarks: string) {
    await saveTransaction({ ...transaction, categoryId: categoryId || null, remarks, reviewStatus: 'confirmed' }, transaction);
  }

  async function saveBudget(categoryId: string, limitMinor: number) {
    const existing = data.budgets.find((item) => item.categoryId === categoryId && item.month === month);
    const api = client.current;
    const saved: Budget = api ? await api.saveBudget(categoryId, month, limitMinor, existing?.version ?? 0) : { categoryId, month, limitMinor, version: (existing?.version ?? 0) + 1 };
    if (client.current !== api) return;
    setData((current) => ({ ...current, budgets: [...current.budgets.filter((item) => !(item.categoryId === categoryId && item.month === month)), saved] }));
    notify('Budget updated');
  }

  function saveLoan(input: Omit<Loan, 'id'>, existing?: Loan) {
    if (mode !== 'demo') { notify('Loan sync isn’t connected yet', 'This feature is available in the demo workspace.', 'info'); return; }
    const loan = { ...input, id: existing?.id ?? crypto.randomUUID() };
    setData((current) => ({ ...current, loans: [loan, ...current.loans.filter((item) => item.id !== loan.id)] }));
    notify('Loan record saved');
  }

  async function createCategory(input: Omit<Category, 'id'>) {
    const api = client.current;
    const saved = api ? await api.createCategory(input) : { ...input, id: crypto.randomUUID() };
    if (client.current !== api) return;
    setData((current) => ({ ...current, categories: [...current.categories, saved] }));
    notify('Category added');
  }

  async function createAccount(input: Omit<Account, 'id'>) {
    const api = client.current;
    const saved = api ? await api.createAccount(input) : { ...input, id: crypto.randomUUID() };
    if (client.current !== api) return;
    setData((current) => ({ ...current, accounts: [...current.accounts, saved] }));
    notify('Account added');
  }

  function settleLoan(loan: Loan) { saveLoan({ ...loan, repaidMinor: loan.amountMinor }, loan); }

  async function createCredential(name: string) {
    const api = client.current;
    if (api) {
      const result = await api.createCredential(name);
      if (client.current !== api) throw new Error('The workspace disconnected before this request finished.');
      setData((current) => ({ ...current, credentials: [result.credential, ...current.credentials] }));
      return result.token;
    }
    const item: Credential = { id: crypto.randomUUID(), name, prefix: 'demo_capture_', expiresAt: '2027-12-05T00:00:00Z', revokedAt: null, lastUsedAt: null };
    setData((current) => ({ ...current, credentials: [item, ...current.credentials] }));
    return 'demo_capture_sample_only_not_a_real_api_key';
  }

  async function revokeCredential(id: string) {
    const api = client.current;
    if (api) await api.revokeCredential(id);
    if (client.current !== api) return;
    setData((current) => ({ ...current, credentials: current.credentials.map((item) => item.id === id ? { ...item, revokedAt: new Date().toISOString() } : item) }));
    notify('Connection key revoked');
  }

  function resetDemo() {
    if (mode !== 'demo') return;
    setData(createDemoWorkspace()); setSelectedMonth('2026-11'); notify('Demo reset', 'The original sample records are restored.');
  }

  return <WorkspaceContext.Provider value={{ data, mode, month, setMonth, busy, connectedAt, toasts, notify, dismissToast: (id) => setToasts((items) => items.filter((item) => item.id !== id)), connect, disconnect, refresh, saveTransaction, deleteTransaction, confirmTransaction, saveBudget, createCategory, createAccount, saveLoan, settleLoan, createCredential, revokeCredential, resetDemo }}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('WorkspaceProvider is required.');
  return context;
}
