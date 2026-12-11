import { useState } from 'react';
import type { FormEvent } from 'react';
import { useWorkspace } from '../../store/WorkspaceProvider';
import { MONTHS, monthLabel, relativeMonth } from '../../lib/dates';
import type { BudgetCopyResult } from '../../lib/budgetCopy';
import { Modal } from '../ui/Shared';

export function CopyBudgetModal({ onClose }: { onClose: () => void }) {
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
    setError('');
    setResult(null);
    setSaving(true);
    try {
      setResult(await copyBudgets(source, replace));
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal
      title="Copy budgets from another month"
      description={`Copy category limits into ${monthLabel(month)}.`}
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      <form className="form-stack" onSubmit={submit} aria-busy={saving}>
        <div className="form-row copy-budget-period">
          <label>
            From month
            <select
              value={sourceNumber}
              onChange={(event) => {
                setSourceNumber(event.target.value);
                setResult(null);
              }}
              disabled={saving}
            >
              {MONTHS.map((label, index) => (
                <option value={String(index + 1).padStart(2, '0')} key={label}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Year
            <input
              type="number"
              min="1900"
              max="9999"
              value={sourceYear}
              onChange={(event) => {
                setSourceYear(event.target.value);
                setResult(null);
              }}
              disabled={saving}
              required
            />
          </label>
        </div>
        <label className="copy-budget-replace">
          <input
            type="checkbox"
            checked={replace}
            onChange={(event) => {
              setReplace(event.target.checked);
              setResult(null);
            }}
            disabled={saving}
          />
          <span>
            <strong>Replace existing limits</strong>
            <small>Otherwise, categories with a budget in {monthLabel(month)} are skipped.</small>
          </span>
        </label>
        {source === month && <p className="form-note">Choose a different month to copy from.</p>}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {result && (
          <div className="copy-budget-result" role="status">
            <strong>
              {result.sourceCount
                ? `${result.copied} ${result.copied === 1 ? 'budget' : 'budgets'} copied`
                : 'No budgets in the source month'}
            </strong>
            <p>
              {result.skipped} existing {result.skipped === 1 ? 'budget was' : 'budgets were'}{' '}
              skipped
              {result.unavailable ? ` · ${result.unavailable} unavailable categories skipped` : ''}.
            </p>
            {result.error && (
              <p className="form-error">
                Copy stopped: {result.error}{' '}
                {result.remaining ? `${result.remaining} more not attempted. ` : ''}
                {result.refreshFailed
                  ? 'The latest limits could not be loaded. Refresh before retrying.'
                  : 'Check the updated limits before retrying; the last request may have been saved.'}
              </p>
            )}
          </div>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="button button-secondary"
            disabled={saving}
            onClick={onClose}
          >
            {result ? 'Close' : 'Cancel'}
          </button>
          <button
            className="button button-primary"
            disabled={saving || source === month || !!result?.refreshFailed}
          >
            {saving ? 'Copying…' : 'Copy budgets'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
