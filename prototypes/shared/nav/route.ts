import { useEffect, useState } from 'react';
import { page } from './site.ts';

export interface Route {
  /** The page key, such as "component/wallet-service". */
  key: string;
  /** The view chosen for the page, when the reader picked one. */
  view?: string;
}

/** Addresses like #/component/wallet-service?view=map, so Back, Forward and links work. */
export function parseHash(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?');
  const key = decodeURIComponent(path) || 'home';
  const view = new URLSearchParams(query).get('view') ?? undefined;
  const route: Route = { key: page(key) ? key : 'home' };
  if (view) route.view = view;
  return route;
}

export function href(key: string, view?: string): string {
  return `#/${key}${view ? `?view=${view}` : ''}`;
}

export function go(key: string, view?: string) {
  location.hash = href(key, view);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const update = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return route;
}
