import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, PencilLine, Trash2 } from 'lucide-react';
import type { Transaction } from '../../types';
import { useWorkspace } from '../../store/WorkspaceProvider';
import { formatMoney } from '../../lib/money';
import { shortDate } from '../../lib/dates';
import { transactionRowsPerPage } from '../../lib/display';
import { CategoryIcon, displayColor } from '../ui/CategoryIcon';
import { Badge, EmptyState, Modal } from '../ui/Shared';

export function TransactionTable({
  items,
  onEdit,
  compact = false,
}: {
  items: Transaction[];
  onEdit: (transaction: Transaction) => void;
  compact?: boolean;
}) {
  const { data, density, deleteTransaction, notify } = useWorkspace();
  const [page, setPage] = useState(0);
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const [busy, setBusy] = useState(false);
  const [swiped, setSwiped] = useState<string | null>(null);
  const touchStart = useRef<{ x: number; y: number; base: number } | null>(null);
  const [drag, setDrag] = useState<{ id: string; offset: number } | null>(null);
  const swipeMoved = useRef(false);

  const size = compact ? 5 : transactionRowsPerPage[density];

  // Reset pagination when the result count or page size changes.
  useEffect(() => {
    setPage(0);
  }, [items.length, size]);

  const pages = Math.max(1, Math.ceil(items.length / size));
  const currentPage = Math.min(page, pages - 1);
  const visible = compact
    ? items.slice(0, size)
    : items.slice(currentPage * size, (currentPage + 1) * size);

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteTransaction(deleting);
      setDeleting(null);
    } catch (error) {
      notify('Could not remove transaction', (error as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  if (!items.length)
    return (
      <EmptyState
        title="Nothing to show just yet"
        description="Try a different month or filter, or add your first expense."
      />
    );

  return (
    <>
      {!compact && (
        <div className="transaction-mobile-list">
          {visible.map((transaction) => {
            const category = data.categories.find((item) => item.id === transaction.categoryId);
            const account = data.accounts.find((item) => item.id === transaction.accountId);
            const name = transaction.merchant || 'Transaction';
            const categoryName =
              transaction.kind === 'transfer' ? 'Transfer' : (category?.name ?? 'Uncategorised');
            return (
              <article
                className={`transaction-mobile-card ${transaction.reviewStatus === 'excluded' ? 'excluded-row' : ''}`}
                key={transaction.id}
                onTouchStart={(event) => {
                  const touch = event.touches[0];
                  touchStart.current = { x: touch.clientX, y: touch.clientY, base: swiped === transaction.id ? -144 : 0 };
                  swipeMoved.current = false;
                }}
                onTouchMove={(event) => {
                  const start = touchStart.current;
                  if (!start) return;
                  const dx = event.touches[0].clientX - start.x;
                  const dy = event.touches[0].clientY - start.y;
                  if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                    swipeMoved.current = true;
                    setDrag({ id: transaction.id, offset: Math.max(-144, Math.min(0, start.base + dx)) });
                  }
                }}
                onTouchEnd={() => {
                  if (drag?.id === transaction.id) setSwiped(drag.offset < -65 ? transaction.id : null);
                  setDrag(null);
                  touchStart.current = null;
                }}
                onTouchCancel={() => { setDrag(null); touchStart.current = null; }}
                onClickCapture={(event) => {
                  if (swipeMoved.current) { event.preventDefault(); event.stopPropagation(); swipeMoved.current = false; }
                }}
              >
                <div className="transaction-swipe-actions" aria-hidden={swiped !== transaction.id}>
                  <button className="transaction-swipe-edit" tabIndex={swiped === transaction.id ? 0 : -1} aria-label={`Edit ${name}`} onClick={() => { setSwiped(null); onEdit(transaction); }}><PencilLine size={19} /><span>Edit</span></button>
                  <button className="transaction-swipe-delete" tabIndex={swiped === transaction.id ? 0 : -1} aria-label={`Delete ${name}`} onClick={() => { setSwiped(null); setDeleting(transaction); }}><Trash2 size={19} /><span>Delete</span></button>
                </div>
                <details className="transaction-swipe-content" style={{ transform: `translateX(${drag?.id === transaction.id ? drag.offset : swiped === transaction.id ? -144 : 0}px)`, transition: drag?.id === transaction.id ? 'none' : undefined }}>
                  <summary className="transaction-mobile-head">
                    <CategoryIcon category={category} />
                    <div className="transaction-mobile-name">
                      <strong>{name}</strong>
                      <span>
                        {categoryName} · {shortDate(transaction.date)}
                      </span>
                    </div>
                    <strong
                      className={`transaction-mobile-amount ${['income', 'refund'].includes(transaction.kind) ? 'positive' : ''}`}
                    >
                      {['income', 'refund'].includes(transaction.kind)
                        ? '+'
                        : transaction.kind === 'expense'
                          ? '−'
                          : ''}
                      {formatMoney(transaction.amountMinor)}
                    </strong>
                    <ChevronRight size={15} className="transaction-disclosure" aria-hidden="true" />
                  </summary>
                  {transaction.remarks && (
                    <p className="transaction-mobile-remarks">{transaction.remarks}</p>
                  )}
                  <div className="transaction-mobile-footer">
                    <div>
                      <Badge
                        tone={
                          transaction.reviewStatus === 'needs_review'
                            ? 'amber'
                            : transaction.reviewStatus === 'excluded'
                              ? 'neutral'
                              : 'green'
                        }
                      >
                        {transaction.reviewStatus === 'needs_review'
                          ? 'To review'
                          : transaction.reviewStatus === 'excluded'
                            ? 'Excluded'
                            : 'Reviewed'}
                      </Badge>
                      {transaction.kind === 'refund' && <span>Refund</span>}
                      <span>{account?.name ?? 'Account not specified'}</span>
                    </div>
                    <div className="transaction-mobile-actions">
                      <button
                        className="icon-button"
                        aria-label={`Edit ${name}`}
                        onClick={() => onEdit(transaction)}
                      >
                        <PencilLine size={17} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label={`Delete ${name}`}
                        onClick={() => setDeleting(transaction)}
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </div>
                </details>
              </article>
            );
          })}
        </div>
      )}
      <div className={`table-scroll ${compact ? '' : 'transaction-desktop-table'}`}>
        <table className={`transaction-table ${compact ? 'compact' : ''}`}>
          <thead>
            <tr>
              <th>Transaction</th>
              <th>Category</th>
              <th>Date</th>
              {!compact && <th>Account</th>}
              <th className="align-right">Amount</th>
              {!compact && (
                <>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {visible.map((transaction) => {
              const category = data.categories.find((item) => item.id === transaction.categoryId);
              const account = data.accounts.find((item) => item.id === transaction.accountId);
              return (
                <tr
                  key={transaction.id}
                  className={transaction.reviewStatus === 'excluded' ? 'excluded-row' : ''}
                >
                  <td>
                    <div className="transaction-name">
                      <CategoryIcon category={category} />
                      <button className="transaction-title" onClick={() => onEdit(transaction)}>
                        <strong>{transaction.merchant || 'Transaction'}</strong>
                        <span>
                          {transaction.remarks ||
                            (transaction.kind === 'transfer'
                              ? 'Between accounts'
                              : transaction.reviewStatus === 'needs_review'
                                ? 'Ready for your review'
                                : 'Expense recorded')}
                        </span>
                      </button>
                    </div>
                  </td>
                  <td>
                    <span className="category-label">
                      <span style={{ backgroundColor: displayColor(category?.color) }} />
                      {transaction.kind === 'transfer'
                        ? 'Transfer'
                        : (category?.name ?? 'Uncategorised')}
                    </span>
                  </td>
                  <td className="muted nowrap">{shortDate(transaction.date)}</td>
                  {!compact && <td className="muted">{account?.name ?? 'Not specified'}</td>}
                  <td
                    className={`amount-cell align-right ${['income', 'refund'].includes(transaction.kind) ? 'positive' : ''}`}
                  >
                    {['income', 'refund'].includes(transaction.kind)
                      ? '+'
                      : transaction.kind === 'expense'
                        ? '−'
                        : ''}
                    {formatMoney(transaction.amountMinor)}
                    {transaction.kind === 'refund' && <small>Refund</small>}
                  </td>
                  {!compact && (
                    <>
                      <td>
                        <Badge
                          tone={
                            transaction.reviewStatus === 'needs_review'
                              ? 'amber'
                              : transaction.reviewStatus === 'excluded'
                                ? 'neutral'
                                : 'green'
                          }
                        >
                          {transaction.reviewStatus === 'needs_review'
                            ? 'To review'
                            : transaction.reviewStatus === 'excluded'
                              ? 'Excluded'
                              : 'Reviewed'}
                        </Badge>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            className="icon-button"
                            aria-label={`Edit ${transaction.merchant}`}
                            onClick={() => onEdit(transaction)}
                          >
                            <PencilLine size={16} />
                          </button>
                          <button
                            className="icon-button"
                            aria-label={`Delete ${transaction.merchant}`}
                            onClick={() => setDeleting(transaction)}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!compact && (
        <div className="table-pagination">
          <span>
            Showing {currentPage * size + 1}–{Math.min((currentPage + 1) * size, items.length)} of{' '}
            {items.length} transactions
          </span>
          <div>
            <button
              className="icon-button bordered"
              aria-label="Previous page"
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeft size={17} />
            </button>
            <span>
              Page {currentPage + 1} of {pages}
            </span>
            <button
              className="icon-button bordered"
              aria-label="Next page"
              disabled={currentPage >= pages - 1}
              onClick={() => setPage(currentPage + 1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      )}
      {deleting && (
        <Modal
          className="transaction-delete-modal"
          title="Remove this transaction?"
          description={`${deleting.merchant} · ${formatMoney(deleting.amountMinor)}`}
          onClose={() => {
            if (!busy) setDeleting(null);
          }}
        >
          <p className="muted">It will be removed from your spending totals and budgets.</p>
          <div className="modal-actions">
            <button
              className="button button-secondary"
              disabled={busy}
              onClick={() => setDeleting(null)}
            >
              Keep transaction
            </button>
            <button className="button button-danger" disabled={busy} onClick={remove}>
              {busy ? 'Removing…' : 'Remove transaction'}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
