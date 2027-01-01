import { useState } from 'react';
import { CheckCircle2, Copy, PencilLine, Plus, Target, TriangleAlert, Wallet } from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceProvider';
import { breakdown, budgetRows, monthTransactions, totals } from '../lib/analytics';
import { formatMoney, sumMoney } from '../lib/money';
import { monthLabel } from '../lib/dates';
import { CategoryIcon, displayColor } from '../components/ui/CategoryIcon';
import { Badge, MetricCard, PageHeading } from '../components/ui/Shared';
import { AnimatedMoney } from '../components/ui/AnimatedMoney';
import { BudgetEditor } from '../components/budgets/BudgetEditor';
import { CopyBudgetModal } from '../components/budgets/CopyBudgetModal';

type BudgetRow = ReturnType<typeof budgetRows>[number];

function budgetStatusTone(row: BudgetRow): 'neutral' | 'red' | 'amber' | 'green' {
  if (!row.hasBudget) return 'neutral';
  if (row.status === 'Over budget') return 'red';
  if (row.status === 'Almost there') return 'amber';
  return 'green';
}

function remainingBudgetDescription(row: BudgetRow): string {
  if (!row.hasBudget) return 'Set a limit to start tracking';
  if (row.remainingMinor >= 0n) return `${formatMoney(row.remainingMinor)} left`;
  return `${formatMoney(-row.remainingMinor)} over`;
}

