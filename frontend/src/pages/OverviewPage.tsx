import { useEffect, useState } from 'react';
import { ArrowUpRight, CalendarDays, Inbox, ReceiptText, Target, Wallet } from 'lucide-react';
import type { Page, Transaction } from '../types';
import { useWorkspace } from '../store/WorkspaceProvider';
import { budgetRows, dayTotals, monthTransactions, totals } from '../lib/analytics';
import { dateInTimeZone, daysInMonth, monthLabel, relativeMonth, shortDate } from '../lib/dates';
import { formatMoney, sumMoney } from '../lib/money';
import {
  CategoryBreakdown,
  FrequencyChart,
  SpendingTrend,
} from '../components/charts/SpendingCharts';
import { TransactionTable } from '../components/transactions/TransactionTable';
import { CategoryIcon, displayColor } from '../components/ui/CategoryIcon';
import { CardHeading, MetricCard } from '../components/ui/Shared';
import { AnimatedMoney } from '../components/ui/AnimatedMoney';

export function OverviewPage({
  navigate,
  onEdit,
}: {
  navigate: (page: Page) => void;
  onEdit: (transaction: Transaction) => void;
}) {
  const { data, month } = useWorkspace();
  const [today, setToday] = useState(() => dateInTimeZone(data.profile.timezone));

  // Refresh the date when the user's timezone or day changes.
  useEffect(() => {
    const update = () => setToday(dateInTimeZone(data.profile.timezone));
    update();
    const timer = window.setInterval(update, 30_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [data.profile.timezone]);

  const todaySpending = dayTotals(data.transactions, today);
  const current = monthTransactions(data.transactions, month);
  const previous = totals(monthTransactions(data.transactions, relativeMonth(month, -1)));
  const summary = totals(current);
  const limits = data.budgets.filter((item) => item.month === month);
  const budget = sumMoney(limits, (item) => item.limitMinor);
  const hasBudget = limits.length > 0;
  const pending = data.transactions.filter((item) => item.reviewStatus === 'needs_review');
  const change =
    previous.net > 0n
      ? Number(((summary.net - previous.net) * 10000n) / previous.net) / 100
      : undefined;
  const elapsed = today.startsWith(month) ? Number(today.slice(-2)) : daysInMonth(month);
  const recent = [...current].sort(
    (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
  );
  const rows = budgetRows(data.transactions, data.categories, data.budgets, month)
    .filter((item) => item.hasBudget)
    .sort((a, b) => (a.actualMinor === b.actualMinor ? 0 : a.actualMinor > b.actualMinor ? -1 : 1))
    .slice(0, 4);

  return (
    <div className="page-content overview-page">
      <section className="overview-hero" aria-labelledby="overview-title">
        <div className="overview-intro">
          <span className="overview-kicker">
            <span aria-hidden="true" /> YOUR OVERVIEW
          </span>
          <h1 id="overview-title">A clearer view of your money.</h1>
          <p>
            Your spending and plans for <strong>{monthLabel(month)}</strong>, all in one place.
          </p>
          <button className="overview-link" onClick={() => navigate('analytics')}>
            Explore insights <ArrowUpRight size={15} />
          </button>
        </div>
        <div className="today-panel">
          <div className="today-panel-top">
            <span>TODAY'S SPENDING</span>
            <CalendarDays size={18} aria-hidden="true" />
          </div>
          <strong>{formatMoney(todaySpending.net)}</strong>
          <span className="today-panel-date">
            {shortDate(today)} <i /> Expenses less refunds
          </span>
        </div>
      </section>
      <div className="overview-section-label">
        <span>MONTHLY SNAPSHOT</span>
        <span>{monthLabel(month)}</span>
      </div>
      <div className="metrics-grid">
        <MetricCard
          label="Net spending"
          value={<AnimatedMoney value={summary.net} />}
          detail="Your expenses, less refunds"
          icon={<Wallet size={19} />}
          trend={change === undefined ? undefined : { value: change, label: 'vs. previous month' }}
        />
        <MetricCard
          label="Budget remaining"
          value={hasBudget ? <AnimatedMoney value={budget - summary.net} /> : 'Not set'}
          detail={
            hasBudget ? `of ${formatMoney(budget)} monthly budget` : 'Set a budget to stay on track'
          }
          icon={<Target size={19} />}
          tone="green"
        />
        <MetricCard
          label="Daily average"
          value={<AnimatedMoney value={summary.net / BigInt(Math.max(elapsed, 1))} />}
          detail={`across ${elapsed} calendar days`}
          icon={<CalendarDays size={19} />}
          tone="blue"
        />
        <MetricCard
          label="Transactions"
          value={summary.count.toLocaleString('en-IN')}
          detail={`${pending.length} waiting for your review`}
          icon={<ReceiptText size={19} />}
          tone="amber"
        />
      </div>
      {!data.categories.length && (
        <div className="info-banner">
          <span>
            Welcome to your workspace. Add your categories and accounts to start organising
            expenses.
          </span>
          <a href="/settings" className="text-button">
            Set up workspace
          </a>
        </div>
      )}
      {pending.length > 0 && (
        <div className="review-banner">
          <span className="review-banner-icon">
            <Inbox size={21} />
          </span>
          <div>
            <strong>Transactions to review</strong>
            <p>
              {pending.length} {pending.length === 1 ? 'transaction is' : 'transactions are'}{' '}
              waiting for your review.
            </p>
          </div>
          <button className="button button-review" onClick={() => navigate('review')}>
            Review transactions<span>{pending.length}</span>
          </button>
        </div>
      )}
      <div className="dashboard-grid">
        <SpendingTrend transactions={data.transactions} month={month} />
        <CategoryBreakdown transactions={current} categories={data.categories} />
      </div>
      <div className="dashboard-grid">
        <section className="card recent-card">
          <CardHeading
            title="Recent transactions"
            description={`Your latest activity in ${monthLabel(month)}.`}
            action={
              <button className="text-button" onClick={() => navigate('transactions')}>
                View all
              </button>
            }
          />
          <TransactionTable items={recent} onEdit={onEdit} compact />
        </section>
        <section className="card budget-preview">
          <CardHeading
            title="Your budgets"
            description="See how your spending compares to your limits."
            action={
              <button className="text-button" onClick={() => navigate('budgets')}>
                Manage
              </button>
            }
          />
          {rows.length ? (
            <div className="budget-preview-list">
              {rows.map((row) => (
                <div className="budget-preview-item" key={row.category.id}>
                  <div className="budget-preview-top">
                    <CategoryIcon category={row.category} small />
                    <span>{row.category.name}</span>
                    <strong>{formatMoney(row.actualMinor)}</strong>
                  </div>
                  <div className={`progress-track ${row.status === 'Over budget' ? 'over' : ''}`}>
                    <span
                      style={{
                        width: `${Math.max(0, Math.min(row.ratio, 100))}%`,
                        backgroundColor:
                          row.status === 'Over budget'
                            ? '#e47777'
                            : displayColor(row.category.color),
                      }}
                    />
                  </div>
                  <div className="budget-preview-meta">
                    <span>of {formatMoney(row.limitMinor)}</span>
                    <span>
                      {row.status === 'Over budget'
                        ? 'Over budget'
                        : `${Math.max(0, Math.round(row.ratio))}% used`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mini-empty">
              <Target size={27} />
              <p>Set a monthly limit for your categories.</p>
              <button className="button button-secondary" onClick={() => navigate('budgets')}>
                Set a budget
              </button>
            </div>
          )}
        </section>
      </div>
      <div className="dashboard-grid frequency-grid">
        <FrequencyChart transactions={current} categories={data.categories} />
        <section className="card month-notes">
          <span className="notes-icon">
            <Inbox size={22} />
          </span>
          <span className="eyebrow">MONTHLY SUMMARY</span>
          <h2>Your month in numbers</h2>
          <p>
            You recorded <strong>{summary.count} expenses</strong> in {monthLabel(month)}.
          </p>
          <div className="month-note-stat">
            <span>Refunds received</span>
            <strong>{formatMoney(summary.refunds)}</strong>
          </div>
          <div className="month-note-stat">
            <span>Categories with budgets</span>
            <strong>{limits.length}</strong>
          </div>
          <button className="button button-secondary" onClick={() => navigate('analytics')}>
            Explore your analytics
          </button>
        </section>
      </div>
    </div>
  );
}
