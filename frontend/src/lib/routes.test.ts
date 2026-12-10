import { describe, expect, it } from 'vitest';
import { routeFromLocation, routePath } from './routes';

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
});
