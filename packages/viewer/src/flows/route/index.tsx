import { lazy, Suspense } from 'react';
import { controllerIn } from '../../diagram/registry.ts';
import {
  FLOW_RENDERER_API_VERSION,
  type FlowRenderer,
  type FlowRendererProps,
} from '../renderer.ts';
import { domFlowTestApi } from '../testApi.ts';
import { routeWalk } from './way.ts';

// The map and its libraries load only when the route is shown.
const Chart = lazy(() => import('./Route.tsx'));

function LazyRoute(props: FlowRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the route...</p>}>
      <Chart {...props} />
    </Suspense>
  );
}

/**
 * A flow played on the component map: one way through it, subflows included, as numbered
 * steps between the components, with a choice at each decision. The way chosen is
 * route.way; the walkthrough follows it. It draws only the components of the flow, on every way,
 * in the order the flow reaches them; route.scope=map plays it on the map of every component.
 */
export const routeRenderer: FlowRenderer = {
  id: 'route',
  label: 'Route',
  apiVersion: FLOW_RENDERER_API_VERSION,
  Component: LazyRoute,
  params: ['way', 'scope'],
  choice: {
    param: 'scope',
    label: 'Draw the flow',
    options: [
      { id: 'flow', label: 'With only its components' },
      { id: 'map', label: 'On the whole map' },
    ],
  },
  sequence: (model, flow, state, selected, environmentId) =>
    routeWalk(model, flow, state, selected, environmentId).entries.map((entry) => entry.key),
  // Steps are read from their marks; bringing one into view pans the map.
  createTestApi: (root) => ({
    ...domFlowTestApi(root, 'route'),
    reveal: (key) => controllerIn(root())?.reveal(key),
  }),
};
