import { SetupGuide } from './components/settings/SetupGuide';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  BarChart3,
  Bell,
  Inbox,
  LayoutDashboard,
  Landmark,
  Link2,
  CalendarDays,
  CircleHelp,
  Menu,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Settings2,
  Target,
  X,
} from 'lucide-react';
import type { Page, Transaction } from './types';
import { useWorkspace } from './store/WorkspaceProvider';
import { greetingForTime, MONTHS } from './lib/dates';
import { PAGE_TITLES, Sidebar } from './components/layout/Sidebar';
import { LoginPage } from './components/layout/LoginPage';
import { PasswordResetPage } from './components/layout/PasswordResetPage';
import { ExpenseModal } from './components/transactions/ExpenseModal';
import { Modal, Toasts } from './components/ui/Shared';
import { AvatarContent } from './components/ui/ProfileAvatar';
import { OverviewPage } from './pages/OverviewPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { BudgetsPage } from './pages/BudgetsPage';
import { LoansPage } from './pages/LoansPage';
import { ReviewPage } from './pages/ReviewPage';
import { ConnectionsPage } from './pages/ConnectionsPage';
import { SettingsPage } from './pages/SettingsPage';
import { LandingPage } from './pages/LandingPage';
import { normalizeLegacyHash, routeFromLocation, routePath } from './lib/routes';

function currentRoute() {
  return routeFromLocation(window.location);
}

function isWorkspacePage(route: string): route is Page {
  return Object.hasOwn(PAGE_TITLES, route);
}

type AuthRoute = '' | 'login' | 'register' | 'forgot-password' | 'reset-password';

function isAuthRoute(route: string): route is AuthRoute {
  return ['', 'login', 'register', 'forgot-password', 'reset-password'].includes(route);
}

export default function App() {
  const { signedIn, restoringSession, sessionError, retrySession } = useWorkspace();
  const [route, setRoute] = useState(currentRoute);
  const requestedPage = useRef<Page | null>(isWorkspacePage(route) ? route : null);

  // Keep the route in sync with browser navigation and legacy hash links.
  useEffect(() => {
    const handleRoute = () => {
      const next = currentRoute();
      normalizeLegacyHash(
        window.location,
        window.history,
        (value) => isWorkspacePage(value) || isAuthRoute(value),
      );
      setRoute(next);
    };
    window.addEventListener('popstate', handleRoute);
    window.addEventListener('hashchange', handleRoute);
    handleRoute();
    return () => {
      window.removeEventListener('popstate', handleRoute);
      window.removeEventListener('hashchange', handleRoute);
    };
  }, []);

  // Redirect protected routes after the session has been restored.
  useLayoutEffect(() => {
    if (restoringSession || sessionError) return;
    const next = route === 'forgot-password' || route === 'reset-password'
      ? route
      : signedIn
      ? route === ''
        ? ''
        : isWorkspacePage(route)
          ? route
          : (requestedPage.current ?? 'overview')
      : route === '' || route === 'register' || route === 'login'
        ? route
        : 'login';

    if (signedIn) requestedPage.current = null;
    if (window.location.pathname !== routePath(next) || window.location.hash.startsWith('#/')) {
      window.history.replaceState(
        window.history.state,
        '',
        `${routePath(next)}${window.location.search}`,
      );
    }
    if (next !== route) setRoute(next);
  }, [route, signedIn, restoringSession, sessionError]);

  // Handle local links without reloading the workspace.
  useEffect(() => {
    function handleLink(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (
        !(anchor instanceof HTMLAnchorElement) ||
        anchor.hasAttribute('download') ||
        (anchor.target && anchor.target !== '_self')
      )
        return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || url.search || url.hash) return;
      const next = routeFromLocation(url);
      if (!isWorkspacePage(next) && !isAuthRoute(next)) return;
      event.preventDefault();
      navigate(next);
    }
    document.addEventListener('click', handleLink);
    return () => document.removeEventListener('click', handleLink);
  }, [route]);

  function navigate(next: Page | AuthRoute, replace = false) {
    if (next === route) return;
    if (replace) window.history.replaceState(window.history.state, '', routePath(next));
    else window.history.pushState(window.history.state, '', routePath(next));
    setRoute(next);
  }

  // The public landing page doesn't need private workspace data to render.
  if (route === 'forgot-password' || route === 'reset-password') {
    return <PasswordResetPage key={route} mode={route === 'forgot-password' ? 'request' : 'reset'} onBack={() => navigate('login', true)} />;
  }
  if (route === '') {
    return <LandingPage signedIn={signedIn} onNavigate={navigate} />;
  }

  if (sessionError) {
    return (
      <main className="session-status">
        <p role="alert">{sessionError}</p>
        <button type="button" className="button button-primary" onClick={retrySession}>
          Try again
        </button>
      </main>
    );
  }

  if (restoringSession) return <WorkspaceStartup />;

  return signedIn ? (
    <Workspace page={isWorkspacePage(route) ? route : 'overview'} onNavigate={navigate} />
  ) : (
    <LoginPage registering={route === 'register'} onRouteChange={navigate} />
  );
}

