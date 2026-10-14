import { lazy, Suspense } from 'react';
import { pannedTestApi } from '../../diagram/testApi.ts';
import {
  GRAPH_RENDERER_API_VERSION,
  type GraphRenderer,
  type GraphRendererProps,
} from '../renderer.ts';

/** How many hops the graph shows when the address does not say. */
export const RADIAL_DEPTH = 2 as const;

// The graph and its libraries load only when it is shown.
const Graph = lazy(() => import('./RadialGraph.tsx'));

function LazyGraph(props: GraphRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the graph...</p>}>
      <Graph {...props} />
    </Suspense>
  );
}

/**
 * A focus graph in rings around one component: what calls it on the left, what it calls on
 * the right, and what is two or three steps away on an outer ring next to the neighbor that
 * reaches it. Moving to a neighbor moves the picture along, and a trail leads back.
 */
export const radialRenderer: GraphRenderer = {
  id: 'radial',
  label: 'Radial',
  apiVersion: GRAPH_RENDERER_API_VERSION,
  Component: LazyGraph,
  createTestApi: pannedTestApi('radial'),
  draws: ({ page }) => page === 'component',
  unavailable: 'it needs a component in the middle; open a component to see it',
  stage: true,
  defaultDepth: RADIAL_DEPTH,
};
