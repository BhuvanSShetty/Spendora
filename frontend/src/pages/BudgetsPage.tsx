import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { CheckCircle2, ChevronDown, Copy, PencilLine, Plus, Target, TriangleAlert, Wallet } from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceProvider';
import { breakdown, budgetRows, monthTransactions, totals } from '../lib/analytics';
import { formatMoney, moneyInput, parseMoney, sumMoney } from '../lib/money';
import { MONTHS, monthLabel, relativeMonth } from '../lib/dates';
import type { BudgetCopyResult } from '../lib/budgetCopy';
import { CategoryIcon, displayColor } from '../components/ui/CategoryIcon';
import { Badge, MetricCard, Modal, PageHeading } from '../components/ui/Shared';

export function BudgetsPage() {
  const { data, month, saveBudget } = useWorkspace();
  const [view, setView] = useState<'dashboard' | 'setup'>('dashboard');
  const [editing, setEditing] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);
  const rows = budgetRows(data.transactions, data.categories, data.budgets, month);
  const budget = sumMoney(data.budgets.filter((item) => item.month === month), (item) => item.limitMinor);
  const spending = totals(monthTransactions(data.transactions, month)).net;
  const hasBudget = data.budgets.some((item) => item.month === month);
  const uncategorised = breakdown(monthTransactions(data.transactions, month), data.categories).find((item) => item.id === 'uncategorised');
  const over = rows.filter((item) => item.hasBudget && item.actualMinor > item.limitMinor).length;

  return <div className="page-content budgets-page"><PageHeading title="A plan for your spending" description="Give each category a little direction. Keep the flexibility for real life." action={<><button className="button button-secondary" onClick={() => setCopying(true)}><Copy size={16} />Copy from month</button><button className="button button-primary" onClick={() => setEditing('new')}><Plus size={17} />Set a budget</button></>} /><div className="metrics-grid budget-metrics"><MetricCard label="Monthly budget" value={hasBudget ? formatMoney(budget) : 'Not set'} detail={`${rows.filter((row) => row.hasBudget).length} categories planned`} icon={<Target size={19} />} /><MetricCard label="Spent so far" value={formatMoney(spending)} detail={monthLabel(month)} icon={<Wallet size={19} />} tone="blue" /><MetricCard label="Remaining" value={hasBudget ? formatMoney(budget - spending) : 'Not set'} detail={over ? `${over} categories over budget` : 'A little room for what’s next'} icon={over ? <TriangleAlert size={19} /> : <CheckCircle2 size={19} />} tone={over ? 'amber' : 'green'} /></div><div className="section-toolbar"><div className="page-tabs"><button className={view === 'dashboard' ? 'active' : ''} onClick={() => setView('dashboard')}>Budget dashboard</button><button className={view === 'setup' ? 'active' : ''} onClick={() => setView('setup')}>Budget setup</button></div><span className="muted">{monthLabel(month)}</span></div>{view === 'dashboard' ? <div className="budget-card-grid">{rows.map((row) => <article className="card category-budget" key={row.category.id}><div className="category-budget-head"><CategoryIcon category={row.category} /><Badge tone={!row.hasBudget ? 'neutral' : row.status === 'Over budget' ? 'red' : row.status === 'Almost there' ? 'amber' : 'green'}>{row.status}</Badge><button className="icon-button" onClick={() => setEditing(row.category.id)} aria-label={`Edit ${row.category.name} budget`}><PencilLine size={16} /></button></div><h2>{row.category.name}</h2><div className="budget-amount"><strong>{formatMoney(row.actualMinor)}</strong><span>of {row.hasBudget ? formatMoney(row.limitMinor) : 'no budget'}</span></div><div className="progress-track"><span style={{ width: `${Math.min(Math.max(row.ratio, 0), 100)}%`, backgroundColor: row.status === 'Over budget' ? '#e47777' : displayColor(row.category.color) }} /></div><div className="category-budget-footer"><span>{row.hasBudget ? row.remainingMinor >= 0n ? `${formatMoney(row.remainingMinor)} left` : `${formatMoney(-row.remainingMinor)} over` : 'Set a limit to start tracking'}</span><strong>{row.hasBudget ? `${Math.max(0, Math.round(row.ratio))}%` : '—'}</strong></div></article>)}{uncategorised && <article className="card category-budget uncategorised-budget"><div className="category-budget-head"><CategoryIcon /><Badge tone="amber">Needs a category</Badge></div><h2>Uncategorised</h2><div className="budget-amount"><strong>{formatMoney(uncategorised.amountMinor)}</strong></div><p>This spending is included in your monthly total. Assign a category to track it against a budget.</p><a className="text-button" href="/review">Open review inbox</a></article>}</div> : <section className="card budget-setup"><div className="budget-setup-mobile">{rows.map((row) => <article className="budget-setup-row" key={row.category.id}><div className="budget-setup-title"><CategoryIcon category={row.category} small /><strong>{row.category.name}</strong><button className="icon-button" onClick={() => setEditing(row.category.id)} aria-label={`Edit ${row.category.name} budget`}><PencilLine size={16} /></button></div><div className="budget-setup-values"><span>Budget <strong>{row.hasBudget ? formatMoney(row.limitMinor) : 'Not set'}</strong></span><span>Spent <strong>{formatMoney(row.actualMinor)}</strong></span><span>Remaining <strong>{row.hasBudget ? formatMoney(row.remainingMinor) : '—'}</strong></span></div><Badge tone={row.status === 'Over budget' ? 'red' : row.status === 'Almost there' ? 'amber' : row.hasBudget ? 'green' : 'neutral'}>{row.status}</Badge></article>)}{uncategorised && <article className="budget-setup-row"><div className="budget-setup-title"><CategoryIcon small /><strong>Uncategorised</strong><a className="text-button" href="/review">Review</a></div><p className="budget-setup-unassigned">{formatMoney(uncategorised.amountMinor)} spent · Needs a category</p></article>}<div className="budget-setup-total"><span>Total spent</span><strong>{formatMoney(spending)}</strong></div></div><div className="table-scroll"><table className="data-table"><thead><tr><th>Category</th><th>Budget</th><th>Actual</th><th>Remaining</th><th>Status</th><th><span className="sr-only">Edit</span></th></tr></thead><tbody>{rows.map((row) => <tr key={row.category.id}><td><div className="inline-category"><CategoryIcon category={row.category} small /><strong>{row.category.name}</strong></div></td><td>{row.hasBudget ? formatMoney(row.limitMinor) : 'Not set'}</td><td>{formatMoney(row.actualMinor)}</td><td className={row.remainingMinor < 0n && row.hasBudget ? 'negative' : ''}>{row.hasBudget ? formatMoney(row.remainingMinor) : '—'}</td><td><Badge tone={row.status === 'Over budget' ? 'red' : row.status === 'Almost there' ? 'amber' : row.hasBudget ? 'green' : 'neutral'}>{row.status}</Badge></td><td><button className="icon-button" onClick={() => setEditing(row.category.id)} aria-label={`Edit ${row.category.name} budget`}><PencilLine size={16} /></button></td></tr>)}{uncategorised && <tr><td><div className="inline-category"><CategoryIcon small /><strong>Uncategorised</strong></div></td><td>Not set</td><td>{formatMoney(uncategorised.amountMinor)}</td><td>—</td><td><Badge tone="amber">Needs a category</Badge></td><td><a className="text-button" href="/review">Review</a></td></tr>}</tbody><tfoot><tr><td>Total</td><td>{formatMoney(budget)}</td><td>{formatMoney(spending)}</td><td>{formatMoney(budget - spending)}</td><td colSpan={2}>{!hasBudget ? 'No budget set' : spending > budget ? 'Over total budget' : over ? `${over} categories over budget` : 'Within total budget'}</td></tr></tfoot></table></div></section>}<p className="page-footnote">Category budgets follow your workbook’s setup. Actual spending includes uncategorised expenses in the total.</p>{copying && <CopyBudgetModal onClose={() => setCopying(false)} />}{editing && <BudgetEditor initialCategory={editing === 'new' ? '' : editing} onClose={() => setEditing(null)} onSave={saveBudget} />}</div>;
}

