import { scenarios, type DatasetModel, type Flow } from '@domain-map/core';
import { compactLayout } from '../../diagram/map/compact.ts';
import type { MapLayout } from '../../diagram/map/layout.ts';

/**
 * The components of a flow in the order it first reaches them, on every way through it, the
 * usual way first: the sender or actor of a step before its receiver.
 */
export function flowComponents(model: DatasetModel, flow: Flow, environmentId?: string): string[] {
  const order = new Set<string>();
  for (const way of scenarios(model, flow, environmentId === undefined ? {} : { environmentId }))
    for (const { facts } of way.walk.entries)
      for (const id of [facts.from, facts.actor, facts.to])
        if (id !== undefined && model.components.has(id)) order.add(id);
  return [...order];
}

/**
 * A map of only what a flow involves, on every way through it, in the order the flow first
 * reaches its components.
 */
export function flowLayout(model: DatasetModel, flow: Flow, environmentId?: string): MapLayout {
  return compactLayout(model, flowComponents(model, flow, environmentId));
}