export function BudgetsPage() {
  const { data, month, saveBudget } = useWorkspace();
  const [view, setView] = useState<'dashboard' | 'setup'>('dashboard');
  const [editing, setEditing] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);
  const rows = budgetRows(data.transactions, data.categories, data.budgets, month);
  const budget = sumMoney(
    data.budgets.filter((item) => item.month === month),
    (item) => item.limitMinor,
  );
  const selectedMonthTransactions = monthTransactions(data.transactions, month);
  const spending = totals(selectedMonthTransactions).net;
  const hasBudget = data.budgets.some((item) => item.month === month);
  const uncategorised = breakdown(selectedMonthTransactions, data.categories).find(
    (item) => item.id === 'uncategorised',
  );
  const over = rows.filter((item) => item.hasBudget && item.actualMinor > item.limitMinor).length;

  return (
    <div className="page-content budgets-page">
      <PageHeading
        title="A plan for your spending"
        description="Give each category a little direction. Keep the flexibility for real life."
        action={
          <>
            <button className="button button-secondary" onClick={() => setCopying(true)}>
              <Copy size={16} />
              Copy from month
            </button>
            <button className="button button-primary" onClick={() => setEditing('new')}>
              <Plus size={17} />
              Set a budget
            </button>
          </>
        }
      />
      <div className="metrics-grid budget-metrics">
        <MetricCard
          label="Monthly budget"
          value={hasBudget ? formatMoney(budget) : 'Not set'}
          detail={`${rows.filter((row) => row.hasBudget).length} categories planned`}
          icon={<Target size={19} />}
        />
        <MetricCard
          label="Spent so far"
          value={formatMoney(spending)}
          detail={monthLabel(month)}
          icon={<Wallet size={19} />}
          tone="blue"
        />
        <MetricCard
          label="Remaining"
          value={hasBudget ? <AnimatedMoney value={budget - spending} /> : 'Not set'}
          detail={over ? `${over} categories over budget` : 'A little room for what’s next'}
          icon={over ? <TriangleAlert size={19} /> : <CheckCircle2 size={19} />}
          tone={over ? 'amber' : 'green'}
        />
      </div>
      <div className="section-toolbar">
        <div className="page-tabs">
          <button
            className={view === 'dashboard' ? 'active' : ''}
            onClick={() => setView('dashboard')}
          >
            Budget dashboard
          </button>
          <button className={view === 'setup' ? 'active' : ''} onClick={() => setView('setup')}>
            Budget setup
          </button>
        </div>
        <span className="muted">{monthLabel(month)}</span>
      </div>
      {view === 'dashboard' ? (
        <div className="budget-card-grid">
          {rows.map((row) => (
            <article className="card category-budget" key={row.category.id}>
              <div className="category-budget-head">
                <CategoryIcon category={row.category} />
                <Badge tone={budgetStatusTone(row)}>{row.status}</Badge>
                <button
                  className="icon-button"
                  onClick={() => setEditing(row.category.id)}
                  aria-label={`Edit ${row.category.name} budget`}
                >
                  <PencilLine size={16} />
                </button>
              </div>
              <h2>{row.category.name}</h2>
              <div className="budget-amount">
                <strong>{formatMoney(row.actualMinor)}</strong>
                <span>of {row.hasBudget ? formatMoney(row.limitMinor) : 'no budget'}</span>
              </div>
              <div className="progress-track">
                <span
                  style={{
                    width: `${Math.min(Math.max(row.ratio, 0), 100)}%`,
                    backgroundColor:
                      row.status === 'Over budget' ? '#e47777' : displayColor(row.category.color),
                  }}
                />
              </div>
              <div className="category-budget-footer">
                <span>{row.hasBudget ? <><AnimatedMoney value={row.remainingMinor < 0n ? -row.remainingMinor : row.remainingMinor} /> {row.remainingMinor < 0n ? 'over' : 'left'}</> : remainingBudgetDescription(row)}</span>
                <strong>{row.hasBudget ? `${Math.max(0, Math.round(row.ratio))}%` : '—'}</strong>
              </div>
            </article>
          ))}
          {uncategorised && (
            <article className="card category-budget uncategorised-budget">
              <div className="category-budget-head">
                <CategoryIcon />
                <Badge tone="amber">Needs a category</Badge>
              </div>
              <h2>Uncategorised</h2>
              <div className="budget-amount">
                <strong>{formatMoney(uncategorised.amountMinor)}</strong>
              </div>
              <p>
                This spending is included in your monthly total. Assign a category to track it
                against a budget.
              </p>
              <a className="text-button" href="/review">
                Open review inbox
              </a>
            </article>
          )}
        </div>
      ) : (
        <section className="card budget-setup">
          <div className="budget-setup-mobile">
            {rows.map((row) => (
              <article className="budget-setup-row" key={row.category.id}>
                <div className="budget-setup-title">
                  <CategoryIcon category={row.category} small />
                  <strong>{row.category.name}</strong>
                  <button
                    className="icon-button"
                    onClick={() => setEditing(row.category.id)}
                    aria-label={`Edit ${row.category.name} budget`}
                  >
                    <PencilLine size={16} />
                  </button>
                </div>
                <div className="budget-setup-values">
                  <span>
                    Budget{' '}
                    <strong>{row.hasBudget ? formatMoney(row.limitMinor) : 'Not set'}</strong>
                  </span>
                  <span>
                    Spent <strong>{formatMoney(row.actualMinor)}</strong>
                  </span>
                  <span>
                    Remaining{' '}
                    <strong>{row.hasBudget ? formatMoney(row.remainingMinor) : '—'}</strong>
                  </span>
                </div>
                <Badge tone={budgetStatusTone(row)}>{row.status}</Badge>
              </article>
            ))}
            {uncategorised && (
              <article className="budget-setup-row">
                <div className="budget-setup-title">
                  <CategoryIcon small />
                  <strong>Uncategorised</strong>
                  <a className="text-button" href="/review">
                    Review
                  </a>
                </div>
                <p className="budget-setup-unassigned">
                  {formatMoney(uncategorised.amountMinor)} spent · Needs a category
                </p>
              </article>
            )}
            <div className="budget-setup-total">
              <span>Total spent</span>
              <strong>{formatMoney(spending)}</strong>
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Budget</th>
                  <th>Actual</th>
                  <th>Remaining</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Edit</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.category.id}>
                    <td>
                      <div className="inline-category">
                        <CategoryIcon category={row.category} small />
                        <strong>{row.category.name}</strong>
                      </div>
                    </td>
                    <td>{row.hasBudget ? formatMoney(row.limitMinor) : 'Not set'}</td>
                    <td>{formatMoney(row.actualMinor)}</td>
                    <td className={row.remainingMinor < 0n && row.hasBudget ? 'negative' : ''}>
                      {row.hasBudget ? formatMoney(row.remainingMinor) : '—'}
                    </td>
                    <td>
                      <Badge tone={budgetStatusTone(row)}>{row.status}</Badge>
                    </td>
                    <td>
                      <button
                        className="icon-button"
                        onClick={() => setEditing(row.category.id)}
                        aria-label={`Edit ${row.category.name} budget`}
                      >
                        <PencilLine size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
                {uncategorised && (
                  <tr>
                    <td>
                      <div className="inline-category">
                        <CategoryIcon small />
                        <strong>Uncategorised</strong>
                      </div>
                    </td>
                    <td>Not set</td>
                    <td>{formatMoney(uncategorised.amountMinor)}</td>
                    <td>—</td>
                    <td>
                      <Badge tone="amber">Needs a category</Badge>
                    </td>
                    <td>
                      <a className="text-button" href="/review">
                        Review
                      </a>
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td>{formatMoney(budget)}</td>
                  <td>{formatMoney(spending)}</td>
                  <td>{formatMoney(budget - spending)}</td>
                  <td colSpan={2}>
                    {!hasBudget
                      ? 'No budget set'
                      : spending > budget
                        ? 'Over total budget'
                        : over
                          ? `${over} categories over budget`
                          : 'Within total budget'}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}
      <p className="page-footnote">
        Category budgets follow your workbook’s setup. Actual spending includes uncategorised
        expenses in the total.
      </p>
      {copying && <CopyBudgetModal onClose={() => setCopying(false)} />}
      {editing && (
        <BudgetEditor
          initialCategory={editing === 'new' ? '' : editing}
          onClose={() => setEditing(null)}
          onSave={saveBudget}
        />
      )}
    </div>
  );
}
