import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { ApiClient } from '../../lib/api';
import { Brand } from './Sidebar';
import { WorkspacePreview } from './WorkspacePreview';

export function PasswordResetPage({
  mode,
  onBack,
}: {
  mode: 'request' | 'reset';
  onBack: () => void;
}) {
  const [token, setToken] = useState(() =>
    mode === 'reset' ? new URLSearchParams(window.location.hash.slice(1)).get('token') || '' : '',
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    document.title = mode === 'request' ? 'Forgot password · Spendora' : 'Reset password · Spendora';
    if (mode === 'reset' && window.location.hash.startsWith('#token=')) {
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, [mode]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (mode === 'reset' && password !== confirm) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const api = new ApiClient('');
      if (mode === 'request') await api.requestPasswordReset(email);
      else await api.resetPassword(token, password);
      setPassword('');
      setConfirm('');
      setToken('');
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const missingToken = mode === 'reset' && !token && !done;
  return (
    <main className="login-page">
      <div className="auth-layout">
        <section className="login-card" aria-labelledby="reset-title">
          <a href="/" className="auth-form-brand" aria-label="Spendora home"><Brand /></a>
          <header className="auth-heading">
            <h1 id="reset-title">
              {done ? (mode === 'request' ? 'Check your email' : 'Password updated') : mode === 'request' ? 'Forgot your password?' : 'Choose a new password'}
            </h1>
            <p>
              {done
                ? mode === 'request'
                  ? 'If an account exists for that email, you’ll receive a reset link within a few minutes. Check your spam folder too.'
                  : 'Your password has been changed. Sign in again with your new password.'
                : mode === 'request'
                  ? 'Enter your Spendora email and we’ll send you a link to reset your password.'
                  : missingToken
                    ? 'This link is missing its reset token. Request a new link to continue.'
                    : 'Use at least 12 characters for your new password.'}
            </p>
          </header>
          {!done && !missingToken && (
            <form className="form-stack auth-form" onSubmit={submit} aria-busy={busy}>
              {mode === 'request' ? (
                <label>
                  Email address
                  <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
                </label>
              ) : (
                <>
                  <label>
                    New password
                    <input type="password" autoComplete="new-password" minLength={12} maxLength={1024} value={password} onChange={(event) => setPassword(event.target.value)} required />
                  </label>
                  <label>
                    Confirm new password
                    <input type="password" autoComplete="new-password" minLength={12} maxLength={1024} value={confirm} onChange={(event) => setConfirm(event.target.value)} required />
                  </label>
                </>
              )}
              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="button button-primary auth-submit" disabled={busy}>
                {busy ? 'Please wait…' : mode === 'request' ? 'Send reset link' : 'Update password'}
                {!busy && <ArrowRight size={17} aria-hidden="true" />}
              </button>
            </form>
          )}
          {missingToken && <p className="auth-switch"><a className="text-button" href="/forgot-password">Request a new link</a></p>}
          <p className="auth-switch">
            <button
              type="button"
              className="text-button"
              onClick={() => {
                if (mode === 'reset' && done) window.location.replace('/login');
                else onBack();
              }}
            >
              <ArrowLeft size={16} aria-hidden="true" /> Back to sign in
            </button>
          </p>
        </section>
        <WorkspacePreview />
      </div>
    </main>
  );
}
