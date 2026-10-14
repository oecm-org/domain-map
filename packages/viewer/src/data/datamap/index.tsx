import { lazy, Suspense } from 'react';
import { controllerIn } from '../../diagram/registry.ts';
import {
  DATA_RENDERER_API_VERSION,
  type DataRenderer,
  type DataRendererProps,
} from '../renderer.ts';
import { domDataTestApi } from '../testApi.ts';

// The map and its libraries load only when it is shown.
const Chart = lazy(() => import('./DataMap.tsx'));

function LazyDataMap(props: DataRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the map...</p>}>
      <Chart {...props} />
    </Suspense>
  );
}

/**
 * The zoom map of the components with a data layer: at the components level a database shows
 * its tables, zoomed in further their fields, and every read and write runs from a component
 * to one table while the other traffic fades.
 */
export const dataMapRenderer: DataRenderer = {
  id: 'map',
  label: 'Map',
  apiVersion: DATA_RENDERER_API_VERSION,
  Component: LazyDataMap,
  params: ['traffic', 'field'],
  // Items are read from their marks; bringing one into view pans the map.
  createTestApi: (root) => ({
    ...domDataTestApi(root, 'map'),
    reveal: (item) => controllerIn(root(), '.data-canvas')?.reveal(item),
  }),
};
