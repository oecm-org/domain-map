import {
  componentFits,
  existsIn,
  flattenSteps,
  flowInEnvironment,
  flowPhases,
  scenarios,
  stepComponents,
  type Flow,
  type FilterContext,
} from '@domain-map/core';
import { useFilterContext } from '../app/filters.ts';
import { useModel } from '../app/dataset.tsx';
import { useHref } from '../components/links.tsx';
import { count } from '../components/count.ts';
import { FilteredNote, PageTitle } from '../components/Hint.tsx';

export function FlowsView() {
  const { model } = useModel();
  const href = useHref();
  const context = useFilterContext();
  const all = [...model.flows.values()];
  // In an environment, the flows that exist there, each counted as it runs there.
  const environmentId = context.filter.environmentId;
  const flows = all.filter((flow) => existsIn(flow, environmentId) && flowFits(flow, context));
  const options = environmentId === undefined ? {} : { environmentId };
  return (
    <section aria-labelledby="flows-title">
      <header className="view-header">
        <PageTitle
          id="flows-title"
          hint="Business scenarios, step by step: what the system supports, not recorded executions."
        >
          Flows
        </PageTitle>
      </header>
      {flows.length < all.length && (
        <FilteredNote shown={flows.length} total={all.length} noun="flows">
          Flows with a step on a component that matches the filters.
        </FilteredNote>
      )}
      {flows.length === 0 ? (
        <p className="empty">{all.length === 0 ? 'No flows' : 'No matches'}</p>
      ) : (
        <ul className="flow-list">
          {flows.map((flow) => (
            <li key={flow.id} className="card">
              <h2>
                <a href={href(['flow', flow.id])}>{flow.name}</a>
              </h2>
              {flow.description && <p>{flow.description}</p>}
              {flowPhases(flow) && (
                <p>
                  <span className="muted">Phases:</span>{' '}
                  {flowPhases(flow)
                    ?.phases.map((phase) => phase.name)
                    .join(' › ')}
                </p>
              )}
              <p className="muted">
                {flow.trigger ? `Starts when: ${flow.trigger} ` : ''}
                {count(
                  flattenSteps(flowInEnvironment(flow, environmentId).steps).length,
                  'step',
                )}{' '}
                {waysText(scenarios(model, flow, options).length)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function waysText(ways: number): string {
  // The ways are counted up to the limit of scenarios().
  if (ways >= 64) return ' · 64+ ways';
  return ways > 1 ? ` · ${ways} ways` : '';
}

/** A flow stays when the component criteria are not set, or one of its steps meets them. */
function flowFits(flow: Flow, context: FilterContext): boolean {
  const { domainIds, kinds, technologies, coverage } = context.filter;
  const criteria = [domainIds, kinds, technologies, coverage].some((list) => list && list.length);
  if (!criteria) return true;
  return flattenSteps(flow.steps).some(({ step }) =>
    stepComponents(context.model, step).some((id) => componentFits(id, context)),
  );
}
