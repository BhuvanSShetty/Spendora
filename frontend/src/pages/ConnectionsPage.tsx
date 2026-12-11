import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  Bell,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Plus,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type { Credential } from '../types';
import { useWorkspace } from '../store/WorkspaceProvider';
import { Badge, CardHeading, EmptyState, Modal, PageHeading } from '../components/ui/Shared';

export function ConnectionsPage() {
  const { data, createCredential, revokeCredential, notify } = useWorkspace();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('My iPhone');
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState<Credential | null>(null);
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      notify('Copied to clipboard');
    } catch {
      notify('Clipboard unavailable', 'Select the text and copy it manually.', 'info');
    }
  }
  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      setSecret(await createCredential(name.trim()));
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function revoke() {
    if (!revoking) return;
    setBusy(true);
    try {
      await revokeCredential(revoking.id);
      setRevoking(null);
    } catch (error) {
      notify('Could not revoke key', (error as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-content connections-page">
      <PageHeading
        title="Less typing. More clarity."
        description="Bring transaction messages into your workspace, then add the context when you have time."
      />
      <div className="connection-grid">
        <section className="card integration-card android-integration">
          <div className="integration-top">
            <span className="integration-icon android">
              <Smartphone size={28} />
            </span>
            <Badge tone="green">Android app</Badge>
          </div>
          <h2>Your Android, connected</h2>
          <p>
            Spendora Capture can send new matching SMS alerts to your review inbox. Sign in with the
            same account you use here; the app connects your device automatically.
          </p>
          <ol className="setup-steps">
            <li>
              <span>1</span>
              <div>
                <strong>Install Spendora Capture</strong>
                <p>Install the Android APK on a phone running Android 8.0 or later.</p>
              </div>
            </li>
            <li>
              <span>2</span>
              <div>
                <strong>Sign in to your account</strong>
                <p>
                  Use your Spendora email and password, or register in the app. You don’t need to
                  create a capture key yourself.
                </p>
              </div>
            </li>
            <li>
              <span>3</span>
              <div>
                <strong>Enable SMS access</strong>
                <p>
                  Read the permission notice, tap “Enable SMS access and capture”, and allow SMS
                  access. You can also allow notifications for review prompts.
                </p>
              </div>
            </li>
          </ol>
          <div className="android-capture-note">
            <ShieldCheck size={18} />
            <p>
              After you opt in, the app checks new incoming messages for amounts such as Rs, INR or
              ₹. Matching messages—including personal ones—are sent in full with the sender to your
              account. Existing SMS history is not read.
            </p>
          </div>
          <div className="android-capture-features">
            <span>
              <CheckCircle2 size={15} /> Automatic device connection
            </span>
            <span>
              <Bell size={15} /> Optional review notifications
            </span>
          </div>
          <p className="form-note">
            The Android APK is distributed separately; a download link is not available here yet.
          </p>
        </section>
        <section className="card integration-card">
          <div className="integration-top">
            <span className="integration-icon apple">
              <Smartphone size={28} />
            </span>
            <Badge tone="purple">Apple Shortcuts</Badge>
          </div>
          <h2>Your iPhone, connected</h2>
          <p>
            Use a message automation to send matching transaction alerts to this workspace. Your
            capture key can submit messages, but cannot read your expense history.
          </p>
          {data.profile.email && (
            <p>
              Signed in as <strong>{data.profile.email}</strong>. New keys send messages to this
              account.
            </p>
          )}
          {!data.profile.captureEnabled && (
            <p className="form-note">Capture access is not enabled for this account.</p>
          )}
          <ol className="setup-steps">
            <li>
              <span>1</span>
              <div>
                <strong>Create a capture key</strong>
                <p>Name it for your phone and keep it private.</p>
              </div>
            </li>
            <li>
              <span>2</span>
              <div>
                <strong>Add the Spendora Shortcut</strong>
                <p>
                  Open the link below on your iPhone, add the Shortcut, and enter your own capture
                  key in its setup.
                </p>
              </div>
            </li>
            <li>
              <span>3</span>
              <div>
                <strong>Check the automation</strong>
                <p>
                  In Shortcuts, review the Messages notification trigger and turn on the automation.
                  Test with a transaction alert and check your Review inbox.
                </p>
              </div>
            </li>
          </ol>
          <details className="shortcut-example">
            <summary>Request fields for your Shortcut</summary>
            <p>
              Use “Get Contents of URL” with POST and JSON. Replace these placeholders with the
              received message and generated values.
            </p>
            <pre>{`Authorization: Bearer YOUR_CAPTURE_KEY\nContent-Type: application/json\nIdempotency-Key: SAME_UUID_AS_CLIENT_EVENT_ID\n\n${JSON.stringify({ client_event_id: 'GENERATE_A_UUID_ONCE_PER_MESSAGE', sender: 'BANK_SENDER', message: 'RECEIVED_SMS_TEXT', message_received_at: 'RECEIVED_MESSAGE_TIME_IN_ISO_8601' }, null, 2)}`}</pre>
            <p>
              Generate the UUID once for each message. A retry must keep that same UUID, timestamp,
              and message. Your capture key belongs in the header, never the URL.
            </p>
          </details>
          <a
            className="button button-secondary shortcut-install-link"
            href="https://www.icloud.com/shortcuts/369b459169e042b091f77a76cf1cb4d2"
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink size={16} />
            Get the iPhone Shortcut
          </a>
          <p className="form-note">
            Open on your iPhone. Use a key created by your own account and keep it private.
          </p>
          <button
            className="button button-primary"
            disabled={!data.profile.captureEnabled}
            onClick={() => {
              setCreating(true);
              setSecret(null);
              setError('');
            }}
          >
            <KeyRound size={16} />
            Create capture key
          </button>
        </section>
      </div>
      <section className="card connections-keys">
        <CardHeading
          title="Capture keys"
          description="A separate key for each device keeps your connections manageable."
          action={
            <button
              className="button button-secondary small-button"
              disabled={!data.profile.captureEnabled}
              onClick={() => {
                setCreating(true);
                setSecret(null);
                setError('');
              }}
            >
              <Plus size={16} />
              Create key
            </button>
          }
        />
        {data.credentials.length ? (
          <>
            <div className="capture-key-mobile">
              {data.credentials.map((item) => (
                <article className="capture-key-row" key={item.id}>
                  <div className="capture-key-row-heading">
                    <span className="key-icon">
                      <KeyRound size={17} />
                    </span>
                    <strong>{item.name}</strong>
                    <Badge
                      tone={
                        item.revokedAt
                          ? 'neutral'
                          : new Date(item.expiresAt).getTime() < Date.now()
                            ? 'amber'
                            : 'green'
                      }
                    >
                      {item.revokedAt
                        ? 'Revoked'
                        : new Date(item.expiresAt).getTime() < Date.now()
                          ? 'Expired'
                          : 'Active'}
                    </Badge>
                  </div>
                  <div className="capture-key-row-detail">
                    <div>
                      <code>{item.prefix}••••</code>
                      <span>
                        Last used:{' '}
                        {item.lastUsedAt
                          ? new Date(item.lastUsedAt).toLocaleDateString('en-IN')
                          : 'Not used yet'}
                      </span>
                    </div>
                    {!item.revokedAt && (
                      <button
                        className="icon-button"
                        aria-label={`Revoke ${item.name}`}
                        onClick={() => setRevoking(item)}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Connection</th>
                    <th>Key prefix</th>
                    <th>Last used</th>
                    <th>Status</th>
                    <th>
                      <span className="sr-only">Revoke</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.credentials.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className="inline-category">
                          <span className="key-icon">
                            <KeyRound size={17} />
                          </span>
                          <strong>{item.name}</strong>
                        </div>
                      </td>
                      <td>
                        <code className="key-prefix">{item.prefix}••••</code>
                      </td>
                      <td className="muted">
                        {item.lastUsedAt
                          ? new Date(item.lastUsedAt).toLocaleDateString('en-IN')
                          : 'Not used yet'}
                      </td>
                      <td>
                        <Badge
                          tone={
                            item.revokedAt
                              ? 'neutral'
                              : new Date(item.expiresAt).getTime() < Date.now()
                                ? 'amber'
                                : 'green'
                          }
                        >
                          {item.revokedAt
                            ? 'Revoked'
                            : new Date(item.expiresAt).getTime() < Date.now()
                              ? 'Expired'
                              : 'Active'}
                        </Badge>
                      </td>
                      <td>
                        {!item.revokedAt && (
                          <button
                            className="icon-button"
                            aria-label={`Revoke ${item.name}`}
                            onClick={() => setRevoking(item)}
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <EmptyState
            icon={<KeyRound size={27} />}
            title="No capture keys yet"
            description="Create a separate key when you’re ready to connect a phone."
          />
        )}
      </section>
      {creating && (
        <Modal
          title={secret ? 'Save your connection key' : 'Create a capture key'}
          description={
            secret
              ? 'The complete key is shown only here. It is not saved in browser storage.'
              : data.profile.email
                ? `This key will send messages to ${data.profile.email}.`
                : 'This key will send messages to your signed-in workspace.'
          }
          onClose={() => {
            if (!busy) {
              setCreating(false);
              setSecret(null);
            }
          }}
        >
          {secret ? (
            <div className="form-stack">
              <div className="secret-box">
                <code>{secret}</code>
                <button className="button button-secondary" onClick={() => copy(secret)}>
                  <Copy size={15} />
                  Copy key
                </button>
              </div>
              <p className="form-note">
                Put the key in the Authorization header as <code>Bearer YOUR_KEY</code>. Never add
                it to the URL or share a configured Shortcut containing it.
              </p>
              <div className="modal-actions">
                <button
                  className="button button-primary"
                  onClick={() => {
                    setCreating(false);
                    setSecret(null);
                  }}
                >
                  I’ve saved it
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={create} className="form-stack">
              <label>
                Connection name
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  maxLength={80}
                  placeholder="My iPhone"
                />
              </label>
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <div className="modal-actions">
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={() => setCreating(false)}
                  disabled={busy}
                >
                  Cancel
                </button>
                <button className="button button-primary" disabled={busy}>
                  {busy ? 'Creating…' : 'Create key'}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}
      {revoking && (
        <Modal
          title={`Revoke ${revoking.name}?`}
          description="This connection will no longer be able to submit transaction messages."
          onClose={() => {
            if (!busy) setRevoking(null);
          }}
        >
          <div className="modal-actions">
            <button
              className="button button-secondary"
              disabled={busy}
              onClick={() => setRevoking(null)}
            >
              Keep key
            </button>
            <button className="button button-danger" disabled={busy} onClick={revoke}>
              {busy ? 'Revoking…' : 'Revoke key'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
