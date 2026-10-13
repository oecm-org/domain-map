import { c4Renderer } from './c4/index.tsx';
import { listRenderer } from './ListRenderer.tsx';
import { mapRenderer } from './map/index.tsx';
import { radialRenderer } from './radial/index.tsx';
import type { GraphRenderer } from './renderer.ts';

/**
 * The graph renderers built into this viewer; the first one is the default. A candidate
 * branch puts its renderer first here. The list stays available as the accessible view.
 */
export const GRAPH_RENDERERS: readonly GraphRenderer[] = [
  listRenderer,
  c4Renderer,
  mapRenderer,
  radialRenderer,
];
