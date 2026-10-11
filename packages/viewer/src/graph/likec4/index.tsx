import { lazy, Suspense } from 'react';
import {
  GRAPH_RENDERER_API_VERSION,
  type GraphRenderer,
  type GraphRendererProps,
} from '../renderer.ts';

const Diagram = lazy(() => import('./LikeC4Graph.tsx'));

function LazyDiagram(props: GraphRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the diagram...</p>}>
      <Diagram {...props} />
    </Suspense>
  );
}

export const likec4Renderer: GraphRenderer = {
  id: 'likec4',
  label: 'Diagram',
  apiVersion: GRAPH_RENDERER_API_VERSION,
  Component: LazyDiagram,
};
