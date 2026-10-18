import { c4Renderer } from './c4/index.tsx';
import { listRenderer } from './ListRenderer.tsx';
import { mapRenderer } from './map/index.tsx';
import { matrixRenderer } from './matrix/index.tsx';
import { radialRenderer } from './radial/index.tsx';
import type { GraphRenderer, GraphTarget } from './renderer.ts';

/**
 * The graph renderers built into this viewer; the first one is the default. A candidate
 * branch puts its renderer first here. The list stays available as the accessible view.
 */
export const GRAPH_RENDERERS: readonly GraphRenderer[] = [
  mapRenderer,
  matrixRenderer,
  c4Renderer,
  radialRenderer,
  listRenderer,
];

/**
 * The renderer that draws a page: the one named in the address when it can, otherwise the first
 * that can. `available` lists every renderer that can draw the page.
 */
export function graphRendererFor(
  wanted: string | null,
  target: GraphTarget,
): { renderer: GraphRenderer; chosen: GraphRenderer; available: GraphRenderer[] } {
  const available = GRAPH_RENDERERS.filter((renderer) => renderer.draws?.(target) ?? true);
  const fallback = available[0];
  if (!fallback) throw new Error('No graph renderer can draw this page');
  const chosen = GRAPH_RENDERERS.find((renderer) => renderer.id === wanted) ?? fallback;
  return { renderer: available.includes(chosen) ? chosen : fallback, chosen, available };
}
