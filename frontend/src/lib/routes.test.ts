import { describe, expect, it, vi } from 'vitest';
import { normalizeLegacyHash, routeFromLocation, routePath } from './routes';

describe('page routes', () => {
  it('reads clean paths and normalizes a trailing slash', () => {
    expect(routeFromLocation({ pathname: '/review', hash: '' })).toBe('review');
    expect(routeFromLocation({ pathname: '/settings/', hash: '' })).toBe('settings');
    expect(routeFromLocation({ pathname: '/', hash: '' })).toBe('');
  });

  it('keeps existing hash links working', () => {
    expect(routeFromLocation({ pathname: '/', hash: '#/review' })).toBe('review');
    expect(routeFromLocation({ pathname: '/', hash: '#/connections' })).toBe('connections');
    expect(routeFromLocation({ pathname: '/review', hash: '#other' })).toBe('review');
  });

  it('builds clean paths', () => {
    expect(routePath('transactions')).toBe('/transactions');
  });

  it('removes a repeated hash for the current page and preserves the query', () => {
    const history = { state: { saved: true }, replaceState: vi.fn() };
    normalizeLegacyHash(
      { pathname: '/review', hash: '#/review', search: '?from=notification' },
      history,
      (route) => route === 'review',
    );
    expect(history.replaceState).toHaveBeenCalledWith(
      { saved: true },
      '',
      '/review?from=notification',
    );
  });

  it('leaves ordinary anchors and unknown legacy routes alone', () => {
    const history = { state: null, replaceState: vi.fn() };
    normalizeLegacyHash({ pathname: '/review', hash: '#notes', search: '' }, history, () => true);
    normalizeLegacyHash(
      { pathname: '/review', hash: '#/unknown', search: '' },
      history,
      () => false,
    );
    expect(history.replaceState).not.toHaveBeenCalled();
  });
});
