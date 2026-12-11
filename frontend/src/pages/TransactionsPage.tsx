import { useMemo, useState } from 'react';
import { Download, Search, SlidersHorizontal } from 'lucide-react';
import type { Transaction } from '../types';
import { useWorkspace } from '../store/WorkspaceProvider';
import { monthTransactions, totals } from '../lib/analytics';
import { exportTransactions } from '../lib/export';
import { formatMoney } from '../lib/money';
import { TransactionTable } from '../components/transactions/TransactionTable';
import { PageHeading } from '../components/ui/Shared';

export function TransactionsPage({
  onEdit,
  search,
  setSearch,
}: {
  onEdit: (transaction: Transaction) => void;
  search: string;
  setSearch: (value: string) => void;
}) {
  const { data, month, notify } = useWorkspace();
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [kind, setKind] = useState('all');
  const [sort, setSort] = useState('newest');

  // Recalculate the visible records only when the data or filters change.
  const filtered = useMemo(
    () =>
      monthTransactions(data.transactions, month)
        .filter((item) => {
          const categoryName =
            data.categories.find((c) => c.id === item.categoryId)?.name ?? 'Uncategorised';
          return (
            (category === 'all' ||
              item.categoryId === category ||
              (category === 'uncategorised' && !item.categoryId)) &&
            (status === 'all' || item.reviewStatus === status) &&
            (kind === 'all' || item.kind === kind) &&
            `${item.merchant} ${item.remarks} ${categoryName}`
              .toLowerCase()
              .includes(search.trim().toLowerCase())
          );
        })
        .sort((a, b) =>
          sort === 'largest'
            ? b.amountMinor - a.amountMinor
            : sort === 'smallest'
              ? a.amountMinor - b.amountMinor
              : sort === 'oldest'
                ? a.date.localeCompare(b.date)
                : b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
        ),
    [data, month, category, status, kind, sort, search],
  );

  function exportCSV() {
    exportTransactions(filtered, data.categories, month);
    notify('Your export is ready', `${filtered.length} transactions exported as CSV.`);
  }

  return (
    <div className="page-content transactions-page">
      <PageHeading
        title="Every expense has a story"
        description="All your transactions, with the details that make them yours."
        action={
          <button className="button button-secondary" onClick={exportCSV}>
            <Download size={17} />
            Export CSV
          </button>
        }
      />
      <section className="card transactions-card">
        <div className="transaction-toolbar">
          <div className="search-field">
            <Search size={17} />
            <input
              aria-label="Search transactions"
              placeholder="Search merchant, category, or remarks…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="filter-controls">
            <span className="filter-icon">
              <SlidersHorizontal size={17} />
            </span>
            <select
              aria-label="Filter by category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="all">All categories</option>
              <option value="uncategorised">Uncategorised</option>
              {data.categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by transaction status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="needs_review">To review</option>
              <option value="confirmed">Reviewed</option>
              <option value="excluded">Excluded</option>
            </select>
            <select
              aria-label="Filter by transaction type"
              value={kind}
              onChange={(event) => setKind(event.target.value)}
            >
              <option value="all">All types</option>
              <option value="expense">Expenses</option>
              <option value="refund">Refunds</option>
              <option value="income">Income</option>
              <option value="transfer">Transfers</option>
            </select>
          </div>
        </div>
        <div className="table-summary">
          <span>
            <strong>{filtered.length}</strong> transactions <i />{' '}
            {formatMoney(totals(filtered).net)} net spending
          </span>
          <label>
            Sort by
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              aria-label="Sort transactions"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="largest">Largest amount</option>
              <option value="smallest">Smallest amount</option>
            </select>
          </label>
        </div>
        <TransactionTable
          key={`${month}-${category}-${status}-${kind}-${search}-${sort}`}
          items={filtered}
          onEdit={onEdit}
        />
      </section>
      <p className="page-footnote">
        Spending totals exclude transfers, income, pending, and excluded transactions. Refunds
        reduce spending.
      </p>
    </div>
  );
}
