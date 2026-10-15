import type { ReactNode } from 'react';
import { routeHash, useRoute } from '../app/router.ts';
import { useHref } from '../components/links.tsx';
import { DeploymentDetails } from './DeploymentDetails.tsx';
import './deployment.css';
import type { DeploymentRendererProps } from './renderer.ts';
import { useDeployment } from './scope.ts';

/** Links to the same view in each environment, through the "env" filter parameter. */
export function EnvironmentSwitch({ environmentId }: { environmentId: string | undefined }) {
  const scope = useDeployment();
  const route = useRoute();
  if (scope.environments.length === 0) return null;
  return (
    <nav className="segmented" aria-label="Environment">
      {scope.environments.map((environment) => (
        <a
          key={environment.id}
          href={routeHash(route, { env: environment.id })}
          aria-current={environment.id === environmentId ? 'page' : undefined}
        >
          {environment.name}
        </a>
      ))}
    </nav>
  );
}

/**
 * What every deployment view shares: the environment switch with the view's own controls, the
 * drawing, and the details of the selection beside it.
 */
export function DeploymentFrame({
  className,
  props,
  controls,
  children,
}: {
  /** The view's own root class, for its style sheet. */
  className: string;
  props: DeploymentRendererProps;
  controls?: ReactNode;
  children: ReactNode;
}) {
  const href = useHref();
  return (
    <div className={`dp-view ${className}`}>
      <div className="dp-bar">
        <EnvironmentSwitch environmentId={props.environmentId} />
        {controls}
        <a className="dp-c4" href={href([], { view: 'deployment', graph: undefined })}>
          Calls drawn by resource in the C4 chart
        </a>
      </div>
      <div className="dp-workspace">
        <div className="dp-stage">{children}</div>
        <DeploymentDetails
          selection={props.selection}
          environmentId={props.environmentId}
          selectionHref={props.selectionHref}
        />
      </div>
    </div>
  );
}
