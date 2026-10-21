import { lazy, Suspense } from 'react';
import { pannedTestApi } from '../../diagram/testApi.ts';
import {
  GRAPH_RENDERER_API_VERSION,
  type GraphRenderer,
  type GraphRendererProps,
} from '../renderer.ts';

// The map and its libraries load only when it is shown.
const MapChart = lazy(() => import('./MapGraph.tsx'));

function LazyMap(props: GraphRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the map...</p>}>
      <MapChart {...props} />
    </Suspense>
  );
}

/**
 * One stable map of every component, by domain, with semantic zoom: zoomed out the domains and
 * the traffic between them, then the components, then what each offers and the data it uses.
 * A component page draws only the component's neighborhood: its callers, the component and what
 * it calls, from left to right, by domain.
 */
export const mapRenderer: GraphRenderer = {
  id: 'map',
  label: 'Map',
  apiVersion: GRAPH_RENDERER_API_VERSION,
  Component: LazyMap,
  createTestApi: pannedTestApi('map'),
  params: ['labels', 'layout'],
  choice: {
    param: 'layout',
    label: 'Arrange each domain',
    options: [
      { id: 'mixed', label: 'Mixed' },
      { id: 'layered', label: 'In layers' },
      { id: 'grid', label: 'In a grid' },
    ],
  },
  draws: ({ perspective }) => perspective === 'logical',
  unavailable: 'it shows components by domain; where things run is not on the map yet',
  focusScope: 'neighborhood',
  stage: true,
};
