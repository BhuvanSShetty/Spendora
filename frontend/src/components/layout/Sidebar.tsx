import {
  BarChart3,
  CircleHelp,
  Inbox,
  Landmark,
  LayoutDashboard,
  Link2,
  ReceiptText,
  Settings2,
  Target,
} from 'lucide-react';
import type { Page } from '../../types';
import { useWorkspace } from '../../store/WorkspaceProvider';
import { AvatarContent } from '../ui/ProfileAvatar';

export const PAGE_TITLES: Record<Page, string> = {
  overview: 'Overview',
  transactions: 'Transactions',
  analytics: 'Analytics',
  budgets: 'Budgets',
  loans: 'Loans & lending',
  review: 'Review inbox',
  connections: 'Connections',
  settings: 'Settings',
};

export function Brand() {
  return (
    <div className="brand">
      <img src="/spendora-mark.svg" width="36" height="36" alt="" />
      <span>
        spendora
        <span className="brand-dot" aria-hidden="true">
          .
        </span>
      </span>
    </div>
  );
}

export function Sidebar({
  page,
  navigate,
  onHelp,
}: {
  page: Page;
  navigate: (page: Page) => void;
  onHelp: () => void;
}) {
  const { data, photoUrl } = useWorkspace();
  const displayName = data.profile.name || 'Your workspace';
  const pending = data.transactions.filter((item) => item.reviewStatus === 'needs_review').length;
  const links = [
    { page: 'overview' as const, icon: LayoutDashboard },
    { page: 'transactions' as const, icon: ReceiptText },
    { page: 'analytics' as const, icon: BarChart3 },
    { page: 'review' as const, icon: Inbox },
  ];
  return (
    <div className="sidebar-content">
      <Brand />
      <span className="nav-label">WORKSPACE</span>
      <nav aria-label="Main navigation">
        {links.map(({ page: target, icon: Icon }) => (
          <button
            key={target}
            className={`nav-item ${page === target ? 'active' : ''}`}
            aria-current={page === target ? 'page' : undefined}
            onClick={() => navigate(target)}
          >
            <Icon size={19} strokeWidth={1.75} />
            <span>{PAGE_TITLES[target]}</span>
            {target === 'review' && pending > 0 && <span className="nav-count">{pending}</span>}
          </button>
        ))}
      </nav>
      <span className="nav-label settings-label">PLANNING</span>
      <nav aria-label="Planning">
        {[
          { page: 'budgets' as const, icon: Target },
          { page: 'loans' as const, icon: Landmark },
        ].map(({ page: target, icon: Icon }) => (
          <button
            key={target}
            className={`nav-item ${page === target ? 'active' : ''}`}
            aria-current={page === target ? 'page' : undefined}
            onClick={() => navigate(target)}
          >
            <Icon size={19} strokeWidth={1.75} />
            <span>{PAGE_TITLES[target]}</span>
          </button>
        ))}
      </nav>
      <span className="nav-label settings-label">MANAGE</span>
      <nav aria-label="Workspace settings">
        <button
          className={`nav-item ${page === 'connections' ? 'active' : ''}`}
          onClick={() => navigate('connections')}
          aria-current={page === 'connections' ? 'page' : undefined}
        >
          <Link2 size={19} strokeWidth={1.75} />
          <span>Connections</span>
        </button>
        <button
          className={`nav-item ${page === 'settings' ? 'active' : ''}`}
          onClick={() => navigate('settings')}
          aria-current={page === 'settings' ? 'page' : undefined}
        >
          <Settings2 size={19} strokeWidth={1.75} />
          <span>Settings</span>
        </button>
      </nav>
      <div className="sidebar-bottom">
        <button className="help-link" onClick={onHelp}>
          <CircleHelp size={18} />
          <span>Help & keyboard shortcuts</span>
        </button>
        <button className="profile-button" onClick={() => navigate('settings')}>
          <span className="profile-avatar photo-avatar" aria-hidden="true"><AvatarContent name={displayName} photoUrl={photoUrl} /></span>
          <span>
            <strong>{displayName}</strong>
            <small>Personal account</small>
          </span>
          <span className="profile-options">···</span>
        </button>
      </div>
    </div>
  );
}
