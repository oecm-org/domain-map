import type { Component, Interaction } from '@domain-map/schema';
import { evidenceStatus, type EvidenceFlag } from './evidence.ts';
import type { DatasetModel } from './model.ts';

/** Criteria for narrowing what a view shows. Empty or missing criteria match everything. */
export interface ModelFilter {
  /** Keep interactions that exist in this environment (or in all environments). */
  environmentId?: string;
  /** Keep components of these business domains. */
  domainIds?: readonly string[];
  /** Keep components of these kinds. */
  kinds?: readonly string[];
  /** Keep components whose technology mentions one of these values (case-insensitive). */
  technologies?: readonly string[];
  /** Keep interactions with these protocols. */
  protocols?: readonly string[];
  /** Keep objects whose evidence status has one of these flags. */
  evidence?: readonly EvidenceFlag[];
}

export interface FilterContext {
  model: DatasetModel;
  filter: ModelFilter;
  /** The current time, for deciding whether evidence is outdated. */
  now: Date;
}

export function interactionInEnvironment(
  interaction: Interaction,
  environmentId?: string,
): boolean {
  if (environmentId === undefined) return true;
  const environments = interaction.environmentIds ?? [];
  return environments.length === 0 || environments.includes(environmentId);
}

export function componentMatches(component: Component, context: FilterContext): boolean {
  const { filter } = context;
  if (filter.domainIds?.length && !filter.domainIds.includes(component.domainId ?? ''))
    return false;
  if (filter.kinds?.length && !filter.kinds.includes(component.kind)) return false;
  if (filter.technologies?.length) {
    const values = Object.values(component.technology ?? {}).map((value) => value.toLowerCase());
    const wanted = filter.technologies.map((value) => value.toLowerCase());
    if (!wanted.some((value) => values.includes(value))) return false;
  }
  return matchesEvidence(component.id, context);
}

/**
 * An interaction is shown when it fits the environment and protocol criteria, its own
 * evidence criteria, and both of its components match the component criteria.
 */
export function interactionMatches(interaction: Interaction, context: FilterContext): boolean {
  const { model, filter } = context;
  if (!interactionInEnvironment(interaction, filter.environmentId)) return false;
  if (filter.protocols?.length && !filter.protocols.includes(interaction.protocol)) return false;
  const source = model.components.get(interaction.sourceId);
  const target = model.components.get(interaction.targetId);
  if (!source || !target) return false;
  const componentContext = { ...context, filter: { ...filter, evidence: undefined } };
  if (!componentMatches(source, componentContext) || !componentMatches(target, componentContext)) {
    return false;
  }
  return matchesEvidence(interaction.id, context);
}

/** Whether the filter has criteria about interactions: an environment, protocols or evidence. */
export function filtersInteractions(filter: ModelFilter): boolean {
  return (
    filter.environmentId !== undefined ||
    Boolean(filter.protocols?.length) ||
    Boolean(filter.evidence?.length)
  );
}

/**
 * Whether an interaction counts on a page about something it uses, such as a table or a
 * contract: it fits the environment, protocol and evidence criteria, and at least one of the
 * given components (its ends, or the store it reads) fits the domain, kind and technology
 * criteria. A domain filter thus keeps what the domain's components use and who uses what
 * they hold.
 */
export function interactionTouches(
  interaction: Interaction,
  componentIds: readonly string[],
  context: FilterContext,
): boolean {
  const { model, filter } = context;
  if (!interactionInEnvironment(interaction, filter.environmentId)) return false;
  if (filter.protocols?.length && !filter.protocols.includes(interaction.protocol)) return false;
  if (!matchesEvidence(interaction.id, context)) return false;
  return componentIds.some((id) => componentFits(id, context));
}

/** Whether a component fits the domain, kind and technology criteria, leaving out evidence. */
export function componentFits(componentId: string, context: FilterContext): boolean {
  const component = context.model.components.get(componentId);
  if (!component) return false;
  return componentMatches(component, {
    ...context,
    filter: { ...context.filter, evidence: undefined },
  });
}

function matchesEvidence(subjectId: string, context: FilterContext): boolean {
  const wanted = context.filter.evidence;
  if (!wanted?.length) return true;
  const status = evidenceStatus(context.model, subjectId, context.now);
  return wanted.some((flag) => status.flags.includes(flag));
}
