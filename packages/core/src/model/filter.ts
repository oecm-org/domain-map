import type { Component, Interaction } from '@domain-map/schema';
import type { Coverage } from './coverage.ts';
import { existsIn } from './environments.ts';
import type { DatasetModel } from './model.ts';

/** Criteria for narrowing what a view shows. Empty or missing criteria match everything. */
export interface ModelFilter {
  /**
   * Keep what exists in this environment: components, interactions, flows and their steps, each
   * existing in every environment unless it says otherwise.
   */
  environmentId?: string;
  /** Keep components of these business domains. */
  domainIds?: readonly string[];
  /** Keep components of these kinds. */
  kinds?: readonly string[];
  /** Keep components whose technology mentions one of these values (case-insensitive). */
  technologies?: readonly string[];
  /** Keep interactions with these protocols. */
  protocols?: readonly string[];
  /** Keep components with one of these coverage levels. */
  coverage?: readonly Coverage[];
  /** Leave out retired and peripheral components, as the map of the system does unless asked. */
  withoutBackground?: boolean;
  /** Keep only these components, such as those of a scope picked by hand for the map. */
  componentIds?: ReadonlySet<string>;
}

export interface FilterContext {
  model: DatasetModel;
  filter: ModelFilter;
  /** The current time, for saying how long ago a source was read. */
  now: Date;
}

export function interactionInEnvironment(
  interaction: Interaction,
  environmentId?: string,
): boolean {
  return existsIn(interaction, environmentId);
}

/**
 * Whether a component stays off the map of the system unless asked: it no longer runs, or it
 * supports the system without being part of its architecture.
 */
export function isBackground(component: Component): boolean {
  return component.lifecycle === 'retired' || component.peripheral === true;
}

/** Whether a component fits the domain, kind, technology and coverage criteria. */
export function componentMatches(component: Component, context: FilterContext): boolean {
  const { filter } = context;
  if (filter.componentIds && !filter.componentIds.has(component.id)) return false;
  if (filter.domainIds?.length && !filter.domainIds.includes(component.domainId ?? ''))
    return false;
  if (filter.kinds?.length && !filter.kinds.includes(component.kind)) return false;
  if (filter.technologies?.length) {
    const values = Object.values(component.technology ?? {}).map((value) => value.toLowerCase());
    const wanted = filter.technologies.map((value) => value.toLowerCase());
    if (!wanted.some((value) => values.includes(value))) return false;
  }
  if (filter.coverage?.length && !filter.coverage.some((level) => level === component.coverage))
    return false;
  if (filter.withoutBackground && isBackground(component)) return false;
  if (!existsIn(component, filter.environmentId)) return false;
  return true;
}

/** Whether the component with this ID fits the component criteria. */
export function componentFits(componentId: string, context: FilterContext): boolean {
  const component = context.model.components.get(componentId);
  return component !== undefined && componentMatches(component, context);
}

/**
 * An interaction is shown when it fits the environment and protocol criteria and both of its
 * components fit the component criteria.
 */
export function interactionMatches(interaction: Interaction, context: FilterContext): boolean {
  const { filter } = context;
  if (!interactionInEnvironment(interaction, filter.environmentId)) return false;
  if (filter.protocols?.length && !filter.protocols.includes(interaction.protocol)) return false;
  return (
    componentFits(interaction.sourceId, context) && componentFits(interaction.targetId, context)
  );
}

/** Whether the filter has criteria about interactions: an environment or protocols. */
export function filtersInteractions(filter: ModelFilter): boolean {
  return filter.environmentId !== undefined || Boolean(filter.protocols?.length);
}

/**
 * Whether an interaction counts on a page about something it uses, such as a table or a
 * contract: it fits the environment and protocol criteria, and at least one of the given
 * components (its ends, or the store it reads) fits the component criteria. A domain filter thus
 * keeps what the domain's components use and who uses what they hold.
 */
export function interactionTouches(
  interaction: Interaction,
  componentIds: readonly string[],
  context: FilterContext,
): boolean {
  const { filter } = context;
  if (!interactionInEnvironment(interaction, filter.environmentId)) return false;
  if (filter.protocols?.length && !filter.protocols.includes(interaction.protocol)) return false;
  return componentIds.some((id) => componentFits(id, context));
}
