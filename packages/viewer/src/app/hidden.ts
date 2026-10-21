import type { DatasetModel } from '@domain-map/core';
import { routeHash, type Route } from './router.ts';

/**
 * Domains can be hidden from every page, kept in the address as `hide=<id>,<id>`. The map's
 * region of the components without a domain has this ID, and can be hidden as well.
 */
export const NO_DOMAIN_ID = 'no-domain';

/** The domains the address hides, by their IDs on the map. */
export function hiddenDomains(params: URLSearchParams): string[] {
  return (params.get('hide') ?? '').split(',').filter((id) => id !== '');
}

/** Every domain the map draws, by ID, the components without a domain last when there are any. */
export function domainIds(model: DatasetModel): string[] {
  const ids = [...model.domains.keys()];
  const without = [...model.components.values()].some((item) => item.domainId === undefined);
  return without ? [...ids, NO_DOMAIN_ID] : ids;
}

export function domainName(model: DatasetModel, id: string): string {
  return id === NO_DOMAIN_ID ? 'No domain' : (model.domains.get(id)?.name ?? id);
}

/** The domains whose components talk with those of a domain, either way. */
export function neighbourDomains(model: DatasetModel, id: string): Set<string> {
  const of = (componentId: string) => model.components.get(componentId)?.domainId ?? NO_DOMAIN_ID;
  const result = new Set<string>();
  for (const interaction of model.interactions.values()) {
    const source = of(interaction.sourceId);
    const target = of(interaction.targetId);
    if (source === id && target !== id) result.add(target);
    if (target === id && source !== id) result.add(source);
  }
  return result;
}

/**
 * The address with these domains hidden, in the order of the dataset. A selection in one of
 * them is cleared, as it is no longer drawn.
 */
export function hidingHash(model: DatasetModel, route: Route, hidden: Iterable<string>): string {
  const wanted = new Set(hidden);
  const ids = domainIds(model).filter((id) => wanted.has(id));
  const [kind, first] = (route.params.get('select') ?? '').split(':');
  const selected =
    kind === 'domain'
      ? first
      : kind === 'component' && first !== undefined
        ? (model.components.get(first)?.domainId ?? NO_DOMAIN_ID)
        : undefined;
  return routeHash(route, {
    hide: ids.length > 0 ? ids.join(',') : undefined,
    ...(selected !== undefined && wanted.has(selected) ? { select: undefined } : {}),
  });
}
