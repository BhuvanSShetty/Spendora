/** Interpret old hash links as well as the current clean page paths. */
export function routeFromLocation(location: Pick<Location, 'pathname' | 'hash'>): string {
  const legacy = location.hash.match(/^#\/([^?#]*)/);
  return (legacy ? legacy[1] : location.pathname).replace(/^\/+|\/+$/g, '');
}

export function routePath(route: string): string {
  return `/${route}`;
}

/** Remove a legacy hash even if it points to the page already being displayed. */
export function normalizeLegacyHash(
  location: Pick<Location, 'pathname' | 'hash' | 'search'>,
  history: Pick<History, 'state' | 'replaceState'>,
  isKnownRoute: (route: string) => boolean,
): void {
  if (!location.hash.startsWith('#/')) return;
  const route = routeFromLocation(location);
  if (isKnownRoute(route))
    history.replaceState(history.state, '', `${routePath(route)}${location.search}`);
}
