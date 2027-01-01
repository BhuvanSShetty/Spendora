export type Page =
  | 'overview'
  | 'transactions'
  | 'analytics'
  | 'budgets'
  | 'loans'
  | 'review'
  | 'connections'
  | 'settings';
export type TransactionKind = 'expense' | 'income' | 'refund' | 'transfer';
export type ReviewStatus = 'needs_review' | 'confirmed' | 'excluded';

export interface Category {
  id: string;
  name: string;
  kind: 'expense' | 'income';
  color: string;
  icon?: string;
}

export interface Account {
  id: string;
  name: string;
  kind: 'bank' | 'credit_card' | 'cash' | 'unknown';
  maskedReference: string;
}

export interface Transaction {
  id: string;
  accountId: string | null;
  categoryId: string | null;
  amountMinor: number;
  currency: 'INR';
  kind: TransactionKind;
  date: string;
  merchant: string;
  remarks: string;
  reviewStatus: ReviewStatus;
  postingStatus: 'posted' | 'pending' | 'reversed';
  version: number;
}

export type TransactionDraft = Omit<Transaction, 'id' | 'postingStatus' | 'version'>;

export interface Budget {
  categoryId: string;
  month: string;
  limitMinor: number;
  version: number;
}

export interface Loan {
  id: string;
  name: string;
  amountMinor: number;
  repaidMinor: number;
  direction: 'lent' | 'borrowed';
  date: string;
  note: string;
}

export type LoanDraft = Omit<Loan, 'id' | 'repaidMinor'>;

export interface LoanRepayment {
  id: string;
  amountMinor: number;
  date: string;
  note: string;
}

export type LoanRepaymentDraft = Omit<LoanRepayment, 'id'>;

export interface Credential {
  id: string;
  name: string;
  prefix: string;
  expiresAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export interface CaptureSummary {
  id: string;
  status: 'linked' | 'needs_input' | 'ignored';
  reason: string;
  receivedAt: string;
}

export interface WorkspaceData {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  budgets: Budget[];
  credentials: Credential[];
  captures: CaptureSummary[];
  profile: { name: string; email?: string; timezone: string; captureEnabled: boolean; gmailConnected?: boolean; photoVersion: number; photoStorageEnabled: boolean };
}

export interface Toast {
  id: string;
  title: string;
  detail?: string;
  tone: 'success' | 'error' | 'info';
}
