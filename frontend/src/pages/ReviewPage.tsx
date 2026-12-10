import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowRight, Check, CheckCheck, ChevronDown, ChevronUp, Clock3, Inbox, Loader2, MessageSquareText, ShieldCheck, Sparkles }  from 'lucide-react';
import type { CaptureSummary, Transaction } from '../types';
import { useWorkspace } from '../store/WorkspaceProvider';
import { formatMoney } from '../lib/money';
import { shortDate } from '../lib/dates';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import { Badge, EmptyState, PageHeading } from '../components/ui/Shared';

export function ReviewPage() {
  const { data } = useWorkspace();
  const [deferred, setDeferred] = useState<string[]>([]);
  const [section, setSection] = useState<'transactions' | 'messages'>('transactions');
  const pending = data.transactions.filter((item) => item.reviewStatus === 'needs_review').sort((a, b) => b.date.localeCompare(a.date));
  const visible = pending.filter((item) => !deferred.includes(item.id));
  const needingDetails = data.captures.filter((item) => item.status === 'needs_input');

  return <div className="page-content">
    <PageHeading eyebrow="CAPTURE NOW. ADD CONTEXT LATER." title="Your review inbox" description="A little attention today, a clearer picture tomorrow." />
    <nav className="review-section-nav" aria-label="Review inbox sections">
      <button type="button" className={`review-section-tab ${section === 'transactions' ? 'is-active' : ''}`} aria-pressed={section === 'transactions'} onClick={() => setSection('transactions')}><Inbox size={18} /><span>Transactions</span><span className="review-section-count">{pending.length}</span></button>
      <button type="button" className={`review-section-tab ${section === 'messages' ? 'is-active' : ''}`} aria-pressed={section === 'messages'} onClick={() => setSection('messages')}><MessageSquareText size={18} /><span>Captured messages</span><span className={`review-section-count ${needingDetails.length ? 'has-items' : ''}`}>{needingDetails.length}</span></button>
    </nav>
    {section === 'transactions' ? <>
      <div className="review-intro"><span><Inbox size={21} /></span><div><strong>Your time, your pace.</strong><p>Review includes pending items from every month. Choosing “Later” keeps them saved for your next visit.</p></div></div>
      {visible.length ? <div className="review-card-grid">{visible.map((transaction) => <ReviewCard key={transaction.id} transaction={transaction} onLater={() => setDeferred((items) => [...items, transaction.id])} />)}</div> : <section className="card"><EmptyState icon={<CheckCheck size={30} />} title={pending.length ? 'Ready whenever you are' : 'No transactions to review'} description={pending.length ? `${pending.length} transactions are safely saved for later.` : 'Your reviewed transactions are all up to date.'} action={pending.length ? <button className="button button-primary" onClick={() => setDeferred([])}>Show deferred transactions</button> : undefined} /></section>}
      {deferred.length > 0 && visible.length > 0 && <button className="text-button deferred-button" onClick={() => setDeferred([])}>Show deferred transactions</button>}
    </> : <section className="capture-review-section" aria-label="Captured messages">
      <div className="capture-section-header"><div className="capture-section-icon"><MessageSquareText size={21} /></div><div><span className="capture-kicker">YOUR CAPTURE INBOX</span><h2>Messages to look into</h2><p>These messages arrived safely, but need a closer look before they can become transactions.</p></div><div className="capture-section-total"><strong>{needingDetails.length}</strong><span>{needingDetails.length === 1 ? 'message' : 'messages'}</span></div></div>
      {needingDetails.length ? <div className="capture-message-list">{needingDetails.map((capture) => <CaptureCard key={capture.id} capture={capture} />)}</div> : <div className="capture-empty"><span><Sparkles size={22} /></span><div><strong>Nothing needs a closer look</strong><p>Any messages Spendora can’t recognize will appear here.</p></div></div>}
      <div className="capture-privacy"><ShieldCheck size={16} /> Messages are only visible to your signed-in account.</div>
    </section>}
  </div>;
}

