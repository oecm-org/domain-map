import type { Interaction } from '@domain-map/schema';
import type { DatasetModel } from './model.ts';

/** How an interaction moves things: a call, a message passed on, or reading and writing data. */
export type InteractionStyle = 'call' | 'message' | 'data';

const MESSAGE_PATTERNS = new Set(['publish-subscribe', 'point-to-point', 'one-way']);
const MESSAGE_KINDS = new Set(['broker', 'channel']);
const DATA_PROTOCOLS = new Set(['sql', 'file', 'sftp']);
const DATA_KINDS = new Set(['data-store', 'cache']);

export function interactionStyle(model: DatasetModel, interaction: Interaction): InteractionStyle {
  const kind = (id: string) => model.components.get(id)?.kind ?? '';
  const ends = [kind(interaction.sourceId), kind(interaction.targetId)];
  if (MESSAGE_PATTERNS.has(interaction.pattern) || ends.some((item) => MESSAGE_KINDS.has(item)))
    return 'message';
  if (DATA_PROTOCOLS.has(interaction.protocol) || DATA_KINDS.has(kind(interaction.targetId)))
    return 'data';
  return 'call';
}

export interface Count<T extends string = string> {
  value: T;
  count: number;
}

/**
 * All interactions from one component to another, collapsed into one edge. The underlying
 * records stay available, so the edge can always be expanded again. Opposite directions are
 * separate edges.
 */
export interface AggregatedEdge {
  key: string;
  sourceId: string;
  targetId: string;
  /** The underlying interactions, in dataset order. */
  interactionIds: readonly string[];
  protocols: readonly Count[];
  patterns: readonly Count[];
  /**
   * How many of the interactions exist in each environment. Interactions without an
   * environment restriction are counted under "all".
   */
  environments: readonly Count[];
}

export function edgeKey(sourceId: string, targetId: string): string {
  return `${sourceId}→${targetId}`;
}

/** Groups interactions by direction (source and target), keeping first-seen order. */
export function aggregateInteractions(interactions: readonly Interaction[]): AggregatedEdge[] {
  const groups = new Map<string, Interaction[]>();
  for (const interaction of interactions) {
    const key = edgeKey(interaction.sourceId, interaction.targetId);
    const group = groups.get(key);
    if (group) group.push(interaction);
    else groups.set(key, [interaction]);
  }
  return [...groups].map(([key, group]) => ({
    key,
    sourceId: group[0]?.sourceId ?? '',
    targetId: group[0]?.targetId ?? '',
    interactionIds: group.map((interaction) => interaction.id),
    protocols: count(group.map((interaction) => interaction.protocol)),
    patterns: count(group.map((interaction) => interaction.pattern)),
    environments: count(
      group.flatMap((interaction) =>
        interaction.environmentIds?.length ? interaction.environmentIds : ['all'],
      ),
    ),
  }));
}

/** A short summary such as "http x3, grpc x1". */
export function summarizeCounts(counts: readonly Count[]): string {
  return counts.map((item) => `${item.value} ×${item.count}`).join(', ');
}

function count(values: readonly string[]): Count[] {
  const totals = new Map<string, number>();
  for (const value of values) totals.set(value, (totals.get(value) ?? 0) + 1);
  return [...totals]
    .map(([value, total]) => ({ value, count: total }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}
