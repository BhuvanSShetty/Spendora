import { useState } from 'react';
import { Check, Clock3, Loader2 } from 'lucide-react';
import type { Transaction } from '../../types';
import { useWorkspace } from '../../store/WorkspaceProvider';
import { formatMoney } from '../../lib/money';
import { shortDate } from '../../lib/dates';
import { CategoryIcon } from '../ui/CategoryIcon';
import { Badge } from '../ui/Shared';

export function ReviewCard({
  transaction,
  onLater,
}: {
  transaction: Transaction;
  onLater: () => void;
}) {
  const { data, confirmTransaction, saveTransaction, notify } = useWorkspace();
  const [selectedKind, setSelectedKind] = useState(transaction.kind);
  const [categoryId, setCategoryId] = useState(transaction.categoryId ?? '');
  const [remarks, setRemarks] = useState(transaction.remarks);
  const [accountId, setAccountId] = useState(transaction.accountId ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const selectedCategory = data.categories.find((item) => item.id === categoryId);
  const categoryKind = selectedKind === 'income' ? 'income' : 'expense';
  const availableCategories = data.categories.filter((item) => item.kind === categoryKind);
  const missingAccount = accountId && !data.accounts.some((account) => account.id === accountId);
  const canChooseIncomeOrRefund = transaction.kind === 'income' || transaction.kind === 'refund';
  const needsCategory = selectedKind !== 'transfer';

  async function confirmReview() {
    setIsSaving(true);
    try {
      await confirmTransaction(transaction, categoryId, remarks, selectedKind, accountId || null, async () => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        setLeaving(true);
        await new Promise<void>((resolve) => window.setTimeout(resolve, 220));
      });
    } catch (error) {
      notify('Could not confirm transaction', (error as Error).message, 'error');
    } finally {
      setIsSaving(false);
    }
  }
  async function excludeTransaction() {
    setIsSaving(true);
    try {
      await saveTransaction({ ...transaction, reviewStatus: 'excluded' }, transaction);
    } catch (error) {
      notify('Could not exclude transaction', (error as Error).message, 'error');
    } finally {
      setIsSaving(false);
    }
  }
  return (
    <article className={`card review-card${leaving ? ' is-leaving' : ''}`}>
      <div className="review-card-top">
        <CategoryIcon category={selectedCategory} />
        <span>{shortDate(transaction.date)}</span>
        <Badge tone="amber">To review</Badge>
      </div>
      <h2>{transaction.merchant || 'Transaction'}</h2>
      <div className="review-amount">{formatMoney(transaction.amountMinor)}</div>
      <p className="review-account">{selectedKind}</p>
      {canChooseIncomeOrRefund && (
        <label>
          Money received as
          <select
            value={selectedKind}
            disabled={isSaving}
            onChange={(event) => {
              setSelectedKind(event.target.value as 'income' | 'refund');
              setCategoryId('');
            }}
          >
            <option value="income">Income</option>
            <option value="refund">Refund</option>
          </select>
        </label>
      )}
      <label>
        {selectedKind === 'refund' ? 'Expense category to refund' : 'Category'}
        <select
          value={categoryId}
          disabled={!needsCategory || isSaving}
          onChange={(event) => setCategoryId(event.target.value)}
        >
          <option value="">
            {selectedKind === 'transfer' ? 'Not needed for transfers' : 'Choose a category'}
          </option>
          {availableCategories.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      {selectedKind === 'refund' && (
        <p className="form-note">
          Once confirmed, this reduces the chosen category’s spending in the month of this refund.
        </p>
      )}
      {!availableCategories.length && needsCategory && (
        <p className="form-note">
          <a className="text-button" href="/settings">
            Add categories in Settings
          </a>{' '}
          to finish this review.
        </p>
      )}
      <label>
        <span className="review-field-label">Bank or account <span className="optional">optional</span></span>
        <select
          value={accountId}
          disabled={isSaving}
          onChange={(event) => setAccountId(event.target.value)}
        >
          <option value="">Account not specified</option>
          {missingAccount && <option value={accountId}>Previously selected account</option>}
          {data.accounts.map((account) => (
            <option key={account.id} value={account.id}>{account.name}</option>
          ))}
        </select>
      </label>
      {!data.accounts.length && (
        <p className="form-note">
          <a className="text-button" href="/settings">Add an account in Settings</a>
        </p>
      )}
      <label>
        <span className="review-field-label">Remarks <span className="optional">optional</span></span>
        <input
          placeholder="What was it for?"
          value={remarks}
          maxLength={2000}
          onChange={(event) => setRemarks(event.target.value)}
        />
      </label>
      <div className="review-card-actions">
        <button
          className="button button-primary"
          onClick={confirmReview}
          disabled={isSaving || (!categoryId && needsCategory)}
        >
          {isSaving ? <Loader2 size={16} className="spin" /> : <Check size={16} />}Confirm
        </button>
        <button className="button button-secondary" onClick={() => {
          if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            onLater();
            return;
          }
          setLeaving(true);
          window.setTimeout(onLater, 220);
        }} disabled={isSaving || leaving}>
          <Clock3 size={16} />
          Later
        </button>
      </div>
      <button className="text-button subtle" onClick={excludeTransaction} disabled={isSaving}>
        Exclude from spending
      </button>
    </article>
  );
}
