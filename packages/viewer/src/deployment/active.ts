import { hostingRenderer } from './hosting/index.tsx';
import { infrastructureRenderer } from './infrastructure/index.tsx';
import { matrixDeploymentRenderer } from './matrix/index.tsx';
import type { DeploymentRenderer } from './renderer.ts';
import { topologyRenderer } from './topology/index.tsx';

/**
 * The deployment renderers built into this viewer; the first one is the default. The matrix is
 * a table and stays available as the accessible view.
 */
export const DEPLOYMENT_RENDERERS: readonly DeploymentRenderer[] = [
  infrastructureRenderer,
  matrixDeploymentRenderer,
  topologyRenderer,
  hostingRenderer,
];

/** The renderer named in the address, or the default one. */
export function deploymentRendererFor(wanted: string | null): DeploymentRenderer {
  const fallback = DEPLOYMENT_RENDERERS[0];
  if (!fallback) throw new Error('No deployment renderer is built in');
  return DEPLOYMENT_RENDERERS.find((renderer) => renderer.id === wanted) ?? fallback;
}
