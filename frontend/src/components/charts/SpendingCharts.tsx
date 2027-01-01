import { useEffect, useId, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Category, Transaction } from '../../types';
import { allTimeTrend, breakdown, categorySpending, totals, trend } from '../../lib/analytics';
import { chartMoney, formatMoney } from '../../lib/money';
import { CardHeading, EmptyState } from '../ui/Shared';
import { displayColor } from '../ui/CategoryIcon';

function useChartMotion() {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setAllowed(!query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return allowed;
}

const tooltipContentStyle = {
  backgroundColor: '#202020',
  color: '#f1f1f1',
  borderRadius: 10,
  border: '1px solid #464646',
  fontSize: 13,
  boxShadow: '0 6px 24px rgba(0, 0, 0, 0.3)',
};
const tooltipTextStyle = { color: '#f1f1f1' };

function MoneyTooltip({
  active,
  label,
  payload,
}: {
  active?: boolean;
  label?: unknown;
  payload?: readonly { value?: unknown; name?: unknown; color?: string }[];
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <strong>{String(label ?? '')}</strong>
      {payload.map((item, index) => (
        <div key={index}>
          <span>
            <i style={{ backgroundColor: item.color || '#bfbfbf' }} />
            {String(item.name ?? 'Spending')}
          </span>
          <b>{formatMoney(Math.round(Number(item.value) * 100))}</b>
        </div>
      ))}
    </div>
  );
}

export function SpendingTrend({
  transactions,
  month,
  large = false,
  allTime = false,
}: {
  transactions: Transaction[];
  month: string;
  large?: boolean;
  allTime?: boolean;
}) {
  const animate = useChartMotion();
  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const id = useId().replaceAll(':', '');
  const chartGranularity = allTime ? 'monthly' : granularity;
  const points = useMemo<{ label: string; current: number | null; previous?: number | null }[]>(
    () => (allTime ? allTimeTrend(transactions) : trend(transactions, month, granularity)),
    [transactions, month, granularity, allTime],
  );
  return (
    <section className={`card trend-card ${large ? 'large-chart' : ''}`}>
      <CardHeading
        title="Spending trend"
        description={
          allTime
            ? 'Net spending by month across all recorded activity.'
            : 'A little perspective on your everyday spending.'
        }
        action={
          !allTime && (
            <div className="segmented" aria-label="Chart timeframe">
              {(['daily', 'weekly', 'monthly'] as const).map((item) => (
                <button
                  type="button"
                  key={item}
                  aria-pressed={granularity === item}
                  className={granularity === item ? 'active' : ''}
                  onClick={() => setGranularity(item)}
                >
                  {item[0].toUpperCase() + item.slice(1)}
                </button>
              ))}
            </div>
          )
        }
      />
      <div className="chart-legend">
        <span>
          <i className="legend-dot purple" />
          {chartGranularity === 'monthly' ? 'Net spending' : 'This month'}
        </span>
        {chartGranularity !== 'monthly' && (
          <span>
            <i className="legend-dash" />
            Previous month
          </span>
        )}
      </div>
      {allTime && points.length === 0 ? (
        <EmptyState
          title="No spending history yet"
          description="Add an expense to start your all-time picture."
        />
      ) : (
        <div
          className="trend-canvas"
          role="img"
          aria-label={`Net spending ${chartGranularity} chart${allTime ? ' across all recorded activity' : ''}; transfers and income excluded`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={points}
              margin={{ top: 16, right: 12, bottom: 2, left: 4 }}
              accessibilityLayer
            >
              <defs>
                <linearGradient id={`${id}-area`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#c4c4c4" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="#c4c4c4" stopOpacity={0.015} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#363636" strokeDasharray="3 4" />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#b1b1b1', fontSize: 12 }}
                minTickGap={22}
                tickMargin={12}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#b1b1b1', fontSize: 12 }}
                width={55}
                tickFormatter={chartMoney}
                tickMargin={8}
              />
              <Tooltip
                content={(props) => (
                  <MoneyTooltip active={props.active} label={props.label} payload={props.payload} />
                )}
                cursor={{ stroke: '#737373', strokeDasharray: '4 4' }}
              />
              {chartGranularity !== 'monthly' && (
                <Line
                  isAnimationActive={animate}
                  type="monotone"
                  dataKey="previous"
                  name="Previous month"
                  stroke="#888888"
                  strokeWidth={1.7}
                  strokeDasharray="5 5"
                  dot={false}
                  activeDot={false}
                />
              )}
              <Area
                type="monotone"
                dataKey="current"
                name={chartGranularity === 'monthly' ? 'Net spending' : 'This month'}
                stroke="#dfdfdf"
                strokeWidth={2.6}
                fill={`url(#${id}-area)`}
                activeDot={{ r: 5, fill: '#dfdfdf', stroke: 'white', strokeWidth: 3 }}
                isAnimationActive={animate}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="chart-footnote">
        Net spending includes refunds. Transfers and income are excluded.
      </p>
    </section>
  );
}

export function CategoryBreakdown({
  transactions,
  categories,
  allTime = false,
  rangeControl,
  rangeDescription,
}: {
  transactions: Transaction[];
  categories: Category[];
  allTime?: boolean;
  rangeControl?: ReactNode;
  rangeDescription?: string;
}) {
  const animate = useChartMotion();
  const [tooltipTarget, setTooltipTarget] = useState<HTMLDivElement | null>(null);
  const { positive, credits, net, positiveTotal } = categorySpending(
    transactions,
    categories,
  );
  const slices = positive.map((group) => ({
    ...group,
    value: Number(group.amountMinor) / 100,
  }));
  return (
    <section className="card breakdown-card">
      <CardHeading
        title="Expense breakdown"
        description={
          rangeDescription ??
          (allTime
            ? 'Where your money went across all recorded activity.'
            : 'Where your money went in the selected month.')
        }
        action={rangeControl}
      />
      {!positive.length && !credits.length ? (
        <EmptyState
          title="Your picture starts here"
          description="Add an expense to see your category breakdown."
        />
      ) : (
        <>
          {slices.length ? (
            <>
              <div className="donut-group">
                <div
                  className="donut-canvas"
                  role="img"
                  aria-label="Net expense distribution by category"
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart accessibilityLayer={false}>
                      <Pie
                        data={slices}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={75}
                        outerRadius={99}
                        paddingAngle={0}
                        stroke="none"
                        startAngle={90}
                        endAngle={-270}
                        isAnimationActive={animate}
                      >
                        {slices.map((slice) => (
                          <Cell key={slice.id} fill={displayColor(slice.color)} />
                        ))}
                      </Pie>
                      {tooltipTarget && (
                        <Tooltip
                          portal={tooltipTarget}
                          formatter={(value) => formatMoney(Math.round(Number(value) * 100))}
                          contentStyle={{
                            ...tooltipContentStyle,
                            whiteSpace: 'normal',
                            overflowWrap: 'anywhere',
                            textAlign: 'center',
                          }}
                          itemStyle={tooltipTextStyle}
                          labelStyle={tooltipTextStyle}
                        />
                      )}
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="donut-label">
                    <span>{credits.length ? 'Positive spending' : 'Net spending'}</span>
                    <strong>{formatMoney(positiveTotal)}</strong>
                    <small>
                      {positive.length} {positive.length === 1 ? 'category' : 'categories'}
                    </small>
                  </div>
                </div>
                <div className="donut-tooltip-slot" ref={setTooltipTarget} />
              </div>
              <div className="breakdown-legend">
                {slices.map((slice) => (
                  <div key={slice.id}>
                    <span>
                      <i style={{ backgroundColor: displayColor(slice.color) }} />
                      {slice.name}
                    </span>
                    <strong>{formatMoney(slice.amountMinor)}</strong>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="chart-footnote">No positive category spending in this period.</p>
          )}
          {credits.length > 0 && (
            <div
              className="breakdown-legend refund-credit-list"
              aria-label="Categories with net refunds"
            >
              {credits.map((group) => (
                <div key={group.id}>
                  <span>
                    <i style={{ backgroundColor: displayColor(group.color) }} />
                    {group.name} · net refund
                  </span>
                  <strong>{formatMoney(group.amountMinor)}</strong>
                </div>
              ))}
            </div>
          )}
          <p className="chart-footnote">
            {credits.length
              ? `Net spending ${formatMoney(net)} · Negative categories shown separately`
              : 'After refunds'}{' '}
            · {totals(transactions).count} expenses
          </p>
        </>
      )}
    </section>
  );
}

export function FrequencyChart({
  transactions,
  categories,
  allTime = false,
  rangeControl,
  rangeDescription,
}: {
  transactions: Transaction[];
  categories: Category[];
  allTime?: boolean;
  rangeControl?: ReactNode;
  rangeDescription?: string;
}) {
  const animate = useChartMotion();
  const groups = breakdown(
    transactions.filter((item) => item.kind === 'expense'),
    categories,
  )
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
  return (
    <section className="card frequency-card">
      <CardHeading
        title="Transaction frequency"
        description={rangeDescription ?? 'The categories that show up most often.'}
        action={rangeControl}
      />
      {!groups.length ? (
        <EmptyState
          title="No transactions in this period"
          description={
            allTime
              ? 'No expenses recorded across your history.'
              : 'Choose another time range to see spending by category.'
          }
        />
      ) : (
        <>
          <div
            className="frequency-mobile-list"
            aria-label="Expense transaction counts by category"
          >
            {groups.map((group) => (
              <div className="frequency-mobile-row" key={group.id}>
                <div>
                  <span>
                    <i style={{ backgroundColor: displayColor(group.color) }} />
                    {group.name}
                  </span>
                  <strong>
                    {group.count} {group.count === 1 ? 'expense' : 'expenses'}
                  </strong>
                </div>
                <div className="frequency-mobile-track">
                  <i
                    style={{
                      width: `${(group.count / groups[0].count) * 100}%`,
                      backgroundColor: displayColor(group.color),
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div
            className="frequency-canvas"
            role="img"
            aria-label="Number of expense transactions per category"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={groups}
                layout="vertical"
                margin={{ left: 0, right: 24, top: 8, bottom: 8 }}
                accessibilityLayer
              >
                <CartesianGrid horizontal={false} stroke="#363636" strokeDasharray="3 4" />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#b1b1b1', fontSize: 12 }}
                />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={137}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#b1b1b1', fontSize: 12 }}
                />
                <Tooltip
                  formatter={(value) => [`${value} transactions`, 'Frequency']}
                  cursor={{ fill: '#282828' }}
                  contentStyle={tooltipContentStyle}
                  itemStyle={tooltipTextStyle}
                  labelStyle={tooltipTextStyle}
                />
                <Bar
                  isAnimationActive={animate}
                  dataKey="count"
                  maxBarSize={17}
                  radius={[0, 5, 5, 0]}
                >
                  {groups.map((group) => (
                    <Cell key={group.id} fill={displayColor(group.color)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </section>
  );
}
