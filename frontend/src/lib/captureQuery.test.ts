import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClient } from './api';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('capture message query', () => {
  it('removes a message after its viewer is closed', async () => {
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          sender: 'BANK',
          message: 'private message',
          message_received_at: '2026-12-10T00:00:00Z',
        }),
      }),
    );
    const client = new QueryClient();
    const api = new ApiClient('token');
    const key = ['capture-message', 'session-a', 'capture-a'];
    const observer = new QueryObserver(client, {
      queryKey: key,
      queryFn: ({ signal }) => api.getCaptureMessage('capture-a', signal),
      gcTime: 0,
      retry: false,
    });
    const unsubscribe = observer.subscribe(() => {});
    await vi.waitFor(() =>
      expect(client.getQueryData(key)).toMatchObject({ message: 'private message' }),
    );
    unsubscribe();
    await vi.waitFor(() => expect(client.getQueryState(key)).toBeUndefined());
    client.clear();
  });

  it('aborts a pending message request when its viewer is closed', async () => {
    vi.stubGlobal('window', globalThis);
    let requestSignal: AbortSignal | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            requestSignal = init.signal ?? undefined;
            requestSignal?.addEventListener('abort', () => reject(new Error('aborted')), {
              once: true,
            });
          }),
      ),
    );
    const client = new QueryClient();
    const api = new ApiClient('token');
    const observer = new QueryObserver(client, {
      queryKey: ['capture-message', 'session-a', 'capture-a'],
      queryFn: ({ signal }) => api.getCaptureMessage('capture-a', signal),
      gcTime: 0,
      retry: false,
    });
    const unsubscribe = observer.subscribe(() => {});
    await vi.waitFor(() => expect(requestSignal).toBeDefined());
    unsubscribe();
    await vi.waitFor(() => expect(requestSignal?.aborted).toBe(true));
    client.clear();
  });
});
