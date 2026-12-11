import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowRight, ChevronDown, ChevronUp, MessageSquareText } from 'lucide-react';
import type { CaptureSummary } from '../../types';
import { useWorkspace } from '../../store/WorkspaceProvider';

const captureReasons: Record<string, string> = {
  scheduled_or_ambiguous_payment: 'This might be a scheduled payment or payment request.',
  possible_card_repayment: 'This might be a credit card repayment.',
  unknown_transaction_direction: 'Could not tell whether money was spent or received.',
  amount_not_found: 'Could not find an amount.',
  invalid_amount: 'Could not understand the amount.',
  invalid_transaction_date: 'Could not understand the transaction date.',
  future_transaction_date: 'The transaction date appears to be in the future.',
};

export function CaptureCard({ capture }: { capture: CaptureSummary }) {
  const { captureApi, refresh, notify } = useWorkspace();
  const [open, setOpen] = useState(false);
  const dismiss = useMutation({
    mutationFn: async () => {
      await captureApi!.dismissCapture(capture.id);
      try {
        await refresh();
        return true;
      } catch {
        return false;
      }
    },
    retry: false,
    gcTime: 0,
  });
  async function clear() {
    if (!captureApi || dismiss.isPending) return;
    try {
      const refreshed = await dismiss.mutateAsync();
      notify(
        'Message cleared',
        refreshed ? 'No transaction was created.' : 'Refresh the page to update the list.',
      );
    } catch (error) {
      notify('Could not clear message', (error as Error).message, 'error');
    } finally {
      dismiss.reset();
    }
  }
  const time = new Date(capture.receivedAt);
  const dateLabel = Number.isNaN(time.getTime())
    ? 'Recently received'
    : time.toLocaleString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
  return (
    <article className={`capture-message-card ${open ? 'is-open' : ''}`}>
      <div className="capture-message-overview">
        <div className="capture-message-symbol">
          <MessageSquareText size={19} />
        </div>
        <div className="capture-message-summary">
          <div className="capture-message-meta">
            <span>NEEDS ATTENTION</span>
            <span aria-hidden="true">·</span>
            <time dateTime={capture.receivedAt}>{dateLabel}</time>
          </div>
          <h3>We couldn’t identify this message</h3>
          <p>
            {captureReasons[capture.reason] ??
              'Spendora could not confidently identify this transaction.'}
          </p>
        </div>
        <button
          className="capture-view-button"
          disabled={dismiss.isPending}
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
        >
          {open ? 'Hide message' : 'View message'}
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>
      {open && (
        <CaptureMessage
          capture={capture}
          clearing={dismiss.isPending}
          onClear={() => void clear()}
        />
      )}
    </article>
  );
}

function CaptureMessage({
  capture,
  clearing,
  onClear,
}: {
  capture: CaptureSummary;
  clearing: boolean;
  onClear: () => void;
}) {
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
  return (
    <div className="capture-message-detail">
      {message.isPending ? (
        <p className="muted" role="status">
          Loading message…
        </p>
      ) : message.isError ? (
        <p className="form-error" role="alert">
          Could not load message.{' '}
          <button type="button" className="text-button" onClick={() => void message.refetch()}>
            Try again
          </button>
        </p>
      ) : (
        <>
          <div className="capture-detail-label">
            ORIGINAL MESSAGE <span>From {message.data.sender}</span>
          </div>
          <div className="capture-sms">{message.data.message}</div>
          <div className="capture-detail-footer">
            <p>Is this an expense? Add it manually before clearing this message.</p>
            <button
              className="button button-secondary capture-clear-button"
              disabled={clearing}
              onClick={onClear}
            >
              {clearing ? 'Clearing…' : 'Clear message'} <ArrowRight size={15} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
