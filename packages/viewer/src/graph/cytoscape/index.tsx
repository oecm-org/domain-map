import { lazy, Suspense } from 'react';
import {
  GRAPH_RENDERER_API_VERSION,
  type GraphRenderer,
  type GraphRendererProps,
} from '../renderer.ts';
import { createTestApi } from './testApi.ts';

// The diagram and its libraries load only when a diagram is shown.
const Diagram = lazy(() => import('./CytoscapeGraph.tsx'));

function LazyDiagram(props: GraphRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the diagram...</p>}>
      <Diagram {...props} />
    </Suspense>
  );
}

/** Draws the graph on a canvas with Cytoscape.js, laid out by ELK (elkjs) in a worker. */
export const cytoscapeRenderer: GraphRenderer = {
  id: 'cytoscape',
  label: 'Diagram',
  apiVersion: GRAPH_RENDERER_API_VERSION,
  Component: LazyDiagram,
  createTestApi,
};
