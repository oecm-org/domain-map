import {
  existsIn,
  flattenSteps,
  flowInEnvironment,
  flowPhases,
  type Flow,
  type StepKey,
} from '@domain-map/core';
import { useMemo, useRef } from 'react';
import { useModel } from '../app/dataset.tsx';
import { useFilterContext } from '../app/filters.ts';
import { navigate, routeHash, useRoute, type Route } from '../app/router.ts';
import { FLOW_RENDERERS } from '../flows/active.ts';
import { PhaseStrip } from '../flows/Phases.tsx';
import type { FlowRenderer } from '../flows/renderer.ts';
import { domFlowTestApi, useFlowTestApi } from '../flows/testApi.ts';
import { LikeC4Link } from '../likec4/LikeC4Link.tsx';
import { useRendererState, type NavigateOptions } from '../renderers/state.ts';
import { rendererChoice, ViewMenu } from '../renderers/ViewMenu.tsx';
import { NotFound } from './NotFound.tsx';
import { count } from '../components/count.ts';
import { PageTitle } from '../components/Hint.tsx';

/** Picks the renderer named by the "flows" parameter, or the default one. */
export function useFlowRenderer(): FlowRenderer {
  const { params } = useRoute();
  const wanted = params.get('flows');
  const fallback = FLOW_RENDERERS[0];
  if (!fallback) throw new Error('No flow renderer is configured');
  return FLOW_RENDERERS.find((renderer) => renderer.id === wanted) ?? fallback;
}

/** A step-by-step walkthrough of one flow, drawn by the selected flow renderer. */
export function FlowView({ id, stepId }: { id: string; stepId?: string }) {
  const { model } = useModel();
  const flow = model.flows.get(id);
  if (!flow) return <NotFound what={`flow '${id}'`} />;
  return <FlowPage flow={flow} selected={stepId} />;
}

function FlowPage({ flow: whole, selected }: { flow: Flow; selected?: StepKey }) {
  const { model } = useModel();
  const context = useFilterContext();
  // A flow shows as it runs in the environment chosen; one that does not exist there shows whole,
  // and says so.
  const environmentId = context.filter.environmentId;
  const exists = existsIn(whole, environmentId);
  const flow = useMemo(
    () => (exists ? flowInEnvironment(whole, environmentId) : whole),
    [whole, environmentId, exists],
  );
  const route = useRoute();
  const renderer = useFlowRenderer();
  const { state, setState } = useRendererState(renderer);
  const root = useRef<HTMLDivElement>(null);
  const api = useMemo(
    () =>
      renderer.createTestApi?.(() => root.current) ??
      domFlowTestApi(() => root.current, renderer.id),
    [renderer],
  );
  useFlowTestApi(api);

  const keys =
    renderer.sequence?.(model, flow, state, selected, exists ? environmentId : undefined) ??
    flattenSteps(flow.steps).map((entry) => entry.step.id);
  const position = positionOf(keys, selected);
  const previous = position > 0 ? keys[position - 1] : undefined;
  const next = position >= 0 ? keys[position + 1] : keys[0];
  const stepHref = (key: StepKey | undefined) => routeHash(stepRoute(route, flow.id, key), {});
  const select = (key: StepKey | undefined, options?: NavigateOptions) =>
    navigate(stepHref(key), options);
  const phases = flowPhases(flow);
  const phase = selected === undefined ? undefined : phases?.phaseOf(selected);
  const Renderer = renderer.Component;
  // The renderer's own choice, offered in the view menu below the views.
  const choice = rendererChoice(renderer.id, renderer.choice, state, route);

  return (
    <article aria-labelledby="flow-title">
      <header className="view-header">
        <PageTitle
          id="flow-title"
          hint="A supported scenario derived from the dataset; it does not show a recorded execution."
        >
          {flow.name}
        </PageTitle>
        {flow.description && <p className="lead">{flow.description}</p>}
        <p className="label-line">
          {flow.trigger && <span>Starts when: {flow.trigger}</span>}
          <LikeC4Link target={{ kind: 'flow', id: flow.id }} />
        </p>
        {!exists && environmentId !== undefined && (
          <p className="notice" role="status">
            Not in {model.environments.get(environmentId)?.name ?? environmentId}; shown as it runs
            elsewhere.
          </p>
        )}
        <nav className="walkthrough" aria-label="Walkthrough">
          <button
            type="button"
            className="secondary"
            disabled={previous === undefined}
            onClick={() => previous !== undefined && select(previous)}
            aria-label="Previous step"
          >
            Previous
          </button>
          <span className="muted">
            {position >= 0 ? `Step ${position + 1} of ${keys.length}` : count(keys.length, 'step')}
            {phases && phase !== undefined && ` · Phase ${phase + 1} of ${phases.phases.length}`}
          </span>
          <button
            type="button"
            className="secondary"
            disabled={next === undefined}
            onClick={() => next !== undefined && select(next)}
            aria-label={position >= 0 ? 'Next step' : 'Start walkthrough'}
          >
            {position >= 0 ? 'Next' : 'Start'}
          </button>
        </nav>
        {phases && <PhaseStrip phases={phases} keys={keys} current={phase} stepHref={stepHref} />}
      </header>
      <ViewMenu
        renderers={FLOW_RENDERERS}
        current={renderer.id}
        param="flows"
        label="Show flow as"
        {...(choice ? { choice } : {})}
      >
        <div ref={root} data-flow-renderer={renderer.id}>
          <Renderer
            flow={flow}
            context={context}
            {...(selected !== undefined ? { selected } : {})}
            walkthrough={{ keys, position }}
            stepHref={stepHref}
            onSelectStep={select}
            state={state}
            onStateChange={setState}
          />
        </div>
      </ViewMenu>
    </article>
  );
}

/**
 * Where the selected step is in the walkthrough. A renderer that does not walk into subflows
 * has the subflow step instead of a step inside it.
 */
function positionOf(keys: readonly StepKey[], selected: StepKey | undefined): number {
  if (selected === undefined) return -1;
  const exact = keys.indexOf(selected);
  if (exact >= 0 || !selected.includes('.')) return exact;
  return keys.indexOf(selected.slice(0, selected.indexOf('.')));
}

function stepRoute(route: Route, flowId: string, key: StepKey | undefined): Route {
  return key === undefined
    ? { name: 'flow', id: flowId, params: route.params }
    : { name: 'flow', id: flowId, stepId: key, params: route.params };
}
