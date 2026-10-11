import { useSyncExternalStore } from 'react';

/**
 * Hash routes are part of the public interface: they make every view linkable and work both
 * from the local server and from a file. Query parameters carry filters and view options.
 */
export type Route =
  | { name: 'overview'; params: URLSearchParams }
  | { name: 'component'; id: string; params: URLSearchParams }
  | { name: 'pair'; first: string; second: string; params: URLSearchParams }
  | { name: 'flows'; params: URLSearchParams }
  | { name: 'flow'; id: string; stepId?: string; params: URLSearchParams }
  | { name: 'contract'; documentId: string; params: URLSearchParams }
  | { name: 'data'; storeId?: string; entityId?: string; params: URLSearchParams }
  | { name: 'coverage'; params: URLSearchParams }
  | { name: 'glossary'; params: URLSearchParams }
  | { name: 'diagnostics'; params: URLSearchParams }
  | { name: 'not-found'; params: URLSearchParams };

/** Parameters that stay in place when moving between views. */
export const GLOBAL_PARAMS = [
  'dataset',
  'env',
  'domain',
  'kind',
  'tech',
  'protocol',
  'evidence',
  'graph',
  'contracts',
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
  if (first === 'contract' && second !== undefined && third === undefined) {
    return { name: 'contract', documentId: second, params };
  }
  if (first === 'data' && fourth === undefined) {
    if (second === undefined) return { name: 'data', params };
    if (third === undefined) return { name: 'data', storeId: second, params };
    return { name: 'data', storeId: second, entityId: third, params };
  }
  if (first === 'coverage' && second === undefined) return { name: 'coverage', params };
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

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parseHash(hash);
}

export function navigate(hash: string): void {
  if (window.location.hash !== hash) window.location.hash = hash;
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
