import { useState } from 'react';
import { BarChart3, ListFilter, Target } from 'lucide-react';

const previews = {
  overview: {
    label: 'Overview',
    title: 'See how you spend',
    description: 'Compare spending over time and find the categories that add up.',
    icon: BarChart3,
  },
  transactions: {
    label: 'Transactions',
    title: 'Find any transaction',
    description: 'Search, filter and categorise expenses, then export them when you need to.',
    icon: ListFilter,
  },
  budgets: {
    label: 'Budgets',
    title: 'Know what’s left to spend',
    description: 'Set limits by category and see how much room you have left.',
    icon: Target,
  },
} as const;

type Preview = keyof typeof previews;
const previewOptions: Preview[] = ['overview', 'transactions', 'budgets'];
const columnHeights = [26, 40, 34, 59, 48, 72, 65, 93];
const budgetWidths = [74, 48, 61];

export function WorkspacePreview() {
  const [selection, setSelection] = useState<Preview>('overview');
  const preview = previews[selection];

  return (
    <aside className="auth-preview" aria-labelledby="auth-preview-title">
      <div className="auth-preview-header">
        <p id="auth-preview-title">Explore Spendora</p>
        <div className="auth-preview-options" role="group" aria-label="Workspace features">
          {previewOptions.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={selection === option}
              onClick={() => setSelection(option)}
            >
              {previews[option].label}
            </button>
          ))}
        </div>
      </div>

      <div className="auth-preview-stage" aria-hidden="true">
        {previewOptions.map((option) => (
          <PreviewPanel key={option} option={option} active={selection === option} />
        ))}
      </div>

      <div className="auth-preview-copy" aria-live="polite">
        <h2>{preview.title}</h2>
        <p>{preview.description}</p>
      </div>
    </aside>
  );
}

function PreviewPanel({ option, active }: { option: Preview; active: boolean }) {
  const { icon: Icon, label } = previews[option];

  return (
    <div className={`auth-preview-window ${option}${active ? ' is-active' : ''}`}>
      <div className="auth-preview-toolbar">
        <span className="auth-preview-icon">
          <Icon size={20} strokeWidth={1.65} />
        </span>
        <span>{label}</span>
      </div>

      {option === 'overview' && (
        <div className="auth-preview-chart">
          <div className="auth-preview-gridlines" />
          {columnHeights.map((height, index) => (
            <span
              key={height}
              style={{ height: height + '%', animationDelay: index * 28 + 'ms' }}
            />
          ))}
        </div>
      )}

      {option === 'transactions' && (
        <div className="auth-preview-list">
          <div className="auth-preview-filter">
            <ListFilter size={15} />
            Filter by category
          </div>
          {['Category', 'Date', 'Amount'].map((label, index) => (
            <div
              key={label}
              className="auth-preview-list-row"
              style={{ animationDelay: index * 55 + 'ms' }}
            >
              <span className="auth-preview-row-marker" />
              <span>{label}</span>
              <span className="auth-preview-row-line" />
            </div>
          ))}
        </div>
      )}

      {option === 'budgets' && (
        <div className="auth-preview-budgets">
          <div className="auth-preview-budget-key">
            <span>Spent</span>
            <span>Remaining</span>
          </div>
          {budgetWidths.map((width, index) => (
            <div key={width} className="auth-preview-budget-track">
              <span style={{ width: width + '%', animationDelay: index * 65 + 'ms' }} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
