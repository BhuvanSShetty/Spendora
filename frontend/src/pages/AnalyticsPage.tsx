import { useState } from 'react';
import { BarChart3, ReceiptText, Shapes, Wallet } from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceProvider';
import { breakdown, monthTransactions, totals } from '../lib/analytics';
import { formatMoney } from '../lib/money';
import { CategoryBreakdown, FrequencyChart, SpendingTrend } from '../components/charts/SpendingCharts';
import { CardHeading, MetricCard, PageHeading } from '../components/ui/Shared';
import { CategoryIcon } from '../components/ui/CategoryIcon';

export function AnalyticsPage() {
  const { data, month } = useWorkspace();
  const [allTime, setAllTime] = useState(false);
  const selected = allTime ? data.transactions : monthTransactions(data.transactions, month);
  const summary = totals(selected);
  const groups = breakdown(selected, data.categories);
  const biggest = breakdown(selected.filter((t) => t.kind === 'expense'), data.categories)[0];
  return <div className="page-content"><PageHeading eyebrow="LOOK BEYOND THE NUMBERS" title="The bigger picture" description="Find your patterns, understand your habits, and make room for what matters." action={<div className="segmented" role="group" aria-label="Analytics date range"><button type="button" aria-pressed={!allTime} className={!allTime ? 'active' : ''} onClick={() => setAllTime(false)}>Selected month</button><button type="button" aria-pressed={allTime} className={allTime ? 'active' : ''} onClick={() => setAllTime(true)}>All time</button></div>} /><div className="metrics-grid"><MetricCard label="Net spending" value={formatMoney(summary.net)} detail="Expenses less refunds" icon={<Wallet size={19} />} /><MetricCard label="Largest category" value={<span className="metric-word">{biggest?.name ?? 'No expenses'}</span>} detail={biggest ? `${formatMoney(biggest.amountMinor)} before refunds` : 'Your categories will appear here'} icon={<Shapes size={19} />} tone="blue" /><MetricCard label="Average expense" value={summary.count ? formatMoney(summary.expenses / BigInt(summary.count)) : '₹0'} detail="Across individual expense transactions" icon={<BarChart3 size={19} />} tone="green" /><MetricCard label="Expenses recorded" value={summary.count} detail={`${groups.length} active spending categories`} icon={<ReceiptText size={19} />} tone="amber" /></div><SpendingTrend transactions={data.transactions} month={month} large allTime={allTime} /><div className="analytics-grid"><CategoryBreakdown transactions={selected} categories={data.categories} allTime={allTime} /><FrequencyChart transactions={selected} categories={data.categories} allTime={allTime} /></div><section className="card"><CardHeading title="Category insights" description="Net spending and frequency, side by side." /><div className="table-scroll"><table className="data-table"><thead><tr><th>Category</th><th>Expenses</th><th>Share of net spending</th><th className="align-right">Net spending</th></tr></thead><tbody>{groups.map((group) => {
    const category = data.categories.find((item) => item.id === group.id);
    const share = summary.net > 0n ? Number(group.amountMinor * 10000n / summary.net) / 100 : 0;
    return <tr key={group.id}><td><div className="inline-category"><CategoryIcon category={category} small /><strong>{group.name}</strong></div></td><td className="muted">{group.count} transactions</td><td><div className="share-cell"><div className="progress-track"><span style={{ width: `${Math.min(Math.max(share, 0), 100)}%`, backgroundColor: group.color }} /></div><span>{share.toFixed(1)}%</span></div></td><td className="align-right amount-cell">{formatMoney(group.amountMinor)}</td></tr>;
  })}</tbody></table>{!groups.length && <p className="table-empty">{allTime ? 'No expenses recorded across your history.' : 'No expenses in this month.'}</p>}</div></section></div>;
}
