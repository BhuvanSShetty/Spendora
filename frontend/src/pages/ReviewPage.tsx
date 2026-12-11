import { useState } from 'react';
import { CheckCheck, Inbox, MessageSquareText, ShieldCheck, Sparkles } from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceProvider';
import { EmptyState, PageHeading } from '../components/ui/Shared';
import { CaptureCard } from '../components/review/CaptureCard';
import { ReviewCard } from '../components/review/ReviewCard';

export function ReviewPage() {
  const { data } = useWorkspace();
  const [deferred, setDeferred] = useState<string[]>([]);
  const [section, setSection] = useState<'transactions' | 'messages'>('transactions');
  const pending = data.transactions
    .filter((item) => item.reviewStatus === 'needs_review')
    .sort((a, b) => b.date.localeCompare(a.date));
  const visible = pending.filter((item) => !deferred.includes(item.id));
  const needingDetails = data.captures.filter((item) => item.status === 'needs_input');

  return (
    <div className="page-content">
      <PageHeading
        eyebrow="CAPTURE NOW. ADD CONTEXT LATER."
        title="Your review inbox"
        description="A little attention today, a clearer picture tomorrow."
      />
      <nav className="review-section-nav" aria-label="Review inbox sections">
        <button
          type="button"
          className={`review-section-tab ${section === 'transactions' ? 'is-active' : ''}`}
          aria-pressed={section === 'transactions'}
          onClick={() => setSection('transactions')}
        >
          <Inbox size={18} />
          <span>Transactions</span>
          <span className="review-section-count">{pending.length}</span>
        </button>
        <button
          type="button"
          className={`review-section-tab ${section === 'messages' ? 'is-active' : ''}`}
          aria-pressed={section === 'messages'}
          onClick={() => setSection('messages')}
        >
          <MessageSquareText size={18} />
          <span>Captured messages</span>
          <span className={`review-section-count ${needingDetails.length ? 'has-items' : ''}`}>
            {needingDetails.length}
          </span>
        </button>
      </nav>
      {section === 'transactions' ? (
        <>
          <div className="review-intro">
            <span>
              <Inbox size={21} />
            </span>
            <div>
              <strong>Your time, your pace.</strong>
              <p>
                Review includes pending items from every month. Choosing “Later” keeps them saved
                for your next visit.
              </p>
            </div>
          </div>
          {visible.length ? (
            <div className="review-card-grid">
              {visible.map((transaction) => (
                <ReviewCard
                  key={transaction.id}
                  transaction={transaction}
                  onLater={() => setDeferred((items) => [...items, transaction.id])}
                />
              ))}
            </div>
          ) : (
            <section className="card">
              <EmptyState
                icon={<CheckCheck size={30} />}
                title={pending.length ? 'Ready whenever you are' : 'No transactions to review'}
                description={
                  pending.length
                    ? `${pending.length} transactions are safely saved for later.`
                    : 'Your reviewed transactions are all up to date.'
                }
                action={
                  pending.length ? (
                    <button className="button button-primary" onClick={() => setDeferred([])}>
                      Show deferred transactions
                    </button>
                  ) : undefined
                }
              />
            </section>
          )}
          {deferred.length > 0 && visible.length > 0 && (
            <button className="text-button deferred-button" onClick={() => setDeferred([])}>
              Show deferred transactions
            </button>
          )}
        </>
      ) : (
        <section className="capture-review-section" aria-label="Captured messages">
          <div className="capture-section-header">
            <div className="capture-section-icon">
              <MessageSquareText size={21} />
            </div>
            <div>
              <span className="capture-kicker">YOUR CAPTURE INBOX</span>
              <h2>Messages to look into</h2>
              <p>
                These messages arrived safely, but need a closer look before they can become
                transactions.
              </p>
            </div>
            <div className="capture-section-total">
              <strong>{needingDetails.length}</strong>
              <span>{needingDetails.length === 1 ? 'message' : 'messages'}</span>
            </div>
          </div>
          {needingDetails.length ? (
            <div className="capture-message-list">
              {needingDetails.map((capture) => (
                <CaptureCard key={capture.id} capture={capture} />
              ))}
            </div>
          ) : (
            <div className="capture-empty">
              <span>
                <Sparkles size={22} />
              </span>
              <div>
                <strong>Nothing needs a closer look</strong>
                <p>Any messages Spendora can’t recognize will appear here.</p>
              </div>
            </div>
          )}
          <div className="capture-privacy">
            <ShieldCheck size={16} /> Messages are only visible to your signed-in account.
          </div>
        </section>
      )}
    </div>
  );
}
