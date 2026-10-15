import { dataMapRenderer } from './datamap/index.tsx';
import { erRenderer } from './er/index.tsx';
import { focusRenderer } from './focus/index.tsx';
import { listDataRenderer } from './ListDataRenderer.tsx';
import { matrixRenderer } from './matrix/index.tsx';
import type { DataRenderer, DataTarget } from './renderer.ts';

/**
 * The data renderers built into this viewer; the first one is the default. The list stays
 * available as the accessible view.
 */
export const DATA_RENDERERS: readonly DataRenderer[] = [
  erRenderer,
  matrixRenderer,
  focusRenderer,
  dataMapRenderer,
  listDataRenderer,
];

/**
 * The renderer that draws a page: the one named in the address when it can, otherwise the first
 * that can. `available` lists every renderer that can draw the page.
 */
export function dataRendererFor(
  wanted: string | null,
  target: DataTarget,
): { renderer: DataRenderer; chosen: DataRenderer; available: DataRenderer[] } {
  const available = DATA_RENDERERS.filter((renderer) => renderer.draws?.(target) ?? true);
  const fallback = available[0];
  if (!fallback) throw new Error('No data renderer can draw this page');
  const chosen = DATA_RENDERERS.find((renderer) => renderer.id === wanted) ?? fallback;
  return { renderer: available.includes(chosen) ? chosen : fallback, chosen, available };
}
