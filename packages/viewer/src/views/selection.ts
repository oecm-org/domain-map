import type { DatasetModel } from '@domain-map/core';
import type { GraphSelection } from '../graph/renderer.ts';

/** Reads the selection of a map page from its address ("component:<id>", "pair:<a>:<b>"). */
export function parseSelection(
  model: DatasetModel,
  text: string | null,
): GraphSelection | undefined {
  const [kind, first, second] = (text ?? '').split(':');
  if (kind === 'component' && first && model.components.has(first)) return { kind, id: first };
  if (kind === 'domain' && first && model.domains.has(first)) return { kind, id: first };
  if (kind === 'pair' && first && second && model.components.has(first))
    return model.components.has(second) ? { kind, sourceId: first, targetId: second } : undefined;
  return undefined;
}

export function formatSelection(selection: GraphSelection): string {
  return selection.kind === 'pair'
    ? `pair:${selection.sourceId}:${selection.targetId}`
    : `${selection.kind}:${selection.id}`;
}
