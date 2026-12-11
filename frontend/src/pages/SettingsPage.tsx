import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { FormEvent } from 'react';
import { Bell, Check, Download, LogOut, Mail, Pencil } from 'lucide-react';
import { useWorkspace } from '../store/WorkspaceProvider';
import { exportTransactions } from '../lib/export';
import { transactionRowsPerPage } from '../lib/display';
import { Badge, CardHeading, Modal, PageHeading } from '../components/ui/Shared';
import { WorkspaceLists } from '../components/settings/WorkspaceLists';

export function SettingsPage() {
  const { data } = useWorkspace();
  return <div className="page-content"><PageHeading title="Your workspace, your way" description="A few preferences to make Spendora feel a little more like you." />
    <div className="settings-grid">
      <div className="settings-column"><WorkspaceLists section="categories" /><PersonalWorkspace /><section className="card settings-card"><CardHeading title="Your data" description="Export a copy of your records." /><div className="settings-action"><div><strong>Export your transactions</strong><p>All loaded months, with dates, categories, amounts, and remarks.</p></div><button className="button button-secondary" onClick={() => exportTransactions(data.transactions, data.categories, 'all-months')}><Download size={16} />Export CSV</button></div></section></div>
      <div className="settings-column"><WorkspaceLists section="accounts" /><TransactionDensity /><ReviewReminders /></div>
    </div>
  </div>;
}