function CopyBudgetModal({ onClose }: { onClose: () => void }) {
  const { month, copyBudgets } = useWorkspace();
  const [sourceNumber, setSourceNumber] = useState(() => relativeMonth(month, -1).slice(5, 7));
  const [sourceYear, setSourceYear] = useState(() => relativeMonth(month, -1).slice(0, 4));
  const source = `${sourceYear}-${sourceNumber}`;
  const [replace, setReplace] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<BudgetCopyResult | null>(null);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setError(''); setResult(null); setSaving(true);
    try { setResult(await copyBudgets(source, replace)); }
    catch (caught) { setError((caught as Error).message); }
    finally { setSaving(false); }
  }
  return <Modal title="Copy budgets from another month" description={`Copy category limits into ${monthLabel(month)}.`} onClose={() => { if (!saving) onClose(); }}>
    <form className="form-stack" onSubmit={submit} aria-busy={saving}>
      <div className="form-row copy-budget-period"><label>From month<select value={sourceNumber} onChange={(event) => { setSourceNumber(event.target.value); setResult(null); }} disabled={saving}>{MONTHS.map((label, index) => <option value={String(index + 1).padStart(2, '0')} key={label}>{label}</option>)}</select></label><label>Year<input type="number" min="1900" max="9999" value={sourceYear} onChange={(event) => { setSourceYear(event.target.value); setResult(null); }} disabled={saving} required /></label></div>
      <label className="copy-budget-replace"><input type="checkbox" checked={replace} onChange={(event) => { setReplace(event.target.checked); setResult(null); }} disabled={saving} /><span><strong>Replace existing limits</strong><small>Otherwise, categories with a budget in {monthLabel(month)} are skipped.</small></span></label>
      {source === month && <p className="form-note">Choose a different month to copy from.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {result && <div className="copy-budget-result" role="status"><strong>{result.sourceCount ? `${result.copied} ${result.copied === 1 ? 'budget' : 'budgets'} copied` : 'No budgets in the source month'}</strong><p>{result.skipped} existing {result.skipped === 1 ? 'budget was' : 'budgets were'} skipped{result.unavailable ? ` · ${result.unavailable} unavailable categories skipped` : ''}.</p>{result.error && <p className="form-error">Copy stopped: {result.error} {result.remaining ? `${result.remaining} more not attempted. ` : ''}{result.refreshFailed ? 'The latest limits could not be loaded. Refresh before retrying.' : 'Check the updated limits before retrying; the last request may have been saved.'}</p>}</div>}
      <div className="modal-actions"><button type="button" className="button button-secondary" disabled={saving} onClick={onClose}>{result ? 'Close' : 'Cancel'}</button><button className="button button-primary" disabled={saving || source === month || !!result?.refreshFailed}>{saving ? 'Copying…' : 'Copy budgets'}</button></div>
    </form>
  </Modal>;
}

