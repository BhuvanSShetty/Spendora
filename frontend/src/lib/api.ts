import type {
  Account,
  Budget,
  Category,
  Credential,
  Loan,
  LoanDraft,
  LoanRepayment,
  LoanRepaymentDraft,
  Transaction,
  TransactionDraft,
  WorkspaceData,
} from '../types';

type RecordJSON = Record<string, unknown>;

const mobileSessionKey = 'spendora.mobile.access';

export function readMobileAccessToken(): string {
  try {
    return window.matchMedia('(pointer: coarse) and (max-width: 900px)').matches
      ? sessionStorage.getItem(mobileSessionKey) || ''
      : '';
  } catch {
    return '';
  }
}

export function saveMobileAccessToken(token: string): void {
  try {
    if (!token) sessionStorage.removeItem(mobileSessionKey);
    else if (window.matchMedia('(pointer: coarse) and (max-width: 900px)').matches)
      sessionStorage.setItem(mobileSessionKey, token);
  } catch {
    /* The refresh cookie remains available. */
  }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function minor(value: unknown): number {
  if (typeof value !== 'string' || !/^\d+$/.test(value))
    throw new Error('The server returned an invalid money value.');
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount > 1_000_000_000_000)
    throw new Error('The server money value exceeds the supported range.');
  return amount;
}

function transaction(record: RecordJSON): Transaction {
  return {
    id: String(record.id),
    accountId: record.account_id as string | null,
    categoryId: record.category_id as string | null,
    amountMinor: minor(record.amount_minor),
    currency: 'INR',
    kind: record.kind as Transaction['kind'],
    date: String(record.transaction_date),
    merchant: String(record.merchant ?? ''),
    remarks: String(record.remarks ?? ''),
    reviewStatus: record.review_status as Transaction['reviewStatus'],
    postingStatus: record.posting_status as Transaction['postingStatus'],
    version: Number(record.version),
  };
}

function budget(record: RecordJSON): Budget {
  return {
    categoryId: String(record.category_id),
    month: String(record.month),
    limitMinor: minor(record.limit_minor),
    version: Number(record.version),
  };
}

function loan(record: RecordJSON): Loan {
  return {
    id: String(record.id),
    name: String(record.name),
    direction: record.direction as Loan['direction'],
    amountMinor: minor(record.amount_minor),
    repaidMinor: minor(record.repaid_minor),
    date: String(record.loan_date),
    note: String(record.note ?? ''),
  };
}

function loanRepayment(record: RecordJSON): LoanRepayment {
  return {
    id: String(record.id),
    amountMinor: minor(record.amount_minor),
    date: String(record.payment_date),
    note: String(record.note ?? ''),
  };
}

function credential(record: RecordJSON): Credential {
  return {
    id: String(record.id),
    name: String(record.name),
    prefix: String(record.prefix),
    expiresAt: String(record.expires_at),
    lastUsedAt: record.last_used_at as string | null,
    revokedAt: record.revoked_at as string | null,
  };
}

function draftBody(input: TransactionDraft) {
  return {
    account_id: input.accountId,
    category_id: input.categoryId,
    amount_minor: String(input.amountMinor),
    currency: input.currency,
    kind: input.kind,
    transaction_date: input.date,
    merchant: input.merchant,
    remarks: input.remarks,
    review_status: input.reviewStatus,
  };
}

export class ApiClient {
  private pendingKeys = new Map<string, string>();
  private base: string;
  private refreshing: Promise<string> | null = null;

  constructor(
    private token: string,
    base = import.meta.env.VITE_API_BASE_URL || '/api',
  ) {
    this.base = base.replace(/\/$/, '');
    if (!this.base.startsWith('/') || this.base.startsWith('//')) {
      const url = new URL(this.base);
      if (
        url.protocol !== 'https:' &&
        !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
      )
        throw new Error('The API must use HTTPS outside local development.');
    }
  }