function WorkspaceStartup() {
  return (
    <main className="workspace-startup" role="status" aria-busy="true">
      <span className="sr-only">Checking your session and loading your workspace.</span>
      <div className="startup-layout" aria-hidden="true">
        <div className="startup-main">
          <div className="startup-header">
            <span />
          </div>
          <div className="startup-content">
            <div className="startup-heading">
              <span />
              <span />
            </div>
            <div className="startup-cards">
              <span />
              <span />
              <span />
              <span />
            </div>
            <div className="startup-panel">
              <div className="startup-loader">
                <span className="startup-mark">
                  <img src="/spendora-mark.svg" alt="" />
                </span>
                <span>Preparing your workspace</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

function WorkspaceGreeting({ name, timeZone }: { name: string; timeZone: string }) {
  const [greeting, setGreeting] = useState(() => greetingForTime(timeZone));

  useEffect(() => {
    const update = () => setGreeting(greetingForTime(timeZone));
    update();
    const timer = window.setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [timeZone]);

  const firstName = name.trim().split(/\s+/)[0] || 'there';
  return (
    <p className="workspace-greeting">
      {greeting}, <strong>{firstName}</strong>.
    </p>
  );
}

function Workspace({ page, onNavigate }: { page: Page; onNavigate: (page: Page) => void }) {
  const { data, photoUrl, month, setMonth, busy, refresh, notify } = useWorkspace();
  const [search, setSearch] = useState('');
  const [expense, setExpense] = useState<{ existing?: Transaction } | null>(null);
  const [help, setHelp] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [displayedPage, setDisplayedPage] = useState(page);
  const [pageExiting, setPageExiting] = useState(false);

  useEffect(() => {
    if (page === displayedPage) { setPageExiting(false); return; }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplayedPage(page);
      setPageExiting(false);
      return;
    }
    setPageExiting(true);
    const timer = window.setTimeout(() => { setDisplayedPage(page); setPageExiting(false); }, 160);
    return () => window.clearTimeout(timer);
  }, [page, displayedPage]);

  const searchRef = useRef<HTMLInputElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);

  const pending = data.transactions.filter((item) => item.reviewStatus === 'needs_review').length;
  const years = [
    ...new Set([
      month.slice(0, 4),
      String(new Date().getFullYear()),
      ...data.transactions.map((item) => item.date.slice(0, 4)),
    ]),
  ].sort();

  // Reset the title and scroll position when the workspace page changes.
  useLayoutEffect(() => {
    document.title = `${PAGE_TITLES[page]} · Spendora`;
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [displayedPage]);

  // Global shortcuts are ignored while the user is typing or a dialog is open.
  useEffect(() => {
    function handle(event: KeyboardEvent) {
      if (document.querySelector('dialog[open]')) return;
      const target = event.target as HTMLElement;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
        return;
      if (
        event.key === '/' ||
        ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k')
      ) {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key.toLowerCase() === 'n' && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        setExpense({});
      }
    }
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, []);

  // Dismiss the menu when clicking outside it or pressing Escape.
  useEffect(() => {
    if (!moreOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !moreRef.current?.contains(event.target)) {
        setMoreOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMoreOpen(false);
        moreButtonRef.current?.focus();
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreOpen]);

  function navigate(next: Page) {
    onNavigate(next);
    setMoreOpen(false);
    setMobileNavOpen(false);
  }

  function searchSubmit(event: FormEvent) {
    event.preventDefault();
    navigate('transactions');
  }

  async function refreshWorkspace() {
    try {
      await refresh();
    } catch (error) {
      notify('Could not refresh your workspace', (error as Error).message, 'error');
    }
  }

  return (
    <>
      <a
        href="#main-content"
        className="skip-link"
        onClick={(event) => {
          event.preventDefault();
          const main = document.getElementById('main-content');
          main?.classList.add('skip-link-target');
          main?.focus();
        }}
      >
        Skip to content
      </a>
      <div className="workspace-shell">
        <header className="topbar">
          <button type="button" className="mobile-nav-toggle icon-button" aria-label="Open navigation" onClick={() => setMobileNavOpen(true)}><Menu size={22} /></button>
          <div className="breadcrumb">
            <strong>{PAGE_TITLES[page]}</strong>
          </div>
          <form className="global-search" onSubmit={searchSubmit}>
            <Search size={17} />
            <input
              ref={searchRef}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search transactions…"
              aria-label="Search all transactions in the selected month"
            />
            <kbd>/</kbd>
          </form>
          <div className="topbar-actions">
            <button
              className="icon-button notification-button"
              aria-label={`Open review inbox, ${pending} pending transactions`}
              onClick={() => navigate('review')}
            >
              <Bell size={19} />
              {pending > 0 && <span />}
            </button>
            <button
              className="topbar-avatar photo-avatar"
              onClick={() => navigate('settings')}
              aria-label="Open profile settings"
            >
              <AvatarContent name={data.profile.name} photoUrl={photoUrl} />
            </button>
          </div>
        </header>
        <div className={`workspace-toolbar ${page === 'overview' ? 'has-greeting' : ''}`}>
          {page === 'overview' && (
            <WorkspaceGreeting name={data.profile.name} timeZone={data.profile.timezone} />
          )}
          <div className="toolbar-actions">
            <div className="period-control">
              <CalendarDays size={16} />
              <select
                aria-label="Selected month"
                value={month.slice(5, 7)}
                disabled={busy}
                onChange={(event) => setMonth(`${month.slice(0, 4)}-${event.target.value}`)}
              >
                {MONTHS.map((name, index) => (
                  <option key={name} value={String(index + 1).padStart(2, '0')}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Selected year"
                value={month.slice(0, 4)}
                disabled={busy}
                onChange={(event) => setMonth(`${event.target.value}-${month.slice(5, 7)}`)}
              >
                {years.map((year) => (
                  <option key={year}>{year}</option>
                ))}
              </select>
            </div>
            <button
              className="icon-button bordered refresh-button"
              onClick={refreshWorkspace}
              disabled={busy}
              aria-label="Refresh workspace"
            >
              <RefreshCw size={17} className={busy ? 'spin' : ''} />
            </button>
            <button className="button button-primary" onClick={() => setExpense({})}>
              <Plus size={18} />
              <span>Add expense</span>
            </button>
          </div>
        </div>
        <main
          id="main-content"
          tabIndex={-1}
          aria-busy={busy}
          onBlur={(event) => {
            if (event.target === event.currentTarget) {
              event.currentTarget.classList.remove('skip-link-target');
            }
          }}
        >
          <div key={displayedPage} className={`workspace-page-transition${pageExiting ? ' is-exiting' : ''}`} inert={pageExiting}>
          {displayedPage === 'overview' && (
            <OverviewPage navigate={navigate} onEdit={(existing) => setExpense({ existing })} />
          )}
          {displayedPage === 'transactions' && (
            <TransactionsPage
              onEdit={(existing) => setExpense({ existing })}
              search={search}
              setSearch={setSearch}
            />
          )}
          {displayedPage === 'analytics' && <AnalyticsPage />}
          {displayedPage === 'budgets' && <BudgetsPage />}
          {displayedPage === 'loans' && <LoansPage />}
          {displayedPage === 'review' && <ReviewPage />}
          {displayedPage === 'connections' && <ConnectionsPage />}
          {displayedPage === 'settings' && <SettingsPage />}
          </div>
          <SetupGuide key={data.profile.email} page={page} navigate={navigate} />
        </main>
        <footer className="app-footer">
          <span>
            spendora<span className="brand-dot">.</span>
            <span>A little more clarity.</span>
          </span>
          <span>
            Your connected workspace
            <i />
            All amounts in INR
          </span>
        </footer>
      </div>
      <nav className="mobile-dock" aria-label="Quick navigation">
        <span className="dock-brand" aria-label="Spendora">
          <img src="/spendora-mark.svg" width="28" height="28" alt="" />
          <strong>
            spendora<span className="brand-dot">.</span>
          </strong>
        </span>
        {[
          {
            page: 'overview' as const,
            label: 'Overview',
            icon: LayoutDashboard,
          },
          {
            page: 'transactions' as const,
            label: 'Transactions',
            icon: ReceiptText,
          },
          { page: 'analytics' as const, label: 'Analytics', icon: BarChart3 },
          { page: 'review' as const, label: 'Review', icon: Inbox },
        ].map(({ page: target, label, icon: Icon }) => (
          <button
            type="button"
            key={target}
            className={page === target ? 'active' : ''}
            aria-current={page === target ? 'page' : undefined}
            onClick={() => navigate(target)}
          >
            <span className="mobile-dock-icon">
              <Icon size={19} strokeWidth={1.8} />
              {target === 'review' && pending > 0 && (
                <span className="mobile-dock-count">{pending}</span>
              )}
            </span>
            <span>{label}</span>
          </button>
        ))}
        <div className="dock-more" ref={moreRef}>
          <button
            ref={moreButtonRef}
            type="button"
            className={
              !['overview', 'transactions', 'analytics', 'review'].includes(page) ? 'active' : ''
            }
            aria-label="More navigation options"
            aria-current={
              !['overview', 'transactions', 'analytics', 'review'].includes(page)
                ? 'page'
                : undefined
            }
            aria-expanded={moreOpen}
            aria-controls="more-pages"
            onClick={() => setMoreOpen((open) => !open)}
          >
            <span className="mobile-dock-icon">
              {moreOpen ? <X size={19} strokeWidth={1.8} /> : <Menu size={19} strokeWidth={1.8} />}
            </span>
            <span>More</span>
          </button>
          {moreOpen && (
            <nav id="more-pages" className="dock-more-menu" aria-label="More pages">
              <span className="dock-more-heading">More</span>
              {[
                { page: 'budgets' as const, icon: Target },
                { page: 'loans' as const, icon: Landmark },
                { page: 'connections' as const, icon: Link2 },
                { page: 'settings' as const, icon: Settings2 },
              ].map(({ page: target, icon: Icon }) => (
                <button
                  type="button"
                  key={target}
                  className={page === target ? 'current' : ''}
                  aria-current={page === target ? 'page' : undefined}
                  onClick={() => navigate(target)}
                >
                  <Icon size={18} strokeWidth={1.8} />
                  <span>{PAGE_TITLES[target]}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setHelp(true);
                }}
              >
                <CircleHelp size={18} strokeWidth={1.8} />
                <span>Help &amp; shortcuts</span>
              </button>
            </nav>
          )}
        </div>
        <button
          type="button"
          className="dock-profile"
          aria-label="Open profile settings"
          onClick={() => navigate('settings')}
        >
          <span className="dock-profile-avatar photo-avatar" aria-hidden="true">
            <AvatarContent name={data.profile.name} photoUrl={photoUrl} />
          </span>
          <span>Account</span>
        </button>
      </nav>
      {mobileNavOpen && (
        <Modal title="Navigation" className="navigation-drawer" onClose={() => setMobileNavOpen(false)}>
          <Sidebar page={page} navigate={navigate} onHelp={() => { setMobileNavOpen(false); setHelp(true); }} />
        </Modal>
      )}
      <Toasts />
      {expense && <ExpenseModal existing={expense.existing} onClose={() => setExpense(null)} />}
      {help && (
        <Modal
          title="A little help getting around"
          description="Spend less time organising and more time living."
          onClose={() => setHelp(false)}
        >
          <div className="help-content">
            <h3>Capture, then add context</h3>
            <p>
              New transaction messages can land in the review inbox. Confirm a category now, or
              choose Later to keep it for another visit.
            </p>
            <h3>Your workbook, with room to grow</h3>
            <p>
              Analytics contains spending trends, category breakdowns, and transaction frequency.
              Budgets includes the setup and actual-versus-budget views. Loans keeps the IOUs
              together.
            </p>
            <div className="keyboard-row">
              <span>Add an expense</span>
              <kbd>N</kbd>
            </div>
            <div className="keyboard-row">
              <span>Find a transaction</span>
              <kbd>/</kbd>
            </div>
            <div className="keyboard-row">
              <span>Close a dialog</span>
              <kbd>Esc</kbd>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
