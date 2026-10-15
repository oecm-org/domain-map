import { lazy, Suspense } from 'react';
import { controllerIn } from '../../diagram/registry.ts';
import {
  DATA_RENDERER_API_VERSION,
  type DataRenderer,
  type DataRendererProps,
} from '../renderer.ts';
import { domDataTestApi } from '../testApi.ts';

// The drawing loads only when it is shown.
const Chart = lazy(() => import('./Focus.tsx'));

function LazyFocus(props: DataRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the table...</p>}>
      <Chart {...props} />
    </Suspense>
  );
}

/**
 * One table in the middle with every field and a mark per snapshot on each row; the tables it
 * points to on the left and those pointing to it on the right, joined at the linking fields;
 * its writers and readers above. Clicking a table at the side moves it to the middle.
 */
export const focusRenderer: DataRenderer = {
  id: 'focus',
  label: 'Focus',
  apiVersion: DATA_RENDERER_API_VERSION,
  Component: LazyFocus,
  draws: ({ entityId }) => entityId !== undefined,
  unavailable: 'it puts one table in the middle; pick a table',
  // Items are read from their marks; bringing one into view pans the drawing.
  createTestApi: (root) => ({
    ...domDataTestApi(root, 'focus'),
    reveal: (item) => controllerIn(root(), '.data-canvas')?.reveal(item),
  }),
};
