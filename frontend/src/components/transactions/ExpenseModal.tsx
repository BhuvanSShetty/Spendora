import { useState } from 'react';
import type { FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import type { Transaction, TransactionKind } from '../../types';
import { useWorkspace } from '../../store/WorkspaceProvider';
import { moneyInput, parseMoney } from '../../lib/money';
import { localToday, validDate } from '../../lib/dates';
import { Modal } from '../ui/Shared';

export function ExpenseModal({
  existing,
  onClose,
}: {
  existing?: Transaction;
  onClose: () => void;
}) {
  const { data, month, saveTransaction } = useWorkspace();
  const [amount, setAmount] = useState(existing ? moneyInput(existing.amountMinor) : '');
  const [merchant, setMerchant] = useState(existing?.merchant ?? '');
  const [date, setDate] = useState(
    existing?.date ?? (localToday().startsWith(month) ? localToday() : `${month}-01`),
  );
  const [kind, setKind] = useState<TransactionKind>(existing?.kind ?? 'expense');
  const [categoryId, setCategoryId] = useState(existing?.categoryId ?? '');
  const [accountId, setAccountId] = useState(existing?.accountId ?? '');
  const [remarks, setRemarks] = useState(existing?.remarks ?? '');
  const [included, setIncluded] = useState(existing?.reviewStatus !== 'excluded');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const categories = data.categories.filter(
    (category) => category.kind === (kind === 'income' ? 'income' : 'expense'),
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    try {
      const amountMinor = parseMoney(amount);
      if (!validDate(date)) throw new Error('Choose a valid transaction date.');
      if (!merchant.trim()) throw new Error('Add a merchant or a short description.');
      setSaving(true);
      await saveTransaction(
        {
          accountId: accountId || null,
          categoryId: kind === 'transfer' ? null : categoryId || null,
          amountMinor,
          currency: 'INR',
          kind,
          date,
          merchant: merchant.trim(),
          remarks: remarks.trim(),
          reviewStatus: !included
            ? 'excluded'
            : categoryId || kind === 'transfer'
              ? 'confirmed'
              : 'needs_review',
        },
        existing,
      );
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save this transaction.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={
        existing
          ? 'Edit transaction'
          : kind === 'refund'
            ? 'Add a refund'
            : kind === 'income'
              ? 'Add income'
              : kind === 'transfer'
                ? 'Add a transfer'
                : 'Add an expense'
      }
      description="A little detail now makes your spending easier to understand."
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      <form onSubmit={submit} className="form-stack transaction-form">
        <p className="form-note required-note">
          <span aria-hidden="true">*</span> Required fields
        </p>
        <div className="amount-input">
          <label htmlFor="expense-amount">
            <span>
              Amount{' '}
              <span className="required-mark" aria-hidden="true">
                *
              </span>
            </span>
          </label>
          <div>
            <span>₹</span>
            <input
              id="expense-amount"
              autoFocus
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
          </div>
          <span className="input-hint">Indian rupees · INR</span>
        </div>
        <div className="form-row">
          <label>
            <span>
              Type{' '}
              <span className="required-mark" aria-hidden="true">
                *
              </span>
            </span>
            <select
              required
              value={kind}
              onChange={(event) => {
                setKind(event.target.value as TransactionKind);
                setCategoryId('');
              }}
            >
              <option value="expense">Expense</option>
              <option value="income">Income</option>
              <option value="refund">Refund</option>
              <option value="transfer">Transfer</option>
            </select>
          </label>
          <label>
            <span>
              Date{' '}
              <span className="required-mark" aria-hidden="true">
                *
              </span>
            </span>
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required
            />
          </label>
        </div>
        <label>
          <span>
            Merchant or description{' '}
            <span className="required-mark" aria-hidden="true">
              *
            </span>
          </span>
          <input
            placeholder="e.g. Corner Café"
            value={merchant}
            onChange={(event) => setMerchant(event.target.value)}
            maxLength={200}
            required
          />
        </label>
        <div className="form-row">
          <label>
            <span>
              {kind === 'refund' ? 'Expense category to refund' : 'Category'}{' '}
              <span className="optional-label">(optional)</span>
            </span>
            <select
              value={categoryId}
              disabled={kind === 'transfer'}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              <option value="">
                {kind === 'transfer' ? 'Not needed for transfers' : 'Choose later'}
              </option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>
              Account <span className="optional-label">(optional)</span>
            </span>
            <select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
              <option value="">Not specified</option>
              {data.accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {kind === 'refund' && (
          <p className="form-note">
            Once confirmed, the refund reduces the chosen expense category in the month of the
            refund date.
          </p>
        )}
        <label>
          <span>
            Remarks <span className="optional-label">(optional)</span>
          </span>
          <textarea
            placeholder="What was it for?"
            value={remarks}
            onChange={(event) => setRemarks(event.target.value)}
            maxLength={2000}
            rows={3}
          />
        </label>
        {!categories.length && kind !== 'transfer' && (
          <p className="form-note">
            <a className="text-button" href="/settings" onClick={onClose}>
              Add categories in Settings
            </a>{' '}
            or save this transaction to review later.
          </p>
        )}
        {!categoryId && kind !== 'transfer' && (
          <p className="form-note">You can choose the category later in your review inbox.</p>
        )}
        {existing && (
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={included}
              onChange={(event) => setIncluded(event.target.checked)}
            />
            Include this transaction in reports
          </label>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="button button-secondary"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button className="button button-primary" disabled={saving}>
            {saving && <Loader2 size={16} className="spin" />}
            {saving
              ? 'Saving…'
              : existing
                ? 'Save changes'
                : kind === 'refund'
                  ? 'Add refund'
                  : kind === 'income'
                    ? 'Add income'
                    : kind === 'transfer'
                      ? 'Add transfer'
                      : 'Add expense'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
