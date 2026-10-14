import { lazy, Suspense } from 'react';
import { pannedTestApi } from '../../diagram/testApi.ts';
import {
  GRAPH_RENDERER_API_VERSION,
  type GraphRenderer,
  type GraphRendererProps,
} from '../renderer.ts';

// The chart and its libraries load only when it is shown.
const Chart = lazy(() => import('./C4Graph.tsx'));

function LazyChart(props: GraphRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the chart...</p>}>
      <Chart {...props} />
    </Suspense>
  );
}

/**
 * C4-style boxes in domain or deployment boundaries, with relationships labeled with what
 * happens on them; the landscape collapses each domain into one box, and a component page
 * shows its context: callers above, what it calls below, data and channels to the right,
 * outside systems to the left.
 */
export const c4Renderer: GraphRenderer = {
  id: 'c4',
  label: 'C4 chart',
  apiVersion: GRAPH_RENDERER_API_VERSION,
  Component: LazyChart,
  createTestApi: pannedTestApi('c4'),
  params: ['level'],
  stage: true,
};
