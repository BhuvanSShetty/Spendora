import { useState } from 'react';
import type { FormEvent } from 'react';
import { CheckCircle2, HandCoins, Landmark, Plus } from 'lucide-react';
import type { Loan } from '../types';
import { useWorkspace } from '../store/WorkspaceProvider';
import { formatMoney, moneyInput, parseMoney, sumMoney } from '../lib/money';
import { localToday, shortDate, validDate } from '../lib/dates';
import { Badge, EmptyState, MetricCard, Modal, PageHeading } from '../components/ui/Shared';

export function LoansPage() {
  const { data, mode, saveLoan } = useWorkspace();
  const [adding, setAdding] = useState(false);
  const [repayment, setRepayment] = useState<Loan | null>(null);
  const [filter, setFilter] = useState('all');
  const lent = sumMoney(data.loans.filter((item) => item.direction === 'lent'), (item) => item.amountMinor - item.repaidMinor);
  const borrowed = sumMoney(data.loans.filter((item) => item.direction === 'borrowed'), (item) => item.amountMinor - item.repaidMinor);
  const visible = data.loans.filter((item) => filter === 'all' || (filter === 'cleared' ? item.repaidMinor === item.amountMinor : item.direction === filter));
  return <div className="page-content"><PageHeading title="Keep the little IOUs clear" description="Money lent, money borrowed, and the peace of mind of settling up." action={<button className="button button-primary" disabled={mode !== 'demo'} onClick={() => setAdding(true)}><Plus size={17} />Add a loan</button>} />{mode === 'live' && <div className="info-banner">Loan tracking is available in the demo. Your connected backend does not support loan records yet, so no loan data is saved to your live account.</div>}<div className="metrics-grid budget-metrics"><MetricCard label="People owe you" value={formatMoney(lent)} detail="Outstanding money lent" icon={<HandCoins size={19} />} tone="green" /><MetricCard label="You owe" value={formatMoney(borrowed)} detail="Outstanding money borrowed" icon={<Landmark size={19} />} /><MetricCard label="Settled up" value={data.loans.filter((item) => item.amountMinor === item.repaidMinor).length} detail="Fully cleared loan records" icon={<CheckCircle2 size={19} />} tone="blue" /></div><section className="card"><div className="transaction-toolbar"><div className="page-tabs">{[{ id: 'all', label: 'All records' }, { id: 'lent', label: 'Lent' }, { id: 'borrowed', label: 'Borrowed' }, { id: 'cleared', label: 'Cleared' }].map((item) => <button key={item.id} className={filter === item.id ? 'active' : ''} onClick={() => setFilter(item.id)}>{item.label}</button>)}</div><span className="muted">{visible.length} records</span></div>{!visible.length ? <EmptyState title="A clean slate" description="Keep your loans and repayments together when there’s something to track." /> : <div className="table-scroll"><table className="data-table"><thead><tr><th>Person</th><th>Type</th><th>Amount</th><th>Repaid</th><th>Outstanding</th><th>Status</th><th><span className="sr-only">Action</span></th></tr></thead><tbody>{visible.map((loan) => <tr key={loan.id}><td><div className="person-cell"><span className="person-avatar">{loan.name.slice(0, 1).toUpperCase()}</span><span><strong>{loan.name}</strong><small>{shortDate(loan.date)}{loan.note ? ` · ${loan.note}` : ''}</small></span></div></td><td><Badge tone={loan.direction === 'lent' ? 'purple' : 'neutral'}>{loan.direction === 'lent' ? 'Lent' : 'Borrowed'}</Badge></td><td>{formatMoney(loan.amountMinor)}</td><td className="muted">{formatMoney(loan.repaidMinor)}</td><td className="amount-cell">{formatMoney(loan.amountMinor - loan.repaidMinor)}</td><td><Badge tone={loan.repaidMinor === loan.amountMinor ? 'green' : 'amber'}>{loan.repaidMinor === loan.amountMinor ? 'Cleared' : 'Outstanding'}</Badge></td><td>{loan.repaidMinor < loan.amountMinor && <button className="text-button" onClick={() => setRepayment(loan)}>Record payment</button>}</td></tr>)}</tbody></table></div>}</section><p className="page-footnote">Loan balances are tracked separately from spending. Sample loan records stay in this browser’s demo workspace.</p>{adding && <LoanEditor onClose={() => setAdding(false)} />}{repayment && <RepaymentModal loan={repayment} onClose={() => setRepayment(null)} onSave={(amount) => { saveLoan({ ...repayment, repaidMinor: repayment.repaidMinor + amount }, repayment); setRepayment(null); }} />}</div>;
}

function LoanEditor({ onClose }: { onClose: () => void }) {
  const { saveLoan } = useWorkspace();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [direction, setDirection] = useState<'lent' | 'borrowed'>('lent');
  const [date, setDate] = useState(localToday());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  function submit(event: FormEvent) {
    event.preventDefault();
    try { if (!name.trim()) throw new Error('Enter a name.'); if (!validDate(date)) throw new Error('Choose a valid date.'); saveLoan({ name: name.trim(), amountMinor: parseMoney(amount), repaidMinor: 0, direction, date, note: note.trim() }); onClose(); }
    catch (error) { setError((error as Error).message); }
  }
  return <Modal title="Add a loan record" description="Keep track of a little money between people." onClose={onClose}><form className="form-stack" onSubmit={submit}><label>Name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="Who’s it with?" required maxLength={100} /></label><div className="form-row"><label>Type<select value={direction} onChange={(event) => setDirection(event.target.value as 'lent' | 'borrowed')}><option value="lent">I lent money</option><option value="borrowed">I borrowed money</option></select></label><label>Amount (₹)<input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" required /></label></div><label>Date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label><label>Note <span className="optional">optional</span><input value={note} onChange={(event) => setNote(event.target.value)} placeholder="A little context" maxLength={200} /></label>{error && <p className="form-error" role="alert">{error}</p>}<div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button className="button button-primary">Save record</button></div></form></Modal>;
}

function RepaymentModal({ loan, onClose, onSave }: { loan: Loan; onClose: () => void; onSave: (amount: number) => void }) {
  const remaining = loan.amountMinor - loan.repaidMinor;
  const [amount, setAmount] = useState(moneyInput(remaining));
  const [error, setError] = useState('');
  function submit(event: FormEvent) { event.preventDefault(); try { const value = parseMoney(amount); if (value > remaining) throw new Error('The payment cannot exceed the outstanding balance.'); onSave(value); } catch (error) { setError((error as Error).message); } }
  return <Modal title={`Record payment · ${loan.name}`} description={`${formatMoney(remaining)} is still outstanding.`} onClose={onClose}><form className="form-stack" onSubmit={submit}><label>Payment amount (₹)<input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} required /></label>{error && <p className="form-error" role="alert">{error}</p>}<div className="modal-actions"><button className="button button-secondary" type="button" onClick={onClose}>Cancel</button><button className="button button-primary">Record payment</button></div></form></Modal>;
}
