import { lazy, Suspense } from 'react';
import { controllerIn } from '../../diagram/registry.ts';
import {
  DEPLOYMENT_RENDERER_API_VERSION,
  type DeploymentRenderer,
  type DeploymentRendererProps,
} from '../renderer.ts';
import { domDeploymentTestApi } from '../testApi.ts';

// The view loads only when it is shown.
const View = lazy(() => import('./HostingMap.tsx'));

function LazyView(props: DeploymentRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the view...</p>}>
      <View {...props} />
    </Suspense>
  );
}

/**
 * The component map with each card colored by how the component is hosted in the environment.
 */
export const hostingRenderer: DeploymentRenderer = {
  id: 'hosting',
  label: 'Hosting map',
  apiVersion: DEPLOYMENT_RENDERER_API_VERSION,
  Component: LazyView,
  // Items are read from their marks; bringing one into view pans the map.
  createTestApi: (root) => ({
    ...domDeploymentTestApi(root, 'hosting'),
    reveal: (item) => controllerIn(root(), '.hm-canvas')?.reveal(item),
  }),
};
