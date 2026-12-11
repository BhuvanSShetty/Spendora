import { Check } from 'lucide-react';
import { useWorkspace } from '../../store/WorkspaceProvider';
import { transactionRowsPerPage } from '../../lib/display';
import { CardHeading } from '../ui/Shared';

const densityOptions = [
  { id: 'comfortable', label: 'Comfortable', previewRows: 3 },
  { id: 'compact', label: 'Compact', previewRows: 5 },
] as const;

export function TransactionDensity() {
  const { density, setDensity } = useWorkspace();

  return (
    <section className="card settings-card">
      <CardHeading
        title="Transaction row spacing"
        description="Choose how many transactions fit on a page."
      />
      <div className="density-options" role="group" aria-label="Transaction row spacing">
        {densityOptions.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={density === option.id}
            className={density === option.id ? 'selected' : ''}
            onClick={() => setDensity(option.id)}
          >
            <span
              className={`density-preview ${option.id === 'compact' ? 'compact-preview' : ''}`}
              aria-hidden="true"
            >
              {Array.from({ length: option.previewRows }, (_, index) => (
                <i key={index} />
              ))}
            </span>
            <strong>
              {option.label}
              {density === option.id && <Check size={15} aria-hidden="true" />}
            </strong>
            <span>{transactionRowsPerPage[option.id]} transactions per page</span>
          </button>
        ))}
      </div>
      <div className="density-actions">
        <p className="form-note">Saved in this browser.</p>
        <a className="text-button" href="/transactions">
          View transactions
        </a>
      </div>
    </section>
  );
}
