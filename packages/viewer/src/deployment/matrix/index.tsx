import { lazy, Suspense } from 'react';
import {
  DEPLOYMENT_RENDERER_API_VERSION,
  type DeploymentRenderer,
  type DeploymentRendererProps,
} from '../renderer.ts';

// The view loads only when it is shown.
const View = lazy(() => import('./EnvironmentMatrix.tsx'));

function LazyView(props: DeploymentRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the view...</p>}>
      <View {...props} />
    </Suspense>
  );
}

/**
 * Every component against every environment: where it runs and what differs, with the calls that
 * exist in some environments only. A table, it stays the accessible view.
 */
export const matrixDeploymentRenderer: DeploymentRenderer = {
  id: 'matrix',
  label: 'Matrix',
  apiVersion: DEPLOYMENT_RENDERER_API_VERSION,
  Component: LazyView,
  params: ['differences'],
};
