import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClient } from './api';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('workspace startup', () => {
  it('starts transaction loading alongside the profile and keeps pagination intact', async () => {
    vi.stubGlobal('window', globalThis);
    let finishProfile!: (value: unknown) => void;
    const profile = new Promise((resolve) => {
      finishProfile = resolve;
    });
    const fetchMock = vi.fn(async (url: string) => {
      let data: unknown = { items: [] };
      if (url.endsWith('/v1/me')) data = await profile;
      if (url.includes('/v1/transactions?')) {
        data = url.includes('cursor=next')
          ? { items: [{ id: 'second', amount_minor: '200', transaction_date: '2026-12-11' }] }
          : {
              items: [{ id: 'first', amount_minor: '100', transaction_date: '2026-12-12' }],
              next_cursor: 'next',
            };
      }
      return { ok: true, status: 200, json: async () => data };
    });
    vi.stubGlobal('fetch', fetchMock);

    const loading = new ApiClient('token').load('2026-12');

    // The profile is still pending: both transaction pages should be requested already.
    await vi.waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(([url]) => url.includes('/v1/transactions?')),
      ).toHaveLength(2);
    });
    finishProfile({
      user: { display_name: 'Test', timezone: 'Asia/Kolkata' },
      capabilities: { automatic_capture: false },
    });

    const workspace = await loading;
    expect(workspace.transactions.map((item) => item.id)).toEqual(['first', 'second']);
  });
});
