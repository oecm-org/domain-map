import type { DatasetModel } from '@domain-map/core';

/** How many domain colors there are (--domain-1 ... --domain-4); slot 0 means no domain. */
export const DOMAIN_SLOTS = 4;

/** The color slot of a domain, in dataset order, so that a domain keeps its color everywhere. */
export function domainSlot(model: DatasetModel, domainId: string | undefined): number {
  if (domainId === undefined) return 0;
  const index = [...model.domains.keys()].indexOf(domainId);
  return index < 0 ? 0 : (index % DOMAIN_SLOTS) + 1;
}
