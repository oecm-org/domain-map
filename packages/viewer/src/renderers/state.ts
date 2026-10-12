import { navigate, routeHash, useRoute, type Route } from '../app/router.ts';

/**
 * What a renderer keeps in the address, such as a zoom level or a chosen way through a flow,
 * by name without the renderer prefix. In the address the names read "<renderer>.<name>"
 * ("c4.level=landscape"), so they never clash with each other or with the global parameters,
 * none of which contains a dot.
 */
export type RendererState = Readonly<Record<string, string>>;

export interface NavigateOptions {
  /** Replace the current history entry instead of adding one. */
  replace?: boolean;
}

export const RENDERER_PARAM_SEPARATOR = '.';

/** Whether an address parameter belongs to a renderer. */
export function isRendererParam(name: string): boolean {
  return name.includes(RENDERER_PARAM_SEPARATOR);
}

/** Reads the declared parameters of one renderer from the address. */
export function readRendererState(
  params: URLSearchParams,
  rendererId: string,
  names: readonly string[] = [],
): RendererState {
  const state: Record<string, string> = {};
  for (const name of names) {
    const value = params.get(`${rendererId}${RENDERER_PARAM_SEPARATOR}${name}`);
    if (value) state[name] = value;
  }
  return state;
}

/**
 * Address changes that set one renderer's parameters to `state` and remove every other
 * parameter of that renderer. With `others`, the parameters of other renderers go as well.
 */
export function rendererChanges(
  params: URLSearchParams,
  rendererId: string,
  state: Readonly<Record<string, string | undefined>>,
  options: { others?: boolean } = {},
): Record<string, string | undefined> {
  const own = `${rendererId}${RENDERER_PARAM_SEPARATOR}`;
  const changes: Record<string, string | undefined> = {};
  for (const name of params.keys()) {
    if (!isRendererParam(name)) continue;
    if (name.startsWith(own) || options.others) changes[name] = undefined;
  }
  for (const [name, value] of Object.entries(state)) changes[`${own}${name}`] = value;
  return changes;
}

/** The address of the current view with a renderer's state replaced. */
export function rendererStateHash(
  route: Route,
  rendererId: string,
  state: Readonly<Record<string, string | undefined>>,
): string {
  return routeHash(route, rendererChanges(route.params, rendererId, state));
}

/** The state of one renderer in the address, and a way to change it. */
export function useRendererState(renderer: { id: string; params?: readonly string[] }): {
  state: RendererState;
  setState(next: RendererState, options?: NavigateOptions): void;
} {
  const route = useRoute();
  const state = readRendererState(route.params, renderer.id, renderer.params);
  return {
    state,
    setState: (next, options) => navigate(rendererStateHash(route, renderer.id, next), options),
  };
}
