import { lazy, Suspense } from 'react';
import {
  DATA_RENDERER_API_VERSION,
  type DataRenderer,
  type DataRendererProps,
} from '../renderer.ts';

// The matrix loads only when it is shown.
const Chart = lazy(() => import('./Matrix.tsx'));

function LazyMatrix(props: DataRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the matrix...</p>}>
      <Chart {...props} />
    </Suspense>
  );
}

/**
 * A CRUD matrix: tables down the side, the components or flows that use them across the top,
 * and R, W or RW where they meet, with a check for tables nobody writes or reads. A second grid
 * lines up every field, key and index against the snapshots of its store. On request it adds
 * who may reach a table through another component, which is derived and marked as such.
 */
export const matrixRenderer: DataRenderer = {
  id: 'matrix',
  label: 'Matrix',
  apiVersion: DATA_RENDERER_API_VERSION,
  Component: LazyMatrix,
  params: ['grid', 'columns', 'reach', 'differences'],
};
