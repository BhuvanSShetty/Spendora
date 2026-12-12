import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({
  signedIn: false,
  restoringSession: true,
  sessionError: '',
  retrySession: () => {},
}));

vi.mock('./store/WorkspaceProvider', () => ({ useWorkspace: () => session }));
vi.mock('./pages/LandingPage', () => ({ LandingPage: () => <div>Public landing page</div> }));
vi.mock('./components/layout/LoginPage', () => ({ LoginPage: () => <div>Sign in page</div> }));

import App from './App';

function renderAt(pathname: string) {
  vi.stubGlobal('window', { location: { pathname, hash: '', search: '' } });
  return renderToStaticMarkup(<App />);
}

afterEach(() => {
  session.signedIn = false;
  session.restoringSession = true;
  session.sessionError = '';
  vi.unstubAllGlobals();
});

describe('startup screens', () => {
  it('shows the public landing page while restoring a session', () => {
    expect(renderAt('/')).toContain('Public landing page');
  });

  it('keeps private pages hidden during session restoration', () => {
    const html = renderAt('/transactions');
    expect(html).toContain('Checking your session and loading your workspace');
    expect(html).not.toContain('Sign in page');
    expect(html).not.toContain('Your transactions');
  });

  it('shows sign-in when no session can be restored', () => {
    session.restoringSession = false;
    expect(renderAt('/transactions')).toContain('Sign in page');
  });

  it('shows a retry option when a protected page cannot restore the session', () => {
    session.restoringSession = false;
    session.sessionError = 'Could not restore session.';
    const html = renderAt('/transactions');
    expect(html).toContain('Could not restore session.');
    expect(html).toContain('Try again');
  });

  it('does not block the public landing page when the session request fails', () => {
    session.restoringSession = false;
    session.sessionError = 'Could not restore session.';
    expect(renderAt('/')).toContain('Public landing page');
  });
});
