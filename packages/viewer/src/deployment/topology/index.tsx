import { lazy, Suspense } from 'react';
import {
  DEPLOYMENT_RENDERER_API_VERSION,
  type DeploymentRenderer,
  type DeploymentRendererProps,
} from '../renderer.ts';

// The view loads only when it is shown.
const View = lazy(() => import('./Topology.tsx'));

function LazyView(props: DeploymentRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the view...</p>}>
      <View {...props} />
    </Suspense>
  );
}

/**
 * The outside systems, the cloud and the data center side by side, with the calls that cross
 * between them drawn thick and listed by boundary.
 */
export const topologyRenderer: DeploymentRenderer = {
  id: 'topology',
  label: 'Topology',
  apiVersion: DEPLOYMENT_RENDERER_API_VERSION,
  Component: LazyView,
  params: ['calls'],
};
