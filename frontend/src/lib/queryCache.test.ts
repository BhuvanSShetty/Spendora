import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { updateCachedData } from './queryCache';

describe('workspace query cache', () => {
  it('keeps a saved result when an earlier request completes late', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const key = ['workspace', 'session-a'];
    client.setQueryData(key, { name: 'old' });
    let resolve!: (value: { name: string }) => void;
    const pending = client
      .fetchQuery({
        queryKey: key,
        queryFn: () =>
          new Promise<{ name: string }>((done) => {
            resolve = done;
          }),
        staleTime: 0,
      })
      .catch(() => undefined);
    await updateCachedData<{ name: string }>(
      client,
      key,
      () => true,
      (current) => ({ ...current, name: 'saved' }),
    );
    resolve({ name: 'stale' });
    await pending;
    expect(client.getQueryData(key)).toEqual({ name: 'saved' });
    client.clear();
  });

  it('does not apply a save after the account has changed', async () => {
    const client = new QueryClient();
    const key = ['workspace', 'session-a'];
    client.setQueryData(key, { name: 'first account' });
    await updateCachedData<{ name: string }>(
      client,
      key,
      () => false,
      () => ({ name: 'late response' }),
    );
    expect(client.getQueryData(key)).toEqual({ name: 'first account' });
    expect(client.getQueryData(['workspace', 'session-b'])).toBeUndefined();
    client.clear();
  });
});
