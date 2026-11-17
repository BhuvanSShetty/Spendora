import { useState } from 'react';
import type { FormEvent } from 'react';
import { KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { useWorkspace } from '../../store/WorkspaceProvider';
import { Modal } from '../ui/Shared';

export function ConnectModal({ onClose }: { onClose: () => void }) {
  const { connect } = useWorkspace();
  const [token, setToken] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError('');
    try { await connect(token); setToken(''); onClose(); }
    catch (error) { setError((error as Error).message); }
    finally { setSaving(false); }
  }
  return <Modal title="Connect your workspace" description="Switch from the sample workspace to your own expense records." onClose={() => { if (!saving) onClose(); }}><div className="connection-illustration"><ShieldCheck size={31} /><div><strong>Your records, your workspace</strong><span>Your access token stays in this tab’s memory.</span></div></div>{import.meta.env.VITE_AUTH_LOGIN_URL && <a className="button button-primary full-width" href={import.meta.env.VITE_AUTH_LOGIN_URL}>Sign in to your account</a>}<form className="form-stack" onSubmit={submit}><label>Account access token<div className="input-with-icon"><KeyRound size={17} /><input type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} placeholder="Paste your account access token" required /></div></label><p className="form-note">Use a full account token from your identity provider. A Shortcut capture key can submit messages but cannot open your dashboard. The Go API must be running.</p>{error && <p className="form-error" role="alert">{error}</p>}<div className="modal-actions"><button type="button" className="button button-secondary" disabled={saving} onClick={onClose}>Keep exploring</button><button className="button button-primary" disabled={saving}>{saving && <Loader2 size={16} className="spin" />}{saving ? 'Connecting…' : 'Connect securely'}</button></div></form></Modal>;
}
