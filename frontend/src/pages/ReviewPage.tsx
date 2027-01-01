import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck, Inbox, Mail, MessageSquareText, ShieldCheck, Sparkles } from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceProvider';
import { EmptyState, PageHeading } from '../components/ui/Shared';
import { CaptureCard } from '../components/review/CaptureCard';
import { ReviewCard } from '../components/review/ReviewCard';

const reviewGroups = [
  {
    key: 'income-refunds',
    label: 'Income / Refunds',
    emptyLabel: 'income or refunds',
    kinds: ['income', 'refund'],
  },
  {
    key: 'expense',
    label: 'Expenses',
    emptyLabel: 'expenses',
    kinds: ['expense'],
  },
  {
    key: 'transfer',
    label: 'Transfers',
    emptyLabel: 'transfers',
    kinds: ['transfer'],
  },
] as const;
type ReviewGroup = (typeof reviewGroups)[number]['key'];

export function ReviewPage() {
  const { data, gmailApi, sessionId, refresh, notify } = useWorkspace();
  const queryClient = useQueryClient();
  const [fetching, setFetching] = useState(false);
  const wasSyncing = useRef(false);
  const gmail = useQuery({
    queryKey: ['gmail-connection', sessionId],
    queryFn: () => gmailApi!.gmailStatus(),
    enabled: !!gmailApi,
    refetchInterval: (query) => query.state.data?.syncing ? 4000 : false,
  });
  useEffect(() => {
    if (wasSyncing.current && gmail.data && !gmail.data.syncing) {
      if (gmail.data.sync_error) notify('Gmail sync failed', gmail.data.sync_error, 'error');
      else {
        void refresh();
        notify('Gmail sync complete', 'Your review inbox is up to date.');
      }
    }
    wasSyncing.current = !!gmail.data?.syncing;
  }, [gmail.data, notify, refresh]);
  async function fetchGmail() {
    if (!gmailApi || fetching) return;
    setFetching(true);
    try {
      await gmailApi.syncGmail();
      wasSyncing.current = true;
      await queryClient.invalidateQueries({ queryKey: ['gmail-connection', sessionId] });
    } catch (error) {
      notify('Could not start Gmail sync', error instanceof Error ? error.message : 'Please try again.', 'error');
    } finally {
      setFetching(false);
    }
  }
  const [deferred, setDeferred] = useState<Partial<Record<ReviewGroup, string[]>>>({});
  const [section, setSection] = useState<'transactions' | 'messages'>('transactions');
  const [groupFilter, setGroupFilter] = useState<ReviewGroup>('income-refunds');
  const pending = data.transactions
    .filter((item) => item.reviewStatus === 'needs_review')
    .sort((a, b) => b.date.localeCompare(a.date));
  const activeGroup = reviewGroups.find((group) => group.key === groupFilter)!;
  const matchingPending = pending.filter((item) =>
    activeGroup.kinds.some((kind) => kind === item.kind),
  );
  const deferredForGroup = deferred[groupFilter] ?? [];
  const visible = matchingPending.filter((item) => !deferredForGroup.includes(item.id));
  const needingDetails = data.captures.filter((item) => item.status === 'needs_input');

  return (
    <div className="page-content">
      <PageHeading
        eyebrow="CAPTURE NOW. ADD CONTEXT LATER."
        title="Your review inbox"
        description="A little attention today, a clearer picture tomorrow."
        action={data.profile.gmailConnected ? (
          <button type="button" className="button button-secondary" disabled={fetching || !!gmail.data?.syncing} onClick={() => void fetchGmail()}>
            <Mail size={17} /> {fetching || gmail.data?.syncing ? 'Fetching emails…' : 'Fetch Gmail alerts'}
          </button>
        ) : undefined}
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
          <nav className="review-kind-nav" aria-label="Filter transactions by type">
            {reviewGroups.map((item) => {
              const count = pending.filter((transaction) =>
                item.kinds.some((kind) => kind === transaction.kind),
              ).length;
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`review-kind-tab ${groupFilter === item.key ? 'is-active' : ''}`}
                  aria-pressed={groupFilter === item.key}
                  onClick={() => setGroupFilter(item.key)}
                >
                  <span>{item.label}</span>
                  <span className={`review-kind-count ${count ? 'has-items' : ''}`}>{count}</span>
                </button>
              );
            })}
          </nav>
          {visible.length ? (
            <div className="review-card-grid">
              {visible.map((transaction) => (
                <ReviewCard
                  key={transaction.id}
                  transaction={transaction}
                  onLater={() =>
                    setDeferred((items) => ({
                      ...items,
                      [groupFilter]: [...(items[groupFilter] ?? []), transaction.id],
                    }))
                  }
                />
              ))}
            </div>
          ) : (
            <section className={pending.length === 0 ? "card review-complete" : "card"}>
              <EmptyState
                icon={<CheckCheck size={30} />}
                title={
                  matchingPending.length
                    ? 'Ready whenever you are'
                    : pending.length
                      ? `No ${activeGroup.emptyLabel} to review`
                      : 'No transactions to review'
                }
                description={
                  matchingPending.length
                    ? matchingPending.length === 1
                      ? '1 item is saved for later.'
                      : `${matchingPending.length} items are saved for later.`
                    : pending.length
                      ? 'Choose another transaction type above to keep reviewing.'
                      : 'Your reviewed transactions are all up to date.'
                }
                action={
                  matchingPending.length ? (
                    <button
                      className="button button-primary"
                      onClick={() => setDeferred((items) => ({ ...items, [groupFilter]: [] }))}
                    >
                      Show deferred items
                    </button>
                  ) : undefined
                }
              />
            </section>
          )}
          {deferredForGroup.length > 0 && visible.length > 0 && (
            <button
              className="text-button deferred-button"
              onClick={() => setDeferred((items) => ({ ...items, [groupFilter]: [] }))}
            >
              Show deferred items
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
