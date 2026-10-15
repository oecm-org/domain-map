import { lazy, Suspense } from 'react';
import { controllerIn } from '../../diagram/registry.ts';
import {
  DATA_RENDERER_API_VERSION,
  type DataRenderer,
  type DataRendererProps,
} from '../renderer.ts';
import { domDataTestApi } from '../testApi.ts';

// The diagram and its layout load only when it is shown.
const Chart = lazy(() => import('./ErDiagram.tsx'));

function LazyEr(props: DataRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the diagram...</p>}>
      <Chart {...props} />
    </Suspense>
  );
}

/**
 * An entity-relationship diagram: each table with its fields inside a frame for its database,
 * crow's foot lines from field to field, solid for a foreign key and dashed for a relation
 * nothing enforces, and the readers and writers beside the databases. Each database switches
 * between its snapshots, which marks what the chosen one lacks or describes differently.
 */
export const erRenderer: DataRenderer = {
  id: 'er',
  label: 'Diagram',
  apiVersion: DATA_RENDERER_API_VERSION,
  Component: LazyEr,
  params: ['fields', 'users'],
  // Items are read from their marks; bringing one into view pans the diagram.
  createTestApi: (root) => ({
    ...domDataTestApi(root, 'er'),
    reveal: (item) => controllerIn(root(), '.data-canvas')?.reveal(item),
  }),
};