function ReviewCard({ transaction, onLater }: { transaction: Transaction; onLater: () => void }) {
  const { data, confirmTransaction, saveTransaction, notify } = useWorkspace();
  const [kind, setKind] = useState(transaction.kind);
  const [categoryId, setCategoryId] = useState(transaction.categoryId ?? '');
  const [remarks, setRemarks] = useState(transaction.remarks);
  const [saving, setSaving] = useState(false);
  const category = data.categories.find((item) => item.id === categoryId);
  const categories = data.categories.filter((item) => item.kind === (kind === 'income' ? 'income' : 'expense'));
  async function confirm() {
    setSaving(true);
    try { await confirmTransaction(transaction, categoryId, remarks, kind); }
    catch (error) { notify('Could not confirm transaction', (error as Error).message, 'error'); }
    finally { setSaving(false); }
  }
  async function exclude() {
    setSaving(true);
    try { await saveTransaction({ ...transaction, reviewStatus: 'excluded' }, transaction); }
    catch (error) { notify('Could not exclude transaction', (error as Error).message, 'error'); }
    finally { setSaving(false); }
  }
  return <article className="card review-card"><div className="review-card-top"><CategoryIcon category={category} /><span>{shortDate(transaction.date)}</span><Badge tone="amber">To review</Badge></div><h2>{transaction.merchant || 'Transaction'}</h2><div className="review-amount">{formatMoney(transaction.amountMinor)}</div><p className="review-account">{data.accounts.find((item) => item.id === transaction.accountId)?.name ?? 'Account not specified'} · {kind}</p>{(transaction.kind === 'income' || transaction.kind === 'refund') && <label>Money received as<select value={kind} disabled={saving} onChange={(event) => { setKind(event.target.value as 'income' | 'refund'); setCategoryId(''); }}><option value="income">Income</option><option value="refund">Refund</option></select></label>}<label>{kind === 'refund' ? 'Expense category to refund' : 'Category'}<select value={categoryId} disabled={kind === 'transfer' || saving} onChange={(event) => setCategoryId(event.target.value)}><option value="">{kind === 'transfer' ? 'Not needed for transfers' : 'Choose a category'}</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>{kind === 'refund' && <p className="form-note">Once confirmed, this reduces the chosen category’s spending in the month of this refund.</p>}{!categories.length && kind !== 'transfer' && <p className="form-note"><a className="text-button" href="/settings">Add categories in Settings</a> to finish this review.</p>}<label>Remarks <span className="optional">optional</span><input placeholder="What was it for?" value={remarks} maxLength={2000} onChange={(event) => setRemarks(event.target.value)} /></label><div className="review-card-actions"><button className="button button-primary" onClick={confirm} disabled={saving || !categoryId && kind !== 'transfer'}>{saving ? <Loader2 size={16} className="spin" /> : <Check size={16} />}Confirm</button><button className="button button-secondary" onClick={onLater} disabled={saving}><Clock3 size={16} />Later</button></div><button className="text-button subtle" onClick={exclude} disabled={saving}>Exclude from spending</button></article>;
}

const captureReasons: Record<string, string> = {
 scheduled_or_ambiguous_payment: 'This might be a scheduled payment or payment request.',
 possible_card_repayment: 'This might be a credit card repayment.',
 unknown_transaction_direction: 'Could not tell whether money was spent or received.',
 amount_not_found: 'Could not find an amount.',
 invalid_amount: 'Could not understand the amount.',
 invalid_transaction_date: 'Could not understand the transaction date.',
 future_transaction_date: 'The transaction date appears to be in the future.',
};

function CaptureCard({ capture }: { capture: CaptureSummary }) {
 const { captureApi, refresh, notify } = useWorkspace();
 const [open, setOpen] = useState(false);
 const dismiss = useMutation({ mutationFn: async () => {
  await captureApi!.dismissCapture(capture.id);
  try { await refresh(); return true; } catch { return false; }
 }, retry: false, gcTime: 0 });
 async function clear() {
  if (!captureApi || dismiss.isPending) return;
  try {
   const refreshed = await dismiss.mutateAsync();
   notify('Message cleared', refreshed ? 'No transaction was created.' : 'Refresh the page to update the list.');
  } catch (error) { notify('Could not clear message', (error as Error).message, 'error'); }
  finally { dismiss.reset(); }
 }
 const time = new Date(capture.receivedAt);
 const dateLabel = Number.isNaN(time.getTime()) ? 'Recently received' : time.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
 return <article className={`capture-message-card ${open ? 'is-open' : ''}`}>
  <div className="capture-message-overview"><div className="capture-message-symbol"><MessageSquareText size={19} /></div><div className="capture-message-summary"><div className="capture-message-meta"><span>NEEDS ATTENTION</span><span aria-hidden="true">·</span><time dateTime={capture.receivedAt}>{dateLabel}</time></div><h3>We couldn’t identify this message</h3><p>{captureReasons[capture.reason] ?? 'Spendora could not confidently identify this transaction.'}</p></div><button className="capture-view-button" disabled={dismiss.isPending} onClick={() => setOpen((value) => !value)} aria-expanded={open}>{open ? 'Hide message' : 'View message'}{open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</button></div>
  {open && <CaptureMessage capture={capture} clearing={dismiss.isPending} onClear={() => void clear()} />}
 </article>;
}

function CaptureMessage({ capture, clearing, onClear }: { capture: CaptureSummary; clearing: boolean; onClear: () => void }) {
 const { captureApi, sessionId } = useWorkspace();
 const message = useQuery({
  queryKey: ['capture-message', sessionId, capture.id],
  queryFn: ({ signal }) => captureApi!.getCaptureMessage(capture.id, signal),
  enabled: !!captureApi,
  gcTime: 0,
  retry: false,
  refetchOnReconnect: false,
  refetchOnWindowFocus: false,
 });
 return <div className="capture-message-detail">
  {message.isPending ? <p className="muted" role="status">Loading message…</p> : message.isError ? <p className="form-error" role="alert">Could not load message. <button type="button" className="text-button" onClick={() => void message.refetch()}>Try again</button></p> : <>
   <div className="capture-detail-label">ORIGINAL MESSAGE <span>From {message.data.sender}</span></div>
   <div className="capture-sms">{message.data.message}</div>
   <div className="capture-detail-footer"><p>Is this an expense? Add it manually before clearing this message.</p><button className="button button-secondary capture-clear-button" disabled={clearing} onClick={onClear}>{clearing ? 'Clearing…' : 'Clear message'} <ArrowRight size={15} /></button></div>
  </>}
 </div>;
}
