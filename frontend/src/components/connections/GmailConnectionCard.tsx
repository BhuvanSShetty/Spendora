import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { useWorkspace } from '../../store/WorkspaceProvider';
import { Badge } from '../ui/Shared';

export function GmailConnectionCard() {
  const { gmailApi, sessionId, notify, refresh } = useWorkspace();
  const queryClient = useQueryClient();
  const key = ['gmail-connection', sessionId];
  const status = useQuery({
    queryKey: key,
    queryFn: () => gmailApi!.gmailStatus(),
    enabled: !!gmailApi,
    refetchInterval: (query) => query.state.data?.syncing ? 4000 : false,
  });
  const [busy, setBusy] = useState(false);
  const [importHistory, setImportHistory] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [error, setError] = useState('');
  const lastSync = useRef<string | null>(null);
  const callbackHandled = useRef(false);

  useEffect(() => {
    if (callbackHandled.current) return;
    callbackHandled.current = true;
    const url = new URL(window.location.href);
    const result = url.searchParams.get('gmail');
    if (!result) return;
    url.searchParams.delete('gmail');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    if (result === 'error') setError('Gmail authorization did not finish. Please connect again.');
    if (result === 'connected') { notify('Gmail connected', 'Bank alerts are being checked.'); void refresh(); }
  }, [notify]);

  useEffect(() => {
    const next = status.data?.last_sync_at;
    if (next && next !== lastSync.current) {
      lastSync.current = next;
      void refresh();
    }
  }, [status.data?.last_sync_at, refresh]);

  async function act(action: 'connect' | 'sync' | 'disconnect') {
    if (!gmailApi || busy) return;
    setBusy(true);
    setError('');
    try {
      if (action === 'connect') {
        const { url } = await gmailApi.connectGmail(importHistory);
        window.location.assign(url);
        return;
      }
      if (action === 'sync') {
        await gmailApi.syncGmail();
        notify('Gmail sync started');
      } else {
        const result = await gmailApi.disconnectGmail();
        setConfirmDisconnect(false);
        lastSync.current = null;
        void refresh();
        notify('Gmail disconnected', result.google_revoked
          ? 'Google access was revoked.'
          : 'Local access was removed. You can also remove Spendora in your Google Account permissions.');
      }
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update Gmail connection.');
    } finally {
      setBusy(false);
    }
  }

  const data = status.data;
  const apiBase = import.meta.env.VITE_API_BASE_URL || '/api';
  const sameOriginProxy = apiBase.startsWith('/') && !apiBase.startsWith('//');
  return (
    <section className="card integration-card gmail-integration">
      <div className="integration-top">
        <span className="integration-icon gmail-icon"><Mail size={24} /></span>
        <Badge tone={data?.connected ? 'green' : 'neutral'}>{data?.connected ? 'Connected' : 'Gmail'}</Badge>
      </div>
      <h2>Gmail bank alerts</h2>
      <p>Connect Gmail to bring matching bank transaction emails into your Review inbox.</p>
      <div className="gmail-privacy">
        <ShieldCheck size={18} />
        <div><strong>Read-only access</strong><p>Spendora checks supported bank alerts. Messages containing OTPs are skipped.</p></div>
      </div>
      {status.isError && <p className="form-error" role="alert">{status.error.message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {data?.sync_error && <p className="form-error" role="alert">{data.sync_error}</p>}
      {data?.connected ? (
        <>
          <div className="gmail-account"><strong>{data.email}</strong>
          <p>
            {data.syncing ? 'Syncing bank emails…' : data.last_sync_at
              ? 'Last synced ' + new Date(data.last_sync_at).toLocaleString()
              : 'Waiting for the first sync.'}
          </p></div>
          <div className="gmail-actions">
            <button className="button button-primary" disabled={busy || data.syncing} onClick={() => void act('sync')}>
              <RefreshCw size={16} /> {data.syncing ? 'Syncing…' : 'Sync now'}
            </button>
            <button className="button button-secondary" disabled={busy} onClick={() => setConfirmDisconnect(true)}>
              Disconnect
            </button>
          </div>
          {confirmDisconnect && (
            <div className="gmail-confirm">
              <p>Disconnect Gmail? Existing transactions will stay in Spendora.</p>
              <div className="gmail-actions">
                <button className="button button-secondary" onClick={() => setConfirmDisconnect(false)}>Cancel</button>
                <button className="button button-primary" disabled={busy} onClick={() => void act('disconnect')}>Confirm disconnect</button>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <label className={`gmail-history-option${importHistory ? ' selected' : ''}`}>
            <input
              type="checkbox"
              checked={importHistory}
              onChange={(event) => setImportHistory(event.target.checked)}
              disabled={busy}
            />
            <span>
              <strong>Import the last 30 days</strong>
              <small>Include earlier bank alerts. Otherwise, capture starts from today.</small>
            </span>
          </label>
          {data && (!data.configured || !sameOriginProxy) && (
            <p className="form-note">Gmail requires OAuth configuration and a same-origin API proxy. See the setup guide.</p>
          )}
          <button
            className="button button-primary"
            disabled={busy || !data?.configured || !sameOriginProxy}
            onClick={() => void act('connect')}
          >
            <Mail size={16} /> Connect Gmail
          </button>
        </>
      )}
    </section>
  );
}
