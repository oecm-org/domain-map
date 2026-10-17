import type { Coverage, Interaction, Source } from '@domain-map/schema';
import type { DatasetModel } from './model.ts';

export type { Coverage };

/** The coverage levels, the best known first. */
export const COVERAGE_LEVELS: readonly Coverage[] = ['covered', 'partial', 'uncovered'];

/** What a reader learns about how well something is known. */
export interface CoverageStatus {
  /** Undefined when the dataset does not say. */
  coverage?: Coverage;
  /** What the coverage rests on or what is missing. */
  note?: string;
  /** The sources it rests on, in dataset order. */
  sources: readonly Source[];
  /** The component it takes its coverage from, when it is not a component itself. */
  from?: string;
}

/** The coverage of a component, as the dataset states it. */
export function componentCoverage(model: DatasetModel, componentId: string): Coverage | undefined {
  return model.components.get(componentId)?.coverage;
}

/**
 * An interaction is as well known as the better known of its two components: the code of
 * either one shows it, the caller's call or the consumer's subscription.
 */
export function interactionCoverage(
  model: DatasetModel,
  interaction: Interaction,
): Coverage | undefined {
  const levels = [interaction.sourceId, interaction.targetId]
    .map((id) => componentCoverage(model, id))
    .filter((level) => level !== undefined);
  return COVERAGE_LEVELS.find((level) => levels.includes(level));
}

/**
 * How well a component, an interaction, a data store or a document is known. Only components
 * state it; the others take it from the component that declares them: an interaction from its
 * better known end, a data store from its component, a document from the first component it
 * documents.
 */
export function coverageStatus(model: DatasetModel, subjectId: string): CoverageStatus {
  const component = model.components.get(subjectId);
  if (component) {
    const sources = (component.sourceIds ?? []).flatMap((id) => model.sources.get(id) ?? []);
    return {
      ...(component.coverage ? { coverage: component.coverage } : {}),
      ...(component.coverageNote ? { note: component.coverageNote } : {}),
      sources,
    };
  }
  const interaction = model.interactions.get(subjectId);
  if (interaction) {
    const coverage = interactionCoverage(model, interaction);
    const from = [interaction.sourceId, interaction.targetId].find(
      (id) => componentCoverage(model, id) === coverage,
    );
    return { ...(coverage ? { coverage } : {}), sources: [], ...(from ? { from } : {}) };
  }
  const owner =
    model.dataStores.get(subjectId)?.componentId ??
    model.documentedBy.get(subjectId)?.[0] ??
    undefined;
  if (owner) {
    const status = coverageStatus(model, owner);
    return { ...status, note: undefined, from: owner } as CoverageStatus;
  }
  return { sources: [] };
}

/** How long ago a source was read, in whole days, or undefined when it does not say. */
export function sourceAgeInDays(source: Source, now: Date): number | undefined {
  if (!source.capturedAt) return undefined;
  const date = source.capturedAt;
  const read = Date.parse(date.length === 10 ? `${date}T00:00:00Z` : date);
  return Number.isNaN(read) ? undefined : Math.floor((now.getTime() - read) / 86_400_000);
}
