import { lazy, Suspense } from 'react';
import { pannedTestApi } from '../../diagram/testApi.ts';
import {
  GRAPH_RENDERER_API_VERSION,
  type GraphRenderer,
  type GraphRendererProps,
} from '../renderer.ts';

// The matrix loads only when it is shown.
const Matrix = lazy(() => import('./MatrixGraph.tsx'));

function LazyMatrix(props: GraphRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the matrix...</p>}>
      <Matrix {...props} />
    </Suspense>
  );
}

/**
 * The domains against each other in a table: how many interactions run from each domain to
 * each other one, a row opening into its components and a cell into the connections behind it.
 * It answers who depends on whom when there are too many domains for the map's bands.
 */
export const matrixRenderer: GraphRenderer = {
  id: 'matrix',
  label: 'Domain matrix',
  apiVersion: GRAPH_RENDERER_API_VERSION,
  Component: LazyMatrix,
  // Bringing a component into view opens its domain's row.
  createTestApi: pannedTestApi('matrix'),
  params: ['open', 'cell'],
  draws: ({ page, perspective }) => page === 'overview' && perspective === 'logical',
  unavailable: 'it compares whole domains; it draws the architecture overview',
};