type Reminder = {enabled: boolean; time: string; timezone: string; email: string; email_verified: boolean};
function displayReminderTime(time: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) return time;
  const hour = Number(match[1]);
  return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? 'AM' : 'PM'}`;
}

function ReviewReminders() {
  const { reminderApi, sessionId } = useWorkspace();
  const queryClient = useQueryClient();
  const reminderKey = ['reminders', sessionId] as const;
  const reminder = useQuery({ queryKey: reminderKey, queryFn: () => reminderApi!.getReminder(), enabled: !!reminderApi });
  const [draft, setPref] = useState<Reminder | null>(null);
  const pref = draft ?? reminder.data ?? null;
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const saved = reminder.data;
  const reminderActive = !!saved?.enabled && saved.email_verified;
  const hasChanges = !!pref && !!saved && (pref.enabled !== saved.enabled || pref.time !== saved.time || pref.timezone !== saved.timezone);
  function updatePref(changes: Partial<Reminder>) { if (pref) { setPref({...pref, ...changes}); setMessage(''); } }
  async function sendCode() { if (!reminderApi || busy) return; setBusy(true); setMessage(''); try {await reminderApi.sendReminderVerification(); setMessage('Verification code sent. Check your email.');} catch(e) {setMessage((e as Error).message)} finally {setBusy(false)} }
  async function sendTest() { if (!reminderApi || busy) return; setBusy(true); setMessage(''); try { await reminderApi.sendTestReminder(); setMessage('Test email accepted for delivery. Check your inbox and spam folder.'); } catch (e) { setMessage((e as Error).message); } finally { setBusy(false); } }
  async function verify(e: FormEvent) { e.preventDefault(); if (!reminderApi || busy) return; setBusy(true); setMessage(''); try {const saved = await reminderApi.confirmReminderVerification(code); await queryClient.cancelQueries({queryKey: reminderKey}); queryClient.setQueryData(reminderKey, saved); setPref(null); setCode(''); setMessage('Email verified. You can now enable reminders.')} catch(e) {setMessage((e as Error).message)} finally {setBusy(false)} }
  async function save(e: FormEvent) {e.preventDefault(); if (!reminderApi || !pref || busy) return; setBusy(true);setMessage('');try {const saved = await reminderApi.saveReminder({enabled:pref.enabled,time:pref.time,timezone:pref.timezone}); await queryClient.cancelQueries({queryKey: reminderKey}); queryClient.setQueryData(reminderKey, saved); setPref(null);setMessage('Reminder settings saved.')}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}
  return <section className="card settings-card reminder-card">
    <CardHeading title="Review reminders" description="Get an email when transactions still need review." />
    {!pref && <p className="reminder-loading" role="status">{message || reminder.error?.message || 'Loading reminder settings…'}</p>}
    {pref && <>
      {saved && <div className={`reminder-summary ${reminderActive ? 'is-enabled' : ''}`}>
        <span className="reminder-summary-icon" aria-hidden="true"><Bell size={17} /></span>
        <div className="reminder-summary-copy"><strong>{reminderActive ? 'Daily reminder is on' : saved.enabled ? 'Email verification needed' : 'Daily reminder is off'}</strong><span>{reminderActive ? `Scheduled for ${displayReminderTime(saved.time)} · ${saved.timezone}` : saved.enabled ? 'Verify your email to receive reminders.' : 'Turn it on and save to set a time.'}</span></div>
        <span className="reminder-summary-label">{reminderActive ? 'On' : saved.enabled ? 'Action needed' : 'Off'}</span>
      </div>}
      <div className="reminder-recipient">
        <span className="reminder-icon" aria-hidden="true"><Mail size={18} /></span>
        <div><span>Sending to</span><strong>{pref.email || 'Your account email'}</strong></div>
        {pref.email_verified && <span className="reminder-verified"><Check size={13} aria-hidden="true" /> Verified</span>}
      </div>
      {!pref.email_verified && <div className="reminder-verification form-stack">
        <p>Verify your email before enabling reminders.</p>
        <button type="button" className="button button-secondary" onClick={sendCode} disabled={busy || !pref.email}>Send verification code</button>
        <form onSubmit={verify} className="form-stack">
          <label>Verification code<input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={8} placeholder="8-digit code" /></label>
          <button className="button button-secondary" disabled={busy || code.length !== 8}>Verify email</button>
        </form>
      </div>}
      <form onSubmit={save} className="form-stack reminder-form" aria-busy={busy}>
        <label className="reminder-toggle">
          <span className="reminder-toggle-copy"><Bell size={17} aria-hidden="true" /><span><strong>Daily reminders</strong><small>Email me about items waiting for review</small></span></span>
          <input type="checkbox" role="switch" checked={pref.enabled} disabled={!pref.email_verified || busy} onChange={(e) => updatePref({enabled: e.target.checked})} />
        </label>
        <div className="reminder-fields">
          <label>Reminder time<input type="time" value={pref.time} required onChange={(e) => updatePref({time: e.target.value})} /></label>
          <label>Timezone<input value={pref.timezone} required onChange={(e) => updatePref({timezone: e.target.value})} /></label>
        </div>
        {hasChanges && <p className="reminder-unsaved" role="status">You have unsaved changes.</p>}
        <div className="reminder-actions"><button className="button button-primary" disabled={busy || !hasChanges}>{busy ? 'Please wait…' : hasChanges ? 'Save changes' : 'No changes to save'}</button><button type="button" className="button button-secondary" onClick={sendTest} disabled={busy || !pref.email_verified}><Mail size={15} aria-hidden="true" /> Send test email</button></div>
      </form>
      {message && <p role="status" className="reminder-status">{message}</p>}
    </>}
  </section>;
}


const densityOptions = [
  { id: 'comfortable', label: 'Comfortable', previewRows: 3 },
  { id: 'compact', label: 'Compact', previewRows: 5 },
] as const;

function TransactionDensity() {
  const { density, setDensity } = useWorkspace();

  return <section className="card settings-card">
    <CardHeading title="Transaction row spacing" description="Choose how many transactions fit on a page." />
    <div className="density-options" role="group" aria-label="Transaction row spacing">
      {densityOptions.map((option) => <button key={option.id} type="button" aria-pressed={density === option.id}
        className={density === option.id ? 'selected' : ''} onClick={() => setDensity(option.id)}>
        <span className={`density-preview ${option.id === 'compact' ? 'compact-preview' : ''}`} aria-hidden="true">
          {Array.from({ length: option.previewRows }, (_, index) => <i key={index} />)}
        </span>
        <strong>{option.label}{density === option.id && <Check size={15} aria-hidden="true" />}</strong>
        <span>{transactionRowsPerPage[option.id]} transactions per page</span>
      </button>)}
    </div>
    <div className="density-actions">
      <p className="form-note">Saved in this browser.</p>
      <a className="text-button" href="/transactions">View transactions</a>
    </div>
  </section>;
}

function PersonalWorkspace() {
  const { data, disconnect, connectedAt } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const displayName = data.profile.name || 'Your workspace';

  return <section className="card settings-card">
    <CardHeading title="Personal workspace" description="Your profile and account connection."
      action={<button type="button" className="button button-secondary small-button" onClick={() => setEditing(true)}>
        <Pencil size={15} aria-hidden="true" />Edit name
      </button>} />
    <div className="settings-profile">
      <span className="large-avatar" aria-hidden="true">{Array.from(displayName)[0].toUpperCase()}</span>
      <div><h3>{displayName}</h3><p>Connected personal account</p></div>
      <Badge tone="green">Connected</Badge>
    </div>
    <dl className="settings-details">
      <div><dt>Currency</dt><dd>Indian rupee · INR</dd></div>
      <div><dt>Timezone</dt><dd>{data.profile.timezone}</dd></div>
      <div><dt>Capture access</dt><dd>{data.profile.captureEnabled ? 'Enabled' : 'Not enabled'}</dd></div>
      <div><dt>Last refresh</dt><dd>{connectedAt ? new Date(connectedAt).toLocaleString('en-IN') : '—'}</dd></div>
    </dl>
    <button type="button" className="button button-secondary" onClick={disconnect}><LogOut size={16} />Sign out</button>
    {editing && <DisplayNameEditor initialName={data.profile.name} onClose={() => setEditing(false)} />}
  </section>;
}

function DisplayNameEditor({ initialName, onClose }: { initialName: string; onClose: () => void }) {
  const { setDisplayName } = useWorkspace();
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const trimmed = name.trim();
    if (!trimmed || Array.from(trimmed).length > 80) {
      setError('Enter a display name between 1 and 80 characters.');
      return;
    }

    setError('');
    setSaving(true);
    try {
      await setDisplayName(trimmed);
      onClose();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return <Modal title="Edit display name" onClose={() => { if (!saving) onClose(); }}>
    <form className="form-stack" onSubmit={submit} aria-busy={saving}>
      <label>Display name<input autoComplete="nickname" value={name} onChange={(event) => setName(event.target.value)} required /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="button button-secondary" onClick={onClose} disabled={saving}>Cancel</button>
        <button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save name'}</button>
      </div>
    </form>
  </Modal>;
}
