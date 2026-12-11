import { useState } from 'react';
import { BarChart3, ReceiptText, Shapes, Wallet } from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceProvider';
import { breakdown, chartRangeTransactions, monthTransactions, totals } from '../lib/analytics';
import type { ChartRange } from '../lib/analytics';
import { formatMoney } from '../lib/money';
import {
  CategoryBreakdown,
  FrequencyChart,
  SpendingTrend,
} from '../components/charts/SpendingCharts';
import { CardHeading, MetricCard, PageHeading } from '../components/ui/Shared';
import { CategoryIcon, displayColor } from '../components/ui/CategoryIcon';

export function AnalyticsPage() {
  const { data, month } = useWorkspace();
  const [allTime, setAllTime] = useState(false);
  const [breakdownRange, setBreakdownRange] = useState<ChartRange>('month');
  const [frequencyRange, setFrequencyRange] = useState<ChartRange>('month');
  const [insightsRange, setInsightsRange] = useState<ChartRange>('month');
  const selected = allTime ? data.transactions : monthTransactions(data.transactions, month);
  const summary = totals(selected);
  const groups = breakdown(selected, data.categories);
  const insightTransactions = chartRangeTransactions(data.transactions, insightsRange, month);
  const insightGroups = breakdown(insightTransactions, data.categories);
  const insightTotals = totals(insightTransactions);
  const biggest = groups.find((group) => group.amountMinor > 0n);
  return (
    <div className="page-content analytics-page">
      <PageHeading
        eyebrow="LOOK BEYOND THE NUMBERS"
        title="The bigger picture"
        description="Your summary uses the selected month or all time. Choose a separate range for each breakdown below."
        action={
          <div className="segmented" role="group" aria-label="Analytics date range">
            <button
              type="button"
              aria-pressed={!allTime}
              className={!allTime ? 'active' : ''}
              onClick={() => setAllTime(false)}
            >
              Selected month
            </button>
            <button
              type="button"
              aria-pressed={allTime}
              className={allTime ? 'active' : ''}
              onClick={() => setAllTime(true)}
            >
              All time
            </button>
          </div>
        }
      />
      <div className="metrics-grid">
        <MetricCard
          label="Net spending"
          value={formatMoney(summary.net)}
          detail="Expenses less refunds"
          icon={<Wallet size={19} />}
        />
        <MetricCard
          label="Largest category"
          value={<span className="metric-word">{biggest?.name ?? 'No expenses'}</span>}
          detail={
            biggest
              ? `${formatMoney(biggest.amountMinor)} after refunds`
              : 'Your categories will appear here'
          }
          icon={<Shapes size={19} />}
          tone="blue"
        />
        <MetricCard
          label="Average expense"
          value={summary.count ? formatMoney(summary.expenses / BigInt(summary.count)) : '₹0'}
          detail="Across individual expense transactions"
          icon={<BarChart3 size={19} />}
          tone="green"
        />
        <MetricCard
          label="Expenses recorded"
          value={summary.count}
          detail={`${groups.length} active spending categories`}
          icon={<ReceiptText size={19} />}
          tone="amber"
        />
      </div>
      <SpendingTrend transactions={data.transactions} month={month} large allTime={allTime} />
      <div className="analytics-grid">
        <CategoryBreakdown
          transactions={chartRangeTransactions(data.transactions, breakdownRange, month)}
          categories={data.categories}
          allTime={breakdownRange === 'all'}
          rangeDescription={rangeDescription(breakdownRange)}
          rangeControl={
            <RangeSelect
              label="Expense breakdown time range"
              value={breakdownRange}
              onChange={setBreakdownRange}
            />
          }
        />
        <FrequencyChart
          transactions={chartRangeTransactions(data.transactions, frequencyRange, month)}
          categories={data.categories}
          allTime={frequencyRange === 'all'}
          rangeDescription={rangeDescription(frequencyRange)}
          rangeControl={
            <RangeSelect
              label="Transaction frequency time range"
              value={frequencyRange}
              onChange={setFrequencyRange}
            />
          }
        />
      </div>
      <section className="card analytics-insights">
        <CardHeading
          title="Category insights"
          description={`${rangeDescription(insightsRange)} · Net spending and frequency`}
          action={
            <RangeSelect
              label="Category insights time range"
              value={insightsRange}
              onChange={setInsightsRange}
            />
          }
        />
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Category</th>
                <th>Expenses</th>
                <th>Share of net spending</th>
                <th className="align-right">Net spending</th>
              </tr>
            </thead>
            <tbody>
              {insightGroups.map((group) => {
                const category = data.categories.find((item) => item.id === group.id);
                const share =
                  insightTotals.net > 0n
                    ? Number((group.amountMinor * 10000n) / insightTotals.net) / 100
                    : 0;
                return (
                  <tr key={group.id}>
                    <td>
                      <div className="inline-category">
                        <CategoryIcon category={category} small />
                        <strong>{group.name}</strong>
                      </div>
                    </td>
                    <td className="muted">
                      {group.count} {group.count === 1 ? 'transaction' : 'transactions'}
                    </td>
                    <td>
                      <div className="share-cell">
                        <div className="progress-track">
                          <span
                            style={{
                              width: `${Math.min(Math.max(share, 0), 100)}%`,
                              backgroundColor: displayColor(group.color),
                            }}
                          />
                        </div>
                        <span>{share.toFixed(1)}%</span>
                      </div>
                    </td>
                    <td className="align-right amount-cell">{formatMoney(group.amountMinor)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!insightGroups.length && (
            <p className="table-empty">
              {insightsRange === 'all'
                ? 'No expenses recorded across your history.'
                : 'No expenses in this period.'}
            </p>
          )}
        </div>
        <div className="analytics-insights-mobile">
          {insightGroups.map((group) => {
            const category = data.categories.find((item) => item.id === group.id);
            const share =
              insightTotals.net > 0n
                ? Number((group.amountMinor * 10000n) / insightTotals.net) / 100
                : 0;
            return (
              <div className="insight-mobile-row" key={group.id}>
                <div className="insight-mobile-title">
                  <CategoryIcon category={category} small />
                  <div>
                    <strong>{group.name}</strong>
                    <span>
                      {group.count} {group.count === 1 ? 'transaction' : 'transactions'}
                    </span>
                  </div>
                  <b>{formatMoney(group.amountMinor)}</b>
                </div>
                <div className="insight-mobile-share">
                  <div className="progress-track">
                    <span
                      style={{
                        width: `${Math.min(Math.max(share, 0), 100)}%`,
                        backgroundColor: displayColor(group.color),
                      }}
                    />
                  </div>
                  <span>{share.toFixed(1)}%</span>
                </div>
              </div>
            );
          })}
          {!insightGroups.length && (
            <p className="table-empty">
              {insightsRange === 'all'
                ? 'No expenses recorded across your history.'
                : 'No expenses in this period.'}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

function rangeDescription(range: ChartRange): string {
  return range === 'week'
    ? 'Current week · Monday to Sunday'
    : range === 'month'
      ? 'For the month selected above'
      : 'Across all recorded activity';
}
function RangeSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: ChartRange;
  onChange: (range: ChartRange) => void;
}) {
  return (
    <select
      className="analytics-range-select"
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value as ChartRange)}
    >
      <option value="week">This week</option>
      <option value="month">Selected month</option>
      <option value="all">All time</option>
    </select>
  );
}
