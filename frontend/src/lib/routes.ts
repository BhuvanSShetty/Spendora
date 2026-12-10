/** Interpret old hash links as well as the current clean page paths. */
export function routeFromLocation(location: Pick<Location, 'pathname' | 'hash'>): string {
  const legacy = location.hash.match(/^#\/([^?#]*)/);
  return (legacy ? legacy[1] : location.pathname).replace(/^\/+|\/+$/g, '');
}

export function routePath(route: string): string {
  return `/${route}`;
}
