import type { Basis, Evidence } from '@domain-map/schema';
import type { DatasetModel } from './model.ts';

export const DEFAULT_STALE_AFTER_DAYS = 180;

/** Stronger bases first: seen in a running system, stated in code, documented, deduced, asserted. */
const BASIS_STRENGTH: readonly Basis[] = [
  'observed',
  'declared',
  'documented',
  'inferred',
  'asserted',
];
const CONFIDENCE_ORDER = ['high', 'medium', 'low', 'unknown'] as const;

export type Confidence = (typeof CONFIDENCE_ORDER)[number];

/**
 * Flags used for filtering and badges: the bases of the evidence, plus whether there is no
 * evidence at all, whether it is outdated, contradicted or about an unresolved component.
 */
export type EvidenceFlag = Basis | 'no-evidence' | 'outdated' | 'contradicted' | 'unresolved';

export interface EvidenceStatus {
  evidence: readonly Evidence[];
  /** The strongest basis among the evidence. */
  strongestBasis?: Basis;
  /** The highest confidence among the evidence. Kept separate from freshness. */
  confidence?: Confidence;
  /** The most recent observation date. */
  lastObservedAt?: string;
  /** True when the most recent observation is older than the dataset's staleness threshold. */
  outdated: boolean;
  contradicted: boolean;
  unresolved: boolean;
  flags: readonly EvidenceFlag[];
}

export function evidenceStatus(model: DatasetModel, subjectId: string, now: Date): EvidenceStatus {
  const evidence = model.evidenceBySubject.get(subjectId) ?? [];
  const bases = BASIS_STRENGTH.filter((basis) => evidence.some((item) => item.basis === basis));
  const confidence = CONFIDENCE_ORDER.find((level) =>
    evidence.some((item) => item.confidence === level),
  );
  const dates = evidence.map((item) => item.observedAt).filter((date) => date !== undefined);
  const lastObservedAt = dates.sort().at(-1);
  const staleAfterDays = model.dataset.dataset.staleAfterDays ?? DEFAULT_STALE_AFTER_DAYS;
  const outdated = lastObservedAt !== undefined && ageInDays(lastObservedAt, now) > staleAfterDays;
  const contradicted = (model.contradictionsBySubject.get(subjectId)?.length ?? 0) > 0;
  const unresolved = model.components.get(subjectId)?.resolution === 'unresolved';

  const flags: EvidenceFlag[] = [...bases];
  if (evidence.length === 0) flags.push('no-evidence');
  if (outdated) flags.push('outdated');
  if (contradicted) flags.push('contradicted');
  if (unresolved) flags.push('unresolved');

  const status: EvidenceStatus = { evidence, outdated, contradicted, unresolved, flags };
  if (bases[0]) status.strongestBasis = bases[0];
  if (confidence) status.confidence = confidence;
  if (lastObservedAt) status.lastObservedAt = lastObservedAt;
  return status;
}

function ageInDays(date: string, now: Date): number {
  const observed = Date.parse(date.length === 10 ? `${date}T00:00:00Z` : date);
  return (now.getTime() - observed) / 86_400_000;
}
