import { contractTargetOf } from '@domain-map/core';
import { useStore, ViewportPortal } from '@xyflow/react';
import { useMemo } from 'react';
import { useModel } from '../../app/dataset.tsx';
import { useHref } from '../../components/links.tsx';
import { arc, pointOn, type MapLayout } from '../../diagram/map/layout.ts';
import { levelOf } from '../../diagram/map/views.tsx';
import { contractScope } from '../../contracts/scope.ts';
import type { GraphEdge } from '../graph.ts';

interface Chip {
  key: string;
  x: number;
  y: number;
  /** Titles of the documented operations the line uses. */
  operations: string[];
  /** Where the first one is described. */
  operationHref?: string;
  /** Interactions on the line that no contract describes. */
  missing: string[];
  missingHref?: string;
}

/**
 * A layer over the map's lines: how many documented operations each line uses, and a red mark
 * where an interaction has no contract. Each chip links to the contract page.
 */
export function ContractChips({
  edges,
  layout,
}: {
  /** The lines drawn on the map. */
  edges: readonly GraphEdge[];
  layout: MapLayout;
}) {
  const { model } = useModel();
  const href = useHref();
  const level = useStore((state) => levelOf(state.transform[2]));
  const chips = useMemo(() => {
    const scope = contractScope(model);
    const gaps = new Map(scope.gaps.map((gap) => [gap.interactionId, gap]));
    return edges.flatMap((edge): Chip[] => {
      const keys = [
        ...new Set(edge.interactionIds.flatMap((id) => scope.byInteraction.get(id) ?? [])),
      ];
      const missing = edge.interactionIds.flatMap((id) => {
        const gap = gaps.get(id);
        return gap ? [gap] : [];
      });
      if (keys.length === 0 && missing.length === 0) return [];
      const from = layout.cards.get(edge.sourceId);
      const to = layout.cards.get(edge.targetId);
      if (!from || !to) return [];
      // A third of the way along, so that the chip and the line's own label do not meet.
      const point = pointOn(arc(from, to), 0.32);
      const operations = keys.flatMap((key) => {
        const operation = scope.operations.get(key);
        return operation ? [operation] : [];
      });
      const first = operations[0];
      const target = first ? contractTargetOf(model, first) : undefined;
      return [
        {
          key: edge.key,
          x: point.x,
          y: point.y,
          operations: operations.map((operation) => operation.title),
          ...(first && target
            ? {
                operationHref: href(['contract', first.documentId], {
                  op: target.operationId,
                  method: target.method,
                  path: target.path,
                  channel: target.channel,
                  message: target.message,
                  label: target.label,
                }),
              }
            : {}),
          missing: missing.map((gap) => gap.name),
          ...(missing[0]
            ? { missingHref: href(['contracts'], { gap: missing[0].interactionId }) }
            : {}),
        },
      ];
    });
  }, [model, edges, layout, href]);

  if (level === 0) return null;
  return (
    <ViewportPortal>
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="map-contract-chip nodrag nopan"
          style={{
            transform: `translate(${chip.x}px, ${chip.y}px) scale(var(--inv, 1)) translate(-50%, -50%)`,
          }}
        >
          {chip.operations.length > 0 && chip.operationHref && (
            <a
              href={chip.operationHref}
              className="map-contract-ops"
              title={`Documented operations:\n${chip.operations.join('\n')}`}
            >
              {chip.operations.length} op{chip.operations.length === 1 ? '' : 's'}
            </a>
          )}
          {chip.missing.length > 0 && chip.missingHref && (
            <a
              href={chip.missingHref}
              className="map-contract-missing"
              title={`No contract describes:\n${chip.missing.join('\n')}`}
            >
              no contract{chip.missing.length > 1 ? ` ×${chip.missing.length}` : ''}
            </a>
          )}
        </span>
      ))}
    </ViewportPortal>
  );
}
