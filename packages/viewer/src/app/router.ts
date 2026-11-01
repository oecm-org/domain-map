import { useSyncExternalStore } from 'react';

/**
 * Hash routes are part of the public interface: they make every view linkable and work both
 * from the local server and from a file. Query parameters carry filters and view options.
 */
export type Route =
  | { name: 'home'; params: URLSearchParams }
  | { name: 'overview'; params: URLSearchParams }
  | { name: 'component'; id: string; params: URLSearchParams }
  | { name: 'system'; id: string; params: URLSearchParams }
  | { name: 'pair'; first: string; second: string; params: URLSearchParams }
  | { name: 'flows'; params: URLSearchParams }
  | { name: 'flow'; id: string; stepId?: string; params: URLSearchParams }
  | { name: 'contracts'; params: URLSearchParams }
  | { name: 'contract'; documentId: string; params: URLSearchParams }
  | { name: 'data'; storeId?: string; entityId?: string; params: URLSearchParams }
  | { name: 'deployment'; params: URLSearchParams }
  | { name: 'coverage'; params: URLSearchParams }
  | { name: 'inventory'; params: URLSearchParams }
  | { name: 'glossary'; params: URLSearchParams }
  | { name: 'diagnostics'; params: URLSearchParams }
  | { name: 'not-found'; params: URLSearchParams };

/** Parameters that narrow down what every view shows. */
export const FILTER_PARAMS: readonly string[] = [
  'env',
  'domain',
  'kind',
  'tech',
  'protocol',
  'coverage',
];

/** Parameters that choose how views are drawn. They are not filters. */
export const RENDERER_PARAMS: readonly string[] = [
  'graph',
  'contracts',
  'flows',
  'data',
  'deployment',
];

/**
 * Parameters of the map's own scope, picked by hand: what it shows (`show`) and whether what
 * that talks with stands around it (`around`). They narrow only the map, and stay from page to
 * page so that the map is the same when the reader comes back to it.
 */
export const SCOPE_PARAMS: readonly string[] = ['show', 'around'];

/** Parameters that stay in place when moving between views. */
export const GLOBAL_PARAMS: readonly string[] = [
  'dataset',
  ...FILTER_PARAMS,
  ...SCOPE_PARAMS,
  ...RENDERER_PARAMS,
];

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '') || '/';
  const [path = '/', query = ''] = raw.split('?', 2);
  const params = new URLSearchParams(query);
  const segments = path.split('/').filter(Boolean).map(safeDecode);
  const [first, second, third, fourth, fifth] = segments;
  if (first === undefined) return { name: 'overview', params };
  if (first === 'component' && second !== undefined && third === undefined) {
    return { name: 'component', id: second, params };
  }
  if (first === 'system' && second !== undefined && third === undefined) {
    return { name: 'system', id: second, params };
  }
  if (first === 'pair' && second !== undefined && third !== undefined && fourth === undefined) {
    return { name: 'pair', first: second, second: third, params };
  }
  if (first === 'flows' && second === undefined) return { name: 'flows', params };
  if (first === 'flow' && second !== undefined) {
    if (third === undefined) return { name: 'flow', id: second, params };
    if (third === 'step' && fourth !== undefined && fifth === undefined) {
      return { name: 'flow', id: second, stepId: fourth, params };
    }
  }
  if (first === 'contracts' && second === undefined) return { name: 'contracts', params };
  if (first === 'contract' && second !== undefined && third === undefined) {
    return { name: 'contract', documentId: second, params };
  }
  if (first === 'data' && fourth === undefined) {
    if (second === undefined) return { name: 'data', params };
    if (third === undefined) return { name: 'data', storeId: second, params };
    return { name: 'data', storeId: second, entityId: third, params };
  }
  if (first === 'home' && second === undefined) return { name: 'home', params };
  if (first === 'deployment' && second === undefined) return { name: 'deployment', params };
  if (first === 'coverage' && second === undefined) return { name: 'coverage', params };
  if (first === 'inventory' && second === undefined) return { name: 'inventory', params };
  if (first === 'glossary' && second === undefined) return { name: 'glossary', params };
  if (first === 'diagnostics' && second === undefined) return { name: 'diagnostics', params };
  return { name: 'not-found', params };
}

/** Builds a hash link, keeping the global parameters of the current route. */
export function buildHash(
  segments: readonly string[],
  current: URLSearchParams,
  extra: Record<string, string | undefined> = {},
): string {
  const params = new URLSearchParams();
  for (const key of GLOBAL_PARAMS) {
    const value = current.get(key);
    if (value !== null) params.set(key, value);
  }
  for (const [key, value] of Object.entries(extra)) {
    if (value === undefined || value === '') params.delete(key);
    else params.set(key, value);
  }
  const path = `/${segments.map(encodeURIComponent).join('/')}`;
  const query = params.toString();
  return `#${path}${query ? `?${query}` : ''}`;
}

/** The path segments of a route, so that a link can point at the same view. */
export function routeSegments(route: Route): string[] {
  switch (route.name) {
    case 'overview':
    case 'not-found':
      return [];
    case 'component':
      return ['component', route.id];
    case 'system':
      return ['system', route.id];
    case 'pair':
      return ['pair', route.first, route.second];
    case 'flow':
      return route.stepId === undefined
        ? ['flow', route.id]
        : ['flow', route.id, 'step', route.stepId];
    case 'contract':
      return ['contract', route.documentId];
    case 'data':
      return ['data', route.storeId, route.entityId].filter((item) => item !== undefined);
    default:
      return [route.name];
  }
}

/**
 * The address of the same view with some parameters changed. Unlike buildHash, it keeps every
 * parameter of the view, not only the global ones.
 */
export function routeHash(route: Route, changes: Record<string, string | undefined>): string {
  const params = new URLSearchParams(route.params);
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined || value === '') params.delete(key);
    else params.set(key, value);
  }
  const path = `/${routeSegments(route).map(encodeURIComponent).join('/')}`;
  const query = params.toString();
  return `#${path}${query ? `?${query}` : ''}`;
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parseHash(hash);
}

/**
 * Opens an address. With `replace`, the current history entry is replaced, so that changes
 * such as an animation stepping through a flow do not fill the back button.
 */
export function navigate(hash: string, options: { replace?: boolean } = {}): void {
  if (window.location.hash === hash) return;
  if (options.replace) window.location.replace(hash);
  else window.location.hash = hash;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}
