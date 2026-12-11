import { Download } from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceProvider';
import { exportTransactions } from '../lib/export';
import { CardHeading, PageHeading } from '../components/ui/Shared';
import { WorkspaceLists } from '../components/settings/WorkspaceLists';
import { PersonalWorkspace } from '../components/settings/PersonalWorkspace';
import { ReviewReminders } from '../components/settings/ReviewReminders';
import { TransactionDensity } from '../components/settings/TransactionDensity';

export function SettingsPage() {
  const { data } = useWorkspace();
  return (
    <div className="page-content">
      <PageHeading
        title="Your workspace, your way"
        description="A few preferences to make Spendora feel a little more like you."
      />
      <div className="settings-grid">
        <div className="settings-column">
          <WorkspaceLists section="categories" />
          <PersonalWorkspace />
          <section className="card settings-card">
            <CardHeading title="Your data" description="Export a copy of your records." />
            <div className="settings-action">
              <div>
                <strong>Export your transactions</strong>
                <p>All loaded months, with dates, categories, amounts, and remarks.</p>
              </div>
              <button
                className="button button-secondary"
                onClick={() => exportTransactions(data.transactions, data.categories, 'all-months')}
              >
                <Download size={16} />
                Export CSV
              </button>
            </div>
          </section>
        </div>
        <div className="settings-column">
          <WorkspaceLists section="accounts" />
          <TransactionDensity />
          <ReviewReminders />
        </div>
      </div>
    </div>
  );
}
