import { buildModel, validateText, type DatasetModel, type FilterContext } from '@domain-map/core';
import source from '../../examples/demo/wallet.dataset.yaml?raw';

const result = validateText(source);
if (!result.dataset) throw new Error('The demo dataset does not validate.');

/** The demo dataset as a model; every prototype shows the same data. */
export const model: DatasetModel = buildModel(result.dataset);

export const context: FilterContext = { model, filter: {}, now: new Date() };

/** Domains in dataset order, each with a stable color slot. */
export const domains = [...model.domains.values()].map((domain, index) => ({
  ...domain,
  slot: (index % 4) + 1,
}));

export function domainOf(componentId: string) {
  const domainId = model.components.get(componentId)?.domainId;
  return domains.find((domain) => domain.id === domainId);
}

/** The color slot of a component's domain; 0 for components without one. */
export function slotOf(componentId: string): number {
  return domainOf(componentId)?.slot ?? 0;
}

/** Where the DomainMap viewer runs, when the prototype is served next to it. */
export const VIEWER_URL: string | undefined = import.meta.env.VITE_VIEWER_URL || undefined;
