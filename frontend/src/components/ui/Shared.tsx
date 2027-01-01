import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, CheckCircle2, CircleHelp, Inbox, X } from 'lucide-react';
import { useWorkspace } from '../../store/WorkspaceProvider';

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'green' | 'amber' | 'purple' | 'red';
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && <div className="page-heading-actions">{action}</div>}
    </div>
  );
}

export function CardHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="card-heading">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  detail,
  icon,
  trend,
  tone = 'purple',
}: {
  label: string;
  value: ReactNode;
  detail: string;
  icon: ReactNode;
  trend?: { value: number; label: string };
  tone?: 'purple' | 'green' | 'blue' | 'amber';
}) {
  return (
    <article className="metric-card">
      <div className="metric-label">
        <span>{label}</span>
        <span className={`metric-icon icon-${tone}`}>{icon}</span>
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-foot">
        {trend ? (
          <>
            <span className={`trend-pill ${trend.value <= 0 ? 'favourable' : 'unfavourable'}`}>
              {trend.value <= 0 ? <ArrowDownRight size={13} /> : <ArrowUpRight size={13} />}
              {Math.abs(trend.value).toFixed(1)}%
            </span>
            <span>{trend.label}</span>
          </>
        ) : (
          <span>{detail}</span>
        )}
      </div>
    </article>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">{icon || <Inbox size={28} />}</span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function Modal({
  title,
  description,
  children,
  onClose,
  className = '',
  open = true,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  className?: string;
  open?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useRef(`dialog-${crypto.randomUUID()}`);

  // Keep the native dialog's open state in sync with the component.
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      autoFocus={className.split(/\s+/).includes('navigation-drawer')}
      className={`modal ${className}`}
      aria-labelledby={titleId.current}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal-inner">
        <div className="modal-heading">
          <div>
            <h2 id={titleId.current}>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close dialog">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Toasts() {
  const { toasts, dismissToast } = useWorkspace();
  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast ${toast.tone}`} role="status">
          {toast.tone === 'success' ? <CheckCircle2 size={20} /> : <CircleHelp size={20} />}
          <div>
            <strong>{toast.title}</strong>
            {toast.detail && <p>{toast.detail}</p>}
          </div>
          <button
            className="icon-button"
            aria-label="Dismiss notification"
            onClick={() => dismissToast(toast.id)}
          >
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
