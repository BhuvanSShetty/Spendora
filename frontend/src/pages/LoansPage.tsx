import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { FormEvent } from 'react';
import { CheckCircle2, HandCoins, Landmark, Plus } from 'lucide-react';
import type { Loan } from '../types';
import { useWorkspace } from '../store/WorkspaceProvider';
import { formatMoney, parseMoney, sumMoney } from '../lib/money';
import { localToday, shortDate, validDate } from '../lib/dates';
import { Badge, EmptyState, MetricCard, Modal, PageHeading } from '../components/ui/Shared';

const filters = [
  { id: 'all', label: 'All loans' },
  { id: 'lent', label: 'Lent' },
  { id: 'borrowed', label: 'Borrowed' },
  { id: 'cleared', label: 'Settled' },
] as const;

function remaining(loan: Loan) {
  return loan.amountMinor - loan.repaidMinor;
}

function LoanDate({ date }: { date: string }) {
  return (
    <time dateTime={date}>
      {shortDate(date)} {date.slice(0, 4)}
    </time>
  );
}

export function LoansPage() {
  const { loanApi, sessionId } = useWorkspace();
  const queryClient = useQueryClient();
  const loansQuery = useQuery({
    queryKey: ['loans', sessionId],
    queryFn: () => loanApi!.listLoans(),
    enabled: !!loanApi,
  });
  const loans = loansQuery.data ?? [];
  const loading = loansQuery.isPending;
  const loadError = loansQuery.data ? '' : (loansQuery.error?.message ?? '');
  const [adding, setAdding] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof filters)[number]['id']>('all');

  const lent = loans.filter((item) => remaining(item) > 0 && item.direction === 'lent');
  const borrowed = loans.filter((item) => remaining(item) > 0 && item.direction === 'borrowed');
  const settled = loans.filter((item) => remaining(item) === 0).length;
  const visible = loans.filter(
    (item) =>
      filter === 'all' ||
      (filter === 'cleared' ? remaining(item) === 0 : item.direction === filter),
  );
  const selected = loans.find((loan) => loan.id === selectedId);

  async function saveLoan(saved: Loan) {
    await queryClient.cancelQueries({ queryKey: ['loans', sessionId], exact: true });
    queryClient.setQueryData<Loan[]>(['loans', sessionId], (items = []) => {
      const existing = items.find((loan) => loan.id === saved.id);
      if (!existing) return [...items, saved].sort((a, b) => b.date.localeCompare(a.date));
      if (existing.repaidMinor >= saved.repaidMinor) return items;
      return items.map((loan) => (loan.id === saved.id ? saved : loan));
    });
  }

  return (
    <div className="page-content loans-page">
      <PageHeading
        title="Loans & lending"
        description="Track money you’ve lent or borrowed and record repayments."
        action={
          <button
            type="button"
            className="button button-primary"
            onClick={() => setAdding(true)}
            disabled={!loanApi || loading}
          >
            <Plus size={17} aria-hidden="true" />
            Add loan
          </button>
        }
      />

      {!loading && !loadError && (
        <div className="metrics-grid budget-metrics loan-metrics">
          <MetricCard
            label="Owed to you"
            value={formatMoney(sumMoney(lent, remaining))}
            detail={`${lent.length} outstanding`}
            icon={<HandCoins size={18} />}
            tone="green"
          />
          <MetricCard
            label="You owe"
            value={formatMoney(sumMoney(borrowed, remaining))}
            detail={`${borrowed.length} outstanding`}
            icon={<Landmark size={18} />}
          />
          <MetricCard
            label="Settled loans"
            value={settled}
            detail={`Of ${loans.length} total loans`}
            icon={<CheckCircle2 size={18} />}
            tone="blue"
          />
        </div>
      )}

      <section className="card loans-panel" aria-label="Loan list" aria-busy={loading}>
        {loading ? (
          <p className="table-summary" role="status">
            Loading loans…
          </p>
        ) : loadError ? (
          <EmptyState
            title="Couldn’t load loans"
            description={loadError}
            action={
              <button
                type="button"
                className="button button-secondary"
                onClick={() => void loansQuery.refetch()}
              >
                Try again
              </button>
            }
          />
        ) : (
          <>
            <div className="transaction-toolbar">
              <div className="page-tabs" role="group" aria-label="Filter loans">
                {filters.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={filter === item.id}
                    className={filter === item.id ? 'active' : ''}
                    onClick={() => setFilter(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <span className="muted">
                {visible.length} {visible.length === 1 ? 'loan' : 'loans'}
              </span>
            </div>
            {!visible.length ? (
              <EmptyState
                title={loans.length ? 'No matching loans' : 'No loans yet'}
                description={
                  loans.length
                    ? 'Choose another filter to see your loans.'
                    : 'Add a loan to track its balance and repayments.'
                }
              />
            ) : (
              <>
              <div className="loan-mobile-list" aria-label="Loans">
                {visible.map((loan) => (
                  <article className="loan-mobile-card" key={loan.id}>
                    <div className="loan-mobile-card-heading">
                      <div className="person-cell">
                        <span className="person-avatar" aria-hidden="true">
                          {loan.name.slice(0, 1).toUpperCase()}
                        </span>
                        <span>
                          <strong>{loan.name}</strong>
                          <small>
                            <LoanDate date={loan.date} />
                          </small>
                        </span>
                      </div>
                      <Badge tone={loan.direction === 'lent' ? 'green' : 'neutral'}>
                        {loan.direction === 'lent' ? 'Lent' : 'Borrowed'}
                      </Badge>
                    </div>
                    {loan.note && <p className="loan-mobile-note">{loan.note}</p>}
                    <dl className="loan-mobile-amounts">
                      <div>
                        <dt>Loan amount</dt>
                        <dd>{formatMoney(loan.amountMinor)}</dd>
                      </div>
                      <div>
                        <dt>Repaid</dt>
                        <dd>{formatMoney(loan.repaidMinor)}</dd>
                      </div>
                      <div className="loan-mobile-remaining">
                        <dt>Remaining</dt>
                        <dd>{formatMoney(remaining(loan))}</dd>
                      </div>
                    </dl>
                    <progress
                      className="loan-mobile-progress"
                      value={loan.repaidMinor}
                      max={loan.amountMinor || 1}
                      aria-label={`${loan.name} repayment progress`}
                    />
                    <div className="loan-mobile-card-footer">
                      <Badge tone={remaining(loan) ? 'amber' : 'green'}>
                        {remaining(loan) ? 'Outstanding' : 'Settled'}
                      </Badge>
                      <button
                        type="button"
                        className="button button-secondary"
                        onClick={() => setSelectedId(loan.id)}
                      >
                        {remaining(loan) ? 'Record repayment' : 'View repayments'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              <div className="table-scroll loan-desktop-table">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Person</th>
                      <th>Type</th>
                      <th>Loan amount</th>
                      <th>Repaid</th>
                      <th>Remaining</th>
                      <th>Status</th>
                      <th>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((loan) => (
                      <tr key={loan.id}>
                        <td>
                          <div className="person-cell">
                            <span className="person-avatar">
                              {loan.name.slice(0, 1).toUpperCase()}
                            </span>
                            <span>
                              <strong>{loan.name}</strong>
                              <small>
                                <LoanDate date={loan.date} />
                                {loan.note && ` · ${loan.note}`}
                              </small>
                            </span>
                          </div>
                        </td>
                        <td>
                          <Badge tone={loan.direction === 'lent' ? 'green' : 'neutral'}>
                            {loan.direction === 'lent' ? 'Lent' : 'Borrowed'}
                          </Badge>
                        </td>
                        <td>{formatMoney(loan.amountMinor)}</td>
                        <td>{formatMoney(loan.repaidMinor)}</td>
                        <td className="amount-cell">{formatMoney(remaining(loan))}</td>
                        <td>
                          <Badge tone={remaining(loan) ? 'amber' : 'green'}>
                            {remaining(loan) ? 'Outstanding' : 'Settled'}
                          </Badge>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="text-button nowrap"
                            onClick={() => setSelectedId(loan.id)}
                          >
                            {remaining(loan) ? 'Record repayment' : 'View repayments'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </>
        )}
      </section>
      <p className="page-footnote">
        Loans and repayments are tracked separately from spending and budgets.
      </p>

      {adding && (
        <LoanEditor
          onClose={() => setAdding(false)}
          onSave={(saved) => {
            saveLoan(saved);
            setAdding(false);
          }}
        />
      )}
      {selected && (
        <LoanDetails
          key={selected.id}
          loan={selected}
          onClose={() => setSelectedId(null)}
          onSave={saveLoan}
        />
      )}
    </div>
  );
}

function LoanEditor({ onClose, onSave }: { onClose: () => void; onSave: (loan: Loan) => void }) {
  const { loanApi, notify } = useWorkspace();
  const [name, setName] = useState('');
  const [direction, setDirection] = useState<Loan['direction']>('lent');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(localToday);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!loanApi || saving) return;
    setError('');
    setSaving(true);
    try {
      if (!name.trim()) throw new Error('Enter a name.');
      if (!validDate(date)) throw new Error('Choose a valid loan date.');
      const saved = await loanApi.createLoan({
        name: name.trim(),
        direction,
        amountMinor: parseMoney(amount),
        date,
        note: note.trim(),
      });
      notify('Loan added');
      onSave(saved);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Add a loan"
      description="Track money you lent or borrowed."
      className="loan-modal loan-editor-modal"
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      <form className="form-stack loan-editor-form" onSubmit={submit} aria-busy={saving}>
        <fieldset className="loan-type-field">
          <legend>Loan type</legend>
          <div className="loan-type-options">
            {([
              { value: 'lent', label: 'I lent', detail: 'Owed to me', icon: HandCoins },
              { value: 'borrowed', label: 'I borrowed', detail: 'I owe money', icon: Landmark },
            ] as const).map(({ value, label, detail, icon: Icon }) => (
              <label key={value} className={`loan-type-option ${direction === value ? 'is-selected' : ''}`}>
                <input
                  type="radio"
                  name="loan-direction"
                  value={value}
                  checked={direction === value}
                  onChange={() => setDirection(value)}
                />
                <Icon size={20} aria-hidden="true" />
                <span>
                  <strong>{label}</strong>
                  <small>{detail}</small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label>
          Person or lender
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Enter a name"
            required
            maxLength={100}
          />
        </label>
        <div className="form-row">
          <label>
            Amount
            <span className="loan-amount-input">
              <span aria-hidden="true">₹</span>
              <input
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0.00"
                required
              />
            </span>
          </label>
          <label>
            Loan date
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required
            />
          </label>
        </div>
        <label>
          Note (optional)
          <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="What was it for?" maxLength={200} />
        </label>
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
          <button type="submit" className="button button-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save loan'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function LoanDetails({
  loan,
  onClose,
  onSave,
}: {
  loan: Loan;
  onClose: () => void;
  onSave: (loan: Loan) => void;
}) {
  const { loanApi, notify, sessionId } = useWorkspace();
  const queryClient = useQueryClient();
  const history = useQuery({
    queryKey: ['loans', sessionId, loan.id, 'repayments'],
    queryFn: () => loanApi!.listLoanRepayments(loan.id),
    enabled: !!loanApi,
  });
  const payments = history.data ?? [];
  const historyStatus = history.isPending
    ? 'loading'
    : history.isError && !history.data
      ? 'error'
      : 'ready';
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(localToday);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const outstanding = remaining(loan);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!loanApi || saving) return;
    setError('');
    setSaving(true);
    try {
      const amountMinor = parseMoney(amount);
      if (amountMinor > outstanding)
        throw new Error('The repayment cannot exceed the outstanding balance.');
      if (!validDate(date) || date < loan.date)
        throw new Error('The repayment date cannot be before the loan date.');
      const saved = await loanApi.recordLoanRepayment(loan.id, {
        amountMinor,
        date,
        note: note.trim(),
      });
      onSave(saved);
      setAmount('');
      setNote('');
      await queryClient.invalidateQueries({
        queryKey: ['loans', sessionId, loan.id, 'repayments'],
      });
      notify('Repayment recorded');
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={`Repayments · ${loan.name}`}
      className="loan-modal"
      description={
        outstanding ? `${formatMoney(outstanding)} remaining` : 'This loan is fully settled.'
      }
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      {outstanding > 0 && (
        <form className="form-stack" onSubmit={submit} aria-busy={saving}>
          <div className="form-row">
            <label>
              Repayment amount (₹)
              <input
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0.00"
                required
              />
            </label>
            <label>
              Repayment date
              <input
                type="date"
                min={loan.date}
                value={date}
                onChange={(event) => setDate(event.target.value)}
                required
              />
            </label>
          </div>
          <label>
            Note (optional)
            <input value={note} onChange={(event) => setNote(event.target.value)} maxLength={200} />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-actions">
            <button type="submit" className="button button-primary" disabled={saving}>
              {saving ? 'Recording…' : 'Record repayment'}
            </button>
          </div>
        </form>
      )}

      <section
        className="loan-history"
        aria-label="Repayment history"
        aria-busy={historyStatus === 'loading'}
      >
        <h3>Repayment history</h3>
        {historyStatus === 'loading' && (
          <p className="muted" role="status">
            Loading repayments…
          </p>
        )}
        {historyStatus === 'error' && (
          <p className="form-error" role="alert">
            Couldn’t load repayments.{' '}
            <button type="button" className="text-button" onClick={() => void history.refetch()}>
              Try again
            </button>
          </p>
        )}
        {historyStatus === 'ready' &&
          (payments.length === 0 ? (
            <p className="muted">No repayments recorded.</p>
          ) : (
            <ul>
              {payments.map((payment) => (
                <li key={payment.id}>
                  <span>
                    <LoanDate date={payment.date} />
                    {payment.note && <small>{payment.note}</small>}
                  </span>
                  <strong>{formatMoney(payment.amountMinor)}</strong>
                </li>
              ))}
            </ul>
          ))}
      </section>
    </Modal>
  );
}
