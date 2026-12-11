import type { QueryClient, QueryKey } from '@tanstack/react-query';

/** Prevent an older read, or a response from a signed-out session, from replacing a save. */
export async function updateCachedData<T>(
  client: QueryClient,
  key: QueryKey,
  isCurrentSession: () => boolean,
  update: (current: T) => T,
): Promise<void> {
  await client.cancelQueries({ queryKey: key, exact: true });
  if (!isCurrentSession()) return;
  client.setQueryData<T>(key, (current) => (current === undefined ? undefined : update(current)));
}