  private async request<T>(path: string, init: RequestInit = {}, retried = false, responseType: 'json' | 'blob' = 'json'): Promise<T> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (init.signal?.aborted) abort();
    else init.signal?.addEventListener('abort', abort, { once: true });
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(`${this.base}${path}`, {
        ...init,
        signal: controller.signal,
        credentials: init.credentials ?? 'omit',
        headers: {
          'Content-Type': 'application/json',
          ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
          ...init.headers,
        },
      });
      if (response.status === 401 && this.token && !retried && !path.startsWith('/v1/auth/')) {
        this.refreshing ??= new ApiClient('').restoreSession().finally(() => {
          this.refreshing = null;
        });
        this.token = await this.refreshing;
        saveMobileAccessToken(this.token);
        return await this.request<T>(path, init, true, responseType);
      }
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        const message =
          response.status === 409
            ? 'This record changed, or a previous request is still being resolved. Refresh before trying again.'
            : payload?.error?.message || `The request failed (${response.status}).`;
        throw new ApiError(response.status, message);
      }
      if (response.status === 204) return undefined as T;
      if (responseType === 'blob') return (await response.blob()) as T;
      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new Error(
        'Could not reach your workspace. Check the connection and refresh before retrying a save.',
      );
    } finally {
      window.clearTimeout(timeout);
      init.signal?.removeEventListener('abort', abort);
    }
  }

  getCaptureMessage(id: string, signal?: AbortSignal) {
    return this.request<{ sender: string; message: string; message_received_at: string }>(
      `/v1/captures/${encodeURIComponent(id)}/message`,
      { signal },
    );
  }

  gmailStatus() {
    return this.request<{
      configured: boolean;
      connected: boolean;
      email: string;
      last_sync_at: string | null;
      syncing: boolean;
      sync_error: string;
    }>('/v1/integrations/gmail');
  }

  connectGmail(importHistory: boolean) {
    return this.request<{ url: string }>('/v1/integrations/gmail/connect', {
      method: 'POST',
      credentials: 'same-origin',
      body: JSON.stringify({ import_history: importHistory }),
    });
  }

  syncGmail() {
    return this.request<{ status: string }>('/v1/integrations/gmail/sync', { method: 'POST' });
  }

  disconnectGmail() {
    return this.request<{ disconnected: boolean; google_revoked: boolean }>('/v1/integrations/gmail', {
      method: 'DELETE',
    });
  }
  dismissCapture(id: string) {
    return this.request<void>(`/v1/captures/${encodeURIComponent(id)}/dismiss`, { method: 'POST' });
  }

  getReminder() {
    return this.request<{
      enabled: boolean;
      time: string;
      timezone: string;
      email: string;
      email_verified: boolean;
    }>('/v1/reminders');
  }
  saveReminder(input: { enabled: boolean; time: string; timezone: string }) {
    return this.request<{
      enabled: boolean;
      time: string;
      timezone: string;
      email: string;
      email_verified: boolean;
    }>('/v1/reminders', { method: 'PUT', body: JSON.stringify(input) });
  }
  sendReminderVerification() {
    return this.request<{ status: string }>('/v1/reminders/verification', { method: 'POST' });
  }
  sendTestReminder() {
    return this.request<{ status: string }>('/v1/reminders/test', { method: 'POST' });
  }
  confirmReminderVerification(code: string) {
    return this.request<{
      enabled: boolean;
      time: string;
      timezone: string;
      email: string;
      email_verified: boolean;
    }>('/v1/reminders/verification/confirm', { method: 'POST', body: JSON.stringify({ code }) });
  }

  signInStatus() {
    return this.request<{ local: boolean }>('/v1/auth/status');
  }

  requestPasswordReset(email: string) {
    return this.request<{ status: string }>('/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  resetPassword(token: string, password: string) {
    return this.request<{ status: string }>('/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    });
  }

  async restoreSession(): Promise<string> {
    const response = await this.request<{ access_token: string }>('/v1/auth/session', {
      credentials: 'same-origin',
    });
    return response.access_token;
  }

  async signIn(email: string, password: string) {
    const response = await this.request<{ access_token: string }>('/v1/auth/sign-in', {
      method: 'POST',
      credentials: 'same-origin',
      body: JSON.stringify({ email, password }),
    });
    return response.access_token;
  }

  async register(email: string, password: string) {
    const response = await this.request<{ access_token: string }>('/v1/auth/register', {
      method: 'POST',
      credentials: 'same-origin',
      body: JSON.stringify({ email, password }),
    });
    return response.access_token;
  }

  async signOut() {
    if (this.token && this.base.startsWith('/')) {
      await this.request<void>('/v1/auth/sign-out', { method: 'POST', credentials: 'same-origin' });
    }
    saveMobileAccessToken('');
  }

  private async loadAllTransactions(): Promise<Transaction[]> {
    const transactions: Transaction[] = [];
    let cursor = '';
    let pages = 0;

    do {
      const result = await this.request<{ items: RecordJSON[]; next_cursor?: string }>(
        `/v1/transactions?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
      );
      transactions.push(...result.items.map(transaction));
      cursor = result.next_cursor || '';
      pages++;
      if (pages >= 200 && cursor)
        throw new Error(
          'This workspace is too large to load in one view. Date-limited loading is required before displaying totals.',
        );
    } while (cursor);

    return transactions;
  }

  async load(month: string): Promise<WorkspaceData> {
    const [profile, categoryData, accountData, credentials, budgets, captureData, transactions] =
      await Promise.all([
        this.request<{
          user: { display_name: string; email?: string; timezone: string; photo_version?: number; gmail_connected?: boolean };
          capabilities: { automatic_capture: boolean; profile_photos?: boolean };
        }>('/v1/me'),
        this.request<{ items: Category[] }>('/v1/categories'),
        this.request<{ items: RecordJSON[] }>('/v1/accounts'),
        this.listCredentials(),
        this.budgets(month),
        this.request<{ items: RecordJSON[] }>('/v1/captures'),
        this.loadAllTransactions(),
      ]);
    const accounts: Account[] = accountData.items.map((item) => ({
      id: String(item.id),
      name: String(item.name),
      kind: item.kind as Account['kind'],
      maskedReference: String(item.masked_reference ?? ''),
    }));
    return {
      transactions,
      categories: categoryData.items,
      accounts,
      budgets,
      credentials,
      captures: captureData.items.map((item) => ({
        id: String(item.id),
        status: item.status as 'linked' | 'needs_input' | 'ignored',
        reason: String(item.reason ?? ''),
        receivedAt: String(item.received_at),
      })),
      profile: {
        name: profile.user.display_name,
        email: profile.user.email,
        timezone: profile.user.timezone,
        captureEnabled: profile.capabilities.automatic_capture,
        gmailConnected: !!profile.user.gmail_connected,
        photoVersion: profile.user.photo_version || 0,
        photoStorageEnabled: !!profile.capabilities.profile_photos,
      },
    };
  }

  getProfilePhoto() {
    return this.request<Blob>('/v1/me/photo', {}, false, 'blob');
  }

  async saveProfilePhoto(photo: Blob): Promise<number> {
    const result = await this.request<{ photo_version: number }>('/v1/me/photo', {
      method: 'PUT', body: photo, headers: { 'Content-Type': photo.type },
    });
    return result.photo_version;
  }

  async removeProfilePhoto(): Promise<number> {
    const result = await this.request<{ photo_version: number }>('/v1/me/photo', { method: 'DELETE' });
    return result.photo_version;
  }

  async setDisplayName(name: string): Promise<string> {
    const profile = await this.request<{ display_name: string }>('/v1/me/display-name', {
      method: 'PUT',
      body: JSON.stringify({ display_name: name }),
    });
    return profile.display_name;
  }

  async budgets(month: string): Promise<Budget[]> {
    const data = await this.request<{ items: RecordJSON[] }>(
      `/v1/budgets?month=${encodeURIComponent(month)}`,
    );
    return data.items.map(budget);
  }

  async saveTransaction(input: TransactionDraft, existing?: Transaction): Promise<Transaction> {
    const body = JSON.stringify(draftBody(input));
    if (existing)
      return transaction(
        await this.request<RecordJSON>(`/v1/transactions/${existing.id}`, {
          method: 'PUT',
          body,
          headers: { 'If-Match': `"${existing.version}"` },
        }),
      );
    return transaction(await this.postIdempotent<RecordJSON>('/v1/transactions', body));
  }

  private async postIdempotent<T>(path: string, body: string): Promise<T> {
    const signature = `${path}:${body}`;
    const key = this.pendingKeys.get(signature) ?? crypto.randomUUID();
    this.pendingKeys.set(signature, key);
    const result = await this.request<T>(path, {
      method: 'POST',
      body,
      headers: { 'Idempotency-Key': key },
    });
    this.pendingKeys.delete(signature);
    return result;
  }

  async listLoans(): Promise<Loan[]> {
    const data = await this.request<{ items: RecordJSON[] }>('/v1/loans');
    return data.items.map(loan);
  }

  async createLoan(input: LoanDraft): Promise<Loan> {
    const body = JSON.stringify({
      name: input.name,
      direction: input.direction,
      amount_minor: String(input.amountMinor),
      loan_date: input.date,
      note: input.note,
    });
    return loan(await this.postIdempotent<RecordJSON>('/v1/loans', body));
  }

  async listLoanRepayments(id: string): Promise<LoanRepayment[]> {
    const data = await this.request<{ items: RecordJSON[] }>(`/v1/loans/${id}/repayments`);
    return data.items.map(loanRepayment);
  }

  async recordLoanRepayment(id: string, input: LoanRepaymentDraft): Promise<Loan> {
    const body = JSON.stringify({
      amount_minor: String(input.amountMinor),
      payment_date: input.date,
      note: input.note,
    });
    return loan(await this.postIdempotent<RecordJSON>(`/v1/loans/${id}/repayments`, body));
  }

  deleteTransaction(input: Transaction) {
    return this.request<void>(`/v1/transactions/${input.id}`, {
      method: 'DELETE',
      headers: { 'If-Match': `"${input.version}"` },
    });
  }

  async saveBudget(
    categoryId: string,
    month: string,
    limitMinor: number,
    version: number,
  ): Promise<Budget> {
    return budget(
      await this.request<RecordJSON>(`/v1/budgets/${month}/${categoryId}`, {
        method: 'PUT',
        body: JSON.stringify({ limit_minor: String(limitMinor), expected_version: version }),
      }),
    );
  }

  async listCredentials(): Promise<Credential[]> {
    return (await this.request<{ items: RecordJSON[] }>('/v1/capture-credentials')).items.map(
      credential,
    );
  }
  createCategory(input: Omit<Category, 'id'>) {
    return this.request<Category>('/v1/categories', {
      method: 'POST',
      body: JSON.stringify({ name: input.name, kind: input.kind, color: input.color }),
    });
  }
  deleteCategory(id: string) {
    return this.request<void>(`/v1/categories/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }
  renameCategory(id: string, name: string) {
    return this.request<Category>(`/v1/categories/${id}/name`, {
      method: 'PUT',
      body: JSON.stringify({ name }),
    });
  }
  setCategoryColor(id: string, color: string) {
    return this.request<Category>(`/v1/categories/${id}/color`, {
      method: 'PUT',
      body: JSON.stringify({ color }),
    });
  }

  async createAccount(input: Omit<Account, 'id'>): Promise<Account> {
    const item = await this.request<RecordJSON>('/v1/accounts', {
      method: 'POST',
      body: JSON.stringify({
        name: input.name,
        kind: input.kind,
        masked_reference: input.maskedReference,
      }),
    });
    return {
      id: String(item.id),
      name: String(item.name),
      kind: item.kind as Account['kind'],
      maskedReference: String(item.masked_reference ?? ''),
    };
  }
  async setAccountReference(id: string, reference: string): Promise<Account> {
    const item = await this.request<RecordJSON>(`/v1/accounts/${id}/reference`, {
      method: 'PUT',
      body: JSON.stringify({ masked_reference: reference }),
    });
    return { id: String(item.id), name: String(item.name), kind: item.kind as Account['kind'], maskedReference: String(item.masked_reference ?? '') };
  }

  async createCredential(name: string): Promise<{ credential: Credential; token: string }> {
    const result = await this.request<{ credential: RecordJSON; token: string }>(
      '/v1/capture-credentials',
      { method: 'POST', body: JSON.stringify({ name, expires_in_days: 365 }) },
    );
    return { credential: credential(result.credential), token: result.token };
  }
  revokeCredential(id: string) {
    return this.request<void>(`/v1/capture-credentials/${id}`, { method: 'DELETE' });
  }
}
