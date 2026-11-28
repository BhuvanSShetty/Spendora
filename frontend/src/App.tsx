import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Bell, CalendarDays, Download, Menu, Plus, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import type { Page, Transaction } from './types';
import { useWorkspace } from './store/WorkspaceProvider';
import { MONTHS } from './lib/dates';
import { monthTransactions } from './lib/analytics';
import { exportTransactions } from './lib/export';
import { PAGE_TITLES, Sidebar } from './components/layout/Sidebar';
import { ConnectModal } from './components/layout/ConnectModal';
import { ExpenseModal } from './components/transactions/ExpenseModal';
import { Modal, Toasts } from './components/ui/Shared';
import { OverviewPage } from './pages/OverviewPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { BudgetsPage } from './pages/BudgetsPage';
import { LoansPage } from './pages/LoansPage';
import { ReviewPage } from './pages/ReviewPage';
import { ConnectionsPage } from './pages/ConnectionsPage';
import { SettingsPage } from './pages/SettingsPage';

function currentPage(): Page {
  const candidate = window.location.hash.replace(/^#\/?/, '');
  return Object.hasOwn(PAGE_TITLES, candidate) ? candidate as Page : 'overview';
}

export default function App() {
  const workspace = useWorkspace();
  const { data, mode, month, setMonth, busy, refresh, notify } = workspace;
  const [page, setPage] = useState<Page>(currentPage);
  const [search, setSearch] = useState('');
  const [expense, setExpense] = useState<{ existing?: Transaction } | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [help, setHelp] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const pending = data.transactions.filter((item) => item.reviewStatus === 'needs_review').length;
  const years = [...new Set(['2025', '2026', '2027', String(new Date().getFullYear()), ...data.transactions.map((item) => item.date.slice(0, 4))])].sort();

  useEffect(() => { const handler = () => setPage(currentPage()); window.addEventListener('hashchange', handler); return () => window.removeEventListener('hashchange', handler); }, []);
  useEffect(() => { document.title = `${PAGE_TITLES[page]} · Spendora`; window.scrollTo({ top: 0, behavior: 'auto' }); }, [page]);
  useEffect(() => {
    function handle(event: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return;
      const target = event.target as HTMLElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable) return;
      if (event.key === '/' || (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); searchRef.current?.focus(); }
      if (event.key.toLowerCase() === 'n' && !event.metaKey && !event.ctrlKey) { event.preventDefault(); setExpense({}); }
    }
    window.addEventListener('keydown', handle); return () => window.removeEventListener('keydown', handle);
  }, []);

  function navigate(next: Page) { setPage(next); window.location.hash = `/${next}`; setMobileNav(false); }
  function searchSubmit(event: FormEvent) { event.preventDefault(); navigate('transactions'); }
  function exportMonth() { const transactions = monthTransactions(data.transactions, month); exportTransactions(transactions, data.categories, month); notify('Your export is ready', `${transactions.length} transactions exported as CSV.`); }
  async function refreshWorkspace() { try { await refresh(); } catch (error) { notify('Could not refresh your workspace', (error as Error).message, 'error'); } }

  const sidebarProps = { page, navigate, onConnect: () => { setMobileNav(false); setConnecting(true); }, onHelp: () => { setMobileNav(false); setHelp(true); } };
  return <><a href="#main-content" className="skip-link" onClick={(event) => { event.preventDefault(); document.getElementById('main-content')?.focus(); }}>Skip to content</a><aside className="desktop-sidebar"><Sidebar {...sidebarProps} /></aside><div className="workspace-shell"><header className="topbar"><div className="breadcrumb"><button className="icon-button mobile-menu-button" aria-label="Open navigation" onClick={() => setMobileNav(true)}><Menu size={21} /></button><span>Workspace</span><span className="breadcrumb-separator">/</span><strong>{PAGE_TITLES[page]}</strong></div><form className="global-search" onSubmit={searchSubmit}><Search size={17} /><input ref={searchRef} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search transactions…" aria-label="Search all transactions in the selected month" /><kbd>/</kbd></form><div className="topbar-actions"><span className={`connection-status ${mode}`}><i />{mode === 'demo' ? 'Demo workspace' : 'Live workspace'}</span><button className="icon-button notification-button" aria-label={`Open review inbox, ${pending} pending transactions`} onClick={() => navigate('review')}><Bell size={19} />{pending > 0 && <span />}</button><button className="topbar-avatar" onClick={() => navigate('settings')} aria-label="Open profile settings">{data.profile.name.slice(0, 1).toUpperCase()}</button></div></header><div className="workspace-toolbar"><div className="workspace-heading"><span className="workspace-mini-logo"><ShieldCheck size={16} /></span><span>Your personal money space</span></div><div className="toolbar-actions"><div className="period-control"><CalendarDays size={16} /><select aria-label="Selected month" value={month.slice(5, 7)} disabled={busy} onChange={(event) => setMonth(`${month.slice(0, 4)}-${event.target.value}`)}>{MONTHS.map((name, index) => <option key={name} value={String(index + 1).padStart(2, '0')}>{name}</option>)}</select><select aria-label="Selected year" value={month.slice(0, 4)} disabled={busy} onChange={(event) => setMonth(`${event.target.value}-${month.slice(5, 7)}`)}>{years.map((year) => <option key={year}>{year}</option>)}</select></div><button className="icon-button bordered refresh-button" onClick={refreshWorkspace} disabled={busy} aria-label="Refresh workspace"><RefreshCw size={17} className={busy ? 'spin' : ''} /></button><button className="button button-secondary toolbar-export" onClick={exportMonth}><Download size={16} /><span>Export</span></button><button className="button button-primary" onClick={() => setExpense({})}><Plus size={18} /><span>Add expense</span></button></div></div><main id="main-content" tabIndex={-1} aria-busy={busy}>
    {page === 'overview' && <OverviewPage navigate={navigate} onEdit={(existing) => setExpense({ existing })} />}
    {page === 'transactions' && <TransactionsPage onEdit={(existing) => setExpense({ existing })} search={search} setSearch={setSearch} />}
    {page === 'analytics' && <AnalyticsPage />}
    {page === 'budgets' && <BudgetsPage />}
    {page === 'loans' && <LoansPage />}
    {page === 'review' && <ReviewPage />}
    {page === 'connections' && <ConnectionsPage onConnect={() => setConnecting(true)} />}
    {page === 'settings' && <SettingsPage onConnect={() => setConnecting(true)} />}
  </main><footer className="app-footer"><span>spendora<span className="brand-dot">.</span><span>A little more clarity.</span></span><span>{mode === 'demo' ? 'Fictional sample data · Saved in this browser' : 'Your connected workspace'}<i />All amounts in INR</span></footer></div><Toasts />{expense && <ExpenseModal existing={expense.existing} onClose={() => setExpense(null)} />}{connecting && <ConnectModal onClose={() => setConnecting(false)} />}{mobileNav && <Modal title="Your workspace" onClose={() => setMobileNav(false)} className="navigation-drawer"><Sidebar {...sidebarProps} /></Modal>}{help && <Modal title="A little help getting around" description="Spend less time organising and more time living." onClose={() => setHelp(false)}><div className="help-content"><h3>Capture, then add context</h3><p>New transaction messages can land in the review inbox. Confirm a category now, or choose Later to keep it for another visit.</p><h3>Your workbook, with room to grow</h3><p>Analytics contains spending trends, category breakdowns, and transaction frequency. Budgets includes the setup and actual-versus-budget views. Loans keeps the IOUs together.</p><div className="keyboard-row"><span>Add an expense</span><kbd>N</kbd></div><div className="keyboard-row"><span>Find a transaction</span><kbd>/</kbd></div><div className="keyboard-row"><span>Close a dialog</span><kbd>Esc</kbd></div><p className="form-note">Demo changes are saved only in this browser. Connect your workspace to work with the Go API. Login and reminder delivery need their respective services to be connected.</p></div></Modal>}</>;
}
