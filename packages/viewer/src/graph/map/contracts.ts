import { contractTargetOf, type DatasetModel } from '@domain-map/core';
import { contractScope } from '../../contracts/scope.ts';
import type { GraphEdge } from '../graph.ts';

/** Builds an address inside the viewer, keeping the current parameters. */
export type HrefOf = (
  segments: readonly string[],
  extra?: Record<string, string | undefined>,
) => string;

/** What the contracts say about one interaction on a line. */
export type InteractionContract =
  { kind: 'documented'; title: string; href: string } | { kind: 'missing'; href: string };

/** What the contracts say about each interaction of a line that they say something about. */
export type LineContracts = ReadonlyMap<string, InteractionContract>;

/** What the contracts say about each line, by edge key; lines they say nothing about are left out. */
export function lineContracts(
  model: DatasetModel,
  edges: readonly GraphEdge[],
  href: HrefOf,
): Map<string, LineContracts> {
  const scope = contractScope(model);
  const gaps = new Set(scope.gaps.map((gap) => gap.interactionId));
  const result = new Map<string, LineContracts>();
  for (const edge of edges) {
    const byInteraction = new Map<string, InteractionContract>();
    for (const id of edge.interactionIds) {
      const operation = (scope.byInteraction.get(id) ?? [])
        .map((key) => scope.operations.get(key))
        .find(Boolean);
      if (operation) {
        const target = contractTargetOf(model, operation);
        byInteraction.set(id, {
          kind: 'documented',
          title: operation.title,
          href: href(['contract', operation.documentId], {
            op: target.operationId,
            method: target.method,
            path: target.path,
            channel: target.channel,
            message: target.message,
            label: target.label,
          }),
        });
      } else if (gaps.has(id)) {
        byInteraction.set(id, { kind: 'missing', href: href(['contracts'], { gap: id }) });
      }
    }
    if (byInteraction.size > 0) result.set(edge.key, byInteraction);
  }
  return result;
}