function BudgetEditor({ initialCategory, onClose, onSave }: { initialCategory: string; onClose: () => void; onSave: (id: string, amount: number) => Promise<void> }) {
  const { data, month } = useWorkspace();
  const initial = data.budgets.find((item) => item.month === month && item.categoryId === initialCategory);
  const [category, setCategory] = useState(initialCategory);
  const [amount, setAmount] = useState(initial ? moneyInput(initial.limitMinor) : '');
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const categoryButtonRef = useRef<HTMLButtonElement>(null);
  const expenseCategories = data.categories.filter((item) => item.kind === 'expense');
  async function submit(event: FormEvent) {
    event.preventDefault(); setError('');
    try { if (!category) throw new Error('Choose a category.'); const value = /^0(?:\.0{1,2})?$/.test(amount.trim()) ? 0 : parseMoney(amount); setSaving(true); await onSave(category, value); onClose(); }
    catch (error) { setError((error as Error).message); }
    finally { setSaving(false); }
  }
  return <Modal title="Set a category budget" description={`A spending limit for ${monthLabel(month)}.`} onClose={() => { if (!saving) onClose(); }}><form className="form-stack" onSubmit={submit}>
    <div className="budget-category-field">
      <span id="budget-category-label">Category</span>
      <button ref={categoryButtonRef} type="button" className="budget-category-trigger" aria-expanded={categoryPickerOpen} aria-controls="budget-category-options" aria-labelledby="budget-category-label budget-category-value" onClick={() => setCategoryPickerOpen((open) => !open)}>
        <span id="budget-category-value">{expenseCategories.find((item) => item.id === category)?.name ?? 'Choose a category'}</span><ChevronDown size={16} aria-hidden="true" />
      </button>
      {categoryPickerOpen && <div id="budget-category-options" className="budget-category-options" role="radiogroup" aria-labelledby="budget-category-label">
        {expenseCategories.map((item) => <label className="budget-category-option" key={item.id}>
          <input type="radio" name="budget-category" value={item.id} checked={category === item.id} onChange={() => {
            setCategory(item.id);
            const match = data.budgets.find((budgetItem) => budgetItem.month === month && budgetItem.categoryId === item.id);
            setAmount(match ? moneyInput(match.limitMinor) : '');
            setCategoryPickerOpen(false);
            categoryButtonRef.current?.focus();
          }} />
          <span>{item.name}</span>
        </label>)}
      </div>}
    </div>
    <label>Monthly limit (₹)<input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="e.g. 6500" required /></label>
    <p className="form-note">This changes this category for {monthLabel(month)} only.</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="modal-actions"><button type="button" className="button button-secondary" disabled={saving} onClick={onClose}>Cancel</button><button className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save budget'}</button></div>
  </form></Modal>;
}
