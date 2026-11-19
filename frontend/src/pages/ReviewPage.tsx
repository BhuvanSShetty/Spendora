import { useState } from 'react';
import { Check, CheckCheck, Clock3, Inbox, Loader2 } from 'lucide-react';
import type { Transaction } from '../types';
import { useWorkspace } from '../store/WorkspaceProvider';
import { formatMoney } from '../lib/money';
import { shortDate } from '../lib/dates';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import { Badge, EmptyState, PageHeading } from '../components/ui/Shared';

export function ReviewPage() {
  const { data } = useWorkspace();
  const [deferred, setDeferred] = useState<string[]>([]);
  const pending = data.transactions.filter((item) => item.reviewStatus === 'needs_review').sort((a, b) => b.date.localeCompare(a.date));
  const visible = pending.filter((item) => !deferred.includes(item.id));
  const needingDetails = data.captures.filter((item) => item.status === 'needs_input');
  return <div className="page-content"><PageHeading eyebrow="CAPTURE NOW. ADD CONTEXT LATER." title="A little detail makes a difference" description="Your transactions are already saved. Give them a category, add a note, and carry on." action={<Badge tone={pending.length ? 'amber' : 'green'}>{pending.length ? `${pending.length} to review` : 'No transactions pending'}</Badge>} /><div className="review-intro"><span><Inbox size={21} /></span><div><strong>Your time, your pace.</strong><p>Review includes pending items from every month. Choosing “Later” keeps them saved and brings them back on your next visit.</p></div></div>{needingDetails.length > 0 && <div className="info-banner">{needingDetails.length} recent captured messages could not be turned into transactions. Check the original SMS and add the expense manually if needed. Source-message correction and linking are not connected yet.</div>}{visible.length ? <div className="review-card-grid">{visible.map((transaction) => <ReviewCard key={transaction.id} transaction={transaction} onLater={() => setDeferred((items) => [...items, transaction.id])} />)}</div> : <section className="card"><EmptyState icon={<CheckCheck size={30} />} title={pending.length ? 'Ready whenever you are' : needingDetails.length ? 'Your transaction reviews are complete' : 'You’re all caught up'} description={pending.length ? `${pending.length} transactions are safely saved for later.` : needingDetails.length ? 'The messages above still need manual details.' : 'Every saved transaction has been reviewed. Your next expenses will appear here.'} action={pending.length ? <button className="button button-primary" onClick={() => setDeferred([])}>Show deferred transactions</button> : undefined} /></section>}{deferred.length > 0 && visible.length > 0 && <button className="text-button deferred-button" onClick={() => setDeferred([])}>Show deferred transactions</button>}</div>;
}

function ReviewCard({ transaction, onLater }: { transaction: Transaction; onLater: () => void }) {
  const { data, confirmTransaction, saveTransaction, notify } = useWorkspace();
  const [categoryId, setCategoryId] = useState(transaction.categoryId ?? '');
  const [remarks, setRemarks] = useState(transaction.remarks);
  const [saving, setSaving] = useState(false);
  const category = data.categories.find((item) => item.id === categoryId);
  const categories = data.categories.filter((item) => item.kind === (transaction.kind === 'income' ? 'income' : 'expense'));
  async function confirm() {
    setSaving(true);
    try { await confirmTransaction(transaction, categoryId, remarks); }
    catch (error) { notify('Could not confirm transaction', (error as Error).message, 'error'); }
    finally { setSaving(false); }
  }
  async function exclude() {
    setSaving(true);
    try { await saveTransaction({ ...transaction, reviewStatus: 'excluded' }, transaction); }
    catch (error) { notify('Could not exclude transaction', (error as Error).message, 'error'); }
    finally { setSaving(false); }
  }
  return <article className="card review-card"><div className="review-card-top"><CategoryIcon category={category} /><span>{shortDate(transaction.date)}</span><Badge tone="amber">To review</Badge></div><h2>{transaction.merchant || 'Transaction'}</h2><div className="review-amount">{formatMoney(transaction.amountMinor)}</div><p className="review-account">{data.accounts.find((item) => item.id === transaction.accountId)?.name ?? 'Account not specified'} · {transaction.kind}</p><label>Category<select value={categoryId} disabled={transaction.kind === 'transfer'} onChange={(event) => setCategoryId(event.target.value)}><option value="">{transaction.kind === 'transfer' ? 'Not needed for transfers' : 'Choose a category'}</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>{!categories.length && transaction.kind !== 'transfer' && <p className="form-note"><a className="text-button" href="#/settings">Add categories in Settings</a> to finish this review.</p>}<label>Remarks <span className="optional">optional</span><input placeholder="What was it for?" value={remarks} maxLength={2000} onChange={(event) => setRemarks(event.target.value)} /></label><div className="review-card-actions"><button className="button button-primary" onClick={confirm} disabled={saving || !categoryId && transaction.kind !== 'transfer'}>{saving ? <Loader2 size={16} className="spin" /> : <Check size={16} />}Confirm</button><button className="button button-secondary" onClick={onLater} disabled={saving}><Clock3 size={16} />Later</button></div><button className="text-button subtle" onClick={exclude} disabled={saving}>Exclude from spending</button></article>;
}
