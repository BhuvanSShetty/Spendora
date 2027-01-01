import { saveSetup } from '../../lib/setup';
import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react';
import { ApiClient } from '../../lib/api';
import { useWorkspace } from '../../store/WorkspaceProvider';
import { Brand } from './Sidebar';
import { WorkspacePreview } from './WorkspacePreview';

export function LoginPage({
  registering,
  onRouteChange,
}: {
  registering: boolean;
  onRouteChange: (route: '' | 'login' | 'register', replace?: boolean) => void;
}) {
  const { connect, busy } = useWorkspace();

  const statusQuery = useQuery({
    queryKey: ['sign-in-status'],
    queryFn: () => new ApiClient('').signInStatus(),
  });

  const status = statusQuery.data ?? null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  // Reset sensitive form state when switching between sign-in and registration.
  useEffect(() => {
    document.title = registering ? 'Create an account · Spendora' : 'Sign in · Spendora';
    setPassword('');
    setShowPassword(false);
    setError('');
  }, [registering]);

  // Keep credentials in the form closure rather than mutation variables or result data.
  const signIn = useMutation({
    gcTime: 0,
    retry: false,
    mutationFn: async () => {
      let token = password;
      if (status?.local) {
        const api = new ApiClient('');
        token = registering
          ? await api.register(email, password)
          : await api.signIn(email, password);
      }
      if (registering && status?.local) saveSetup(email, 'welcome');
      await connect(token);
    },
  });

  // Registration is unavailable when the server uses external authentication.
  useEffect(() => {
    if (registering && status?.local === false) onRouteChange('login', true);
  }, [registering, status, onRouteChange]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (signIn.isPending) return;
    setError('');
    try {
      await signIn.mutateAsync();
      setPassword('');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Sign-in failed.');
    } finally {
      signIn.reset();
    }
  }

  function switchForm() {
    onRouteChange(registering ? 'login' : 'register');
  }

  const saving = signIn.isPending || busy;
  const statusError = statusQuery.error?.message;
  const title = registering ? 'Create your account' : 'Sign in to Spendora';

  return (
    <main className="login-page">
      <div className="auth-layout">
        <section className="login-card" aria-labelledby="login-title">
          <a href="/" className="auth-form-brand" aria-label="Spendora home">
            <Brand />
          </a>
          <header className="auth-heading">
            <h1 id="login-title">{title}</h1>
            <p>
              {registering
                ? 'Set up your workspace to track expenses and plan budgets.'
                : 'Continue to your transactions, budgets, and spending overview.'}
            </p>
          </header>
          {!status && !statusError && <p role="status">Loading sign-in…</p>}
          {status && !status.local && import.meta.env.VITE_AUTH_LOGIN_URL && (
            <a className="button button-secondary" href={import.meta.env.VITE_AUTH_LOGIN_URL}>
              Get an access token
            </a>
          )}
          {status && (
            <form className="form-stack auth-form" onSubmit={submit} aria-busy={saving}>
              {status.local && (
                <label>
                  Email address
                  <input
                    type="email"
                    autoComplete="username"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </label>
              )}
              <div className="auth-password-field">
                <label htmlFor="auth-password">
                  {status.local ? 'Password' : 'Account access token'}
                </label>
                <div className="auth-password-input">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={
                      registering ? 'new-password' : status.local ? 'current-password' : 'off'
                    }
                    minLength={registering ? 12 : undefined}
                    aria-describedby={registering ? 'auth-password-hint' : undefined}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                  {status.local && (
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-controls="auth-password"
                    >
                      {showPassword ? (
                        <EyeOff size={17} aria-hidden="true" />
                      ) : (
                        <Eye size={17} aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
                {registering && (
                  <p id="auth-password-hint" className="form-note">
                    Use at least 12 characters.
                  </p>
                )}
              </div>
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <button className="button button-primary auth-submit" disabled={saving}>
                {saving && <Loader2 size={16} className="spin" aria-hidden="true" />}
                {saving
                  ? registering
                    ? 'Creating account…'
                    : 'Signing in…'
                  : registering
                    ? 'Create account'
                    : 'Sign in'}
                {!saving && <ArrowRight size={17} aria-hidden="true" />}
              </button>
              {status.local && !registering && (
                <a className="text-button auth-forgot-link" href="/forgot-password">
                  Forgot password?
                </a>
              )}
            </form>
          )}
          {!status && statusError && (
            <p className="form-error" role="alert">
              {statusError}{' '}
              <button
                type="button"
                className="text-button"
                onClick={() => void statusQuery.refetch()}
              >
                Try again
              </button>
            </p>
          )}
          {status?.local && (
            <p className="auth-switch">
              {registering ? 'Already have an account?' : 'New to Spendora?'}
              <button type="button" className="text-button" disabled={saving} onClick={switchForm}>
                {registering ? 'Sign in' : 'Register'}
              </button>
            </p>
          )}
        </section>
        <WorkspacePreview />
      </div>
    </main>
  );
}
