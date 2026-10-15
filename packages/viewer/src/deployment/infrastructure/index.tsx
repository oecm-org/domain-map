import { lazy, Suspense } from 'react';
import {
  DEPLOYMENT_RENDERER_API_VERSION,
  type DeploymentRenderer,
  type DeploymentRendererProps,
} from '../renderer.ts';

// The view loads only when it is shown.
const View = lazy(() => import('./Infrastructure.tsx'));

function LazyView(props: DeploymentRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the view...</p>}>
      <View {...props} />
    </Suspense>
  );
}

/**
 * The resources of an environment as boxes inside boxes, with the components where they run, and
 * beside them the outside systems, the components with no recorded place and those not in the
 * environment.
 */
export const infrastructureRenderer: DeploymentRenderer = {
  id: 'infrastructure',
  label: 'Infrastructure',
  apiVersion: DEPLOYMENT_RENDERER_API_VERSION,
  Component: LazyView,
};
