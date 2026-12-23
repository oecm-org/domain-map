import { useMemo, useRef } from 'react';
import { useModel } from '../app/dataset.tsx';
import { useFilterContext } from '../app/filters.ts';
import { navigate, routeHash, useRoute } from '../app/router.ts';
import { DEPLOYMENT_RENDERERS, deploymentRendererFor } from '../deployment/active.ts';
import type { DeploymentSelection } from '../deployment/renderer.ts';
import { domDeploymentTestApi, useDeploymentTestApi } from '../deployment/testApi.ts';
import { ViewMenu } from '../renderers/ViewMenu.tsx';
import {
  rendererChanges,
  useRendererState,
  type NavigateOptions,
  type RendererState,
} from '../renderers/state.ts';
import { NotFound } from './NotFound.tsx';
import { PageTitle } from '../components/Hint.tsx';

/** The parameter of each kind of selection. */
const SELECTION_PARAMS = { component: 'component', resource: 'resource', call: 'call' } as const;

/**
 * Where the components run, drawn by the deployment renderer named by the "deployment"
 * parameter: in the environment of the "env" parameter, or the first one, with a component, a
 * resource or a call selected through its own parameter.
 */
export function DeploymentView() {
  const { model } = useModel();
  const route = useRoute();
  const component = route.params.get('component') ?? undefined;
  const resource = route.params.get('resource') ?? undefined;
  const call = route.params.get('call') ?? undefined;
  if (component !== undefined && !model.components.has(component))
    return <NotFound what={`component '${component}'`} />;
  if (resource !== undefined && !model.deploymentResources.has(resource))
    return <NotFound what={`deployment resource '${resource}'`} />;
  if (call !== undefined && !model.interactions.has(call))
    return <NotFound what={`interaction '${call}'`} />;
  const selection: DeploymentSelection | undefined =
    component !== undefined
      ? { type: 'component', id: component }
      : resource !== undefined
        ? { type: 'resource', id: resource }
        : call !== undefined
          ? { type: 'call', id: call }
          : undefined;
  return <DeploymentPage selection={selection} />;
}

function DeploymentPage({ selection }: { selection: DeploymentSelection | undefined }) {
  const { model } = useModel();
  const context = useFilterContext();
  const route = useRoute();
  const renderer = deploymentRendererFor(route.params.get('deployment'));
  const { state, setState } = useRendererState(renderer);
  const root = useRef<HTMLDivElement>(null);
  const api = useMemo(
    () =>
      renderer.createTestApi?.(() => root.current) ??
      domDeploymentTestApi(() => root.current, renderer.id),
    [renderer],
  );
  useDeploymentTestApi(api);
  const wanted = route.params.get('env') ?? undefined;
  const environmentId =
    wanted !== undefined && model.environments.has(wanted)
      ? wanted
      : [...model.environments.keys()][0];

  const selectionHref = (next: DeploymentSelection | undefined, nextState?: RendererState) =>
    routeHash(route, {
      component: undefined,
      resource: undefined,
      call: undefined,
      ...(next ? { [SELECTION_PARAMS[next.type]]: next.id } : {}),
      ...(nextState ? rendererChanges(route.params, renderer.id, nextState) : {}),
    });
  const select = (
    next: DeploymentSelection | undefined,
    options?: NavigateOptions & { state?: RendererState },
  ) => navigate(selectionHref(next, options?.state), options);
  const Renderer = renderer.Component;

  return (
    <article aria-labelledby="deployment-title" className="deployment-page">
      <header className="view-header">
        <PageTitle
          id="deployment-title"
          hint="Where the components run in each environment, how they are hosted, and which calls cross from one place to another."
        >
          Deployment
        </PageTitle>
      </header>
      {model.deploymentResources.size === 0 && (
        <p className="notice" role="status">
          No deployment resources recorded, so no component has a place.
        </p>
      )}
      <ViewMenu
        renderers={DEPLOYMENT_RENDERERS}
        current={renderer.id}
        param="deployment"
        label="Show as"
      >
        <div ref={root} data-deployment-renderer={renderer.id}>
          <Renderer
            context={context}
            environmentId={environmentId}
            selection={selection}
            selectionHref={selectionHref}
            onSelect={select}
            state={state}
            onStateChange={setState}
          />
        </div>
      </ViewMenu>
    </article>
  );
}
