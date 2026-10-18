import { flattenSteps, flowPhases, scenarios } from '@domain-map/core';
import { useModel } from '../app/dataset.tsx';
import { useHref } from '../components/links.tsx';

export function FlowsView() {
  const { model } = useModel();
  const href = useHref();
  const flows = [...model.flows.values()];
  return (
    <section aria-labelledby="flows-title">
      <header className="view-header">
        <h1 id="flows-title">Flows</h1>
        <p className="lead">
          Business scenarios, step by step. Flows describe supported scenarios, not recorded
          executions.
        </p>
      </header>
      {flows.length === 0 ? (
        <p className="empty">This dataset has no flows.</p>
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
                {flattenSteps(flow.steps).length} steps
                {waysText(scenarios(model, flow).length)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function waysText(count: number): string {
  // The ways are counted up to the limit of scenarios().
  if (count >= 64) return ', 64 or more ways through it';
  return count > 1 ? `, ${count} ways through it` : '';
}
