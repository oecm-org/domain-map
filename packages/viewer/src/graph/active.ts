import { listRenderer } from './ListRenderer.tsx';
import type { GraphRenderer } from './renderer.ts';
import { xyflowElkRenderer } from './xyflow-elk/index.tsx';

/**
 * The graph renderers built into this viewer; the first one is the default. A candidate
 * branch puts its renderer first here. The list stays available as the accessible view.
 */
export const GRAPH_RENDERERS: readonly GraphRenderer[] = [xyflowElkRenderer, listRenderer];
