import type { DatasetModel } from '@domain-map/core';
import { useEffect, useRef } from 'react';
import type { GraphSelection } from '../graph/renderer.ts';

/**
 * Reads the selection of a map page from its address ("component:<id>", "domain:<id>",
 * "system:<id>", "pair:<a>:<b>").
 */
export function parseSelection(
  model: DatasetModel,
  text: string | null,
): GraphSelection | undefined {
  const [kind, first, second] = (text ?? '').split(':');
  if (kind === 'component' && first && model.components.has(first)) return { kind, id: first };
  if (kind === 'domain' && first && model.domains.has(first)) return { kind, id: first };
  if (kind === 'system' && first && model.systems.has(first)) return { kind, id: first };
  if (kind === 'pair' && first && second && model.components.has(first))
    return model.components.has(second) ? { kind, sourceId: first, targetId: second } : undefined;
  return undefined;
}

export function formatSelection(selection: GraphSelection): string {
  return selection.kind === 'pair'
    ? `pair:${selection.sourceId}:${selection.targetId}`
    : `${selection.kind}:${selection.id}`;
}

/**
 * Escape clears the selection of a map page, wherever the focus is, unless something there takes
 * the key itself: a field, a menu or a dialog.
 */
export function useClearOnEscape(selected: boolean, clear: () => void): void {
  const latest = useRef(clear);
  latest.current = clear;
  useEffect(() => {
    if (!selected) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const target = event.target instanceof Element ? event.target : undefined;
      if (
        target?.closest(
          'input, textarea, select, [contenteditable], dialog, [role="dialog"], [role="menu"]',
        )
      )
        return;
      latest.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);
}
