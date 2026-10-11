import { lazy, Suspense } from 'react';
import {
  GRAPH_RENDERER_API_VERSION,
  type GraphRenderer,
  type GraphRendererProps,
} from '../renderer.ts';
import { createTestApi } from './testApi.ts';

// The diagram and its libraries load only when a diagram is shown.
const Diagram = lazy(() => import('./XyflowGraph.tsx'));

function LazyDiagram(props: GraphRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the diagram...</p>}>
      <Diagram {...props} />
    </Suspense>
  );
}

/** Draws the graph with React Flow (@xyflow/react), laid out by ELK (elkjs) in a worker. */
export const xyflowElkRenderer: GraphRenderer = {
  id: 'xyflow-elk',
  label: 'Diagram',
  apiVersion: GRAPH_RENDERER_API_VERSION,
  Component: LazyDiagram,
  createTestApi,
};
