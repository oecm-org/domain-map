import type { DatasetModel } from '@domain-map/core';
import {
  domainIds,
  domainName,
  hiddenDomains,
  hidingHash,
  neighbourDomains,
  NO_DOMAIN_ID,
} from '../app/hidden.ts';
import { buildHash, type Route } from '../app/router.ts';
import type { MenuActions } from '../renderers/ViewMenu.tsx';

/**
 * What the right-click menu offers on a domain of the drawing, marked with data-domain-id: to
 * hide it, to show only it and the domains it talks with, or to focus on it.
 */
export function domainMenu(
  model: DatasetModel,
  route: Route,
  target: Element,
): MenuActions | undefined {
  const id = target.closest<HTMLElement>('[data-domain-id]')?.dataset['domainId'];
  if (id === undefined || (id !== NO_DOMAIN_ID && !model.domains.has(id))) return undefined;
  const name = domainName(model, id);
  const near = neighbourDomains(model, id);
  const others = domainIds(model).filter((other) => other !== id && !near.has(other));
  return {
    title: name,
    items: [
      {
        label: `Hide ${name}`,
        href: hidingHash(model, route, [...hiddenDomains(route.params), id]),
      },
      { label: `Show only ${name} and its neighbours`, href: hidingHash(model, route, others) },
      ...(model.domains.has(id)
        ? [{ label: `Focus on ${name}`, href: buildHash([], route.params, { domain: id }) }]
        : []),
    ],
  };
}
