import {
  flattenSteps,
  flowPhases,
  NO_DOMAIN_PAGE,
  type DatasetModel,
  type Flow,
} from '@domain-map/core';
import { useModel } from '../app/dataset.tsx';
import { buildHash, useRoute } from '../app/router.ts';
import { pageHref, useSite } from './site.ts';

/** How many flows and domains a task lists before it sums up the rest. */
const TASK_ITEMS = 4;

/**
 * Three ways into a dataset for someone who does not know the system yet: follow a business
 * process, understand one part of the system, or explore the whole architecture.
 */
export function StartHere() {
  const { model } = useModel();
  const site = useSite();
  const route = useRoute();
  const flows = mainFlows(model);
  const domains = (site.page('section/architecture')?.children ?? []).flatMap((key) => {
    const page = site.page(key);
    return page?.kind === 'domain' && page.key !== NO_DOMAIN_PAGE ? [page] : [];
  });
  const hash = (path: string[]) => buildHash(path, route.params);

  return (
    <section className="hub-start" aria-labelledby="hub-start-title">
      <h2 id="hub-start-title">Where to start</h2>
      <div className="hub-tasks">
        <article className="hub-task" aria-labelledby="hub-task-flows">
          <h3 id="hub-task-flows">Follow a business process</h3>
          <p>What happens, step by step and in business terms, and which components take part.</p>
          {flows.length === 0 ? (
            <p className="muted">The dataset records no flows.</p>
          ) : (
            <ul>
              {flows.slice(0, TASK_ITEMS).map((flow) => (
                <li key={flow.id}>
                  <a href={hash(['flow', flow.id])}>{flow.name}</a>{' '}
                  <span className="hub-task-note">{flowSize(flow)}</span>
                </li>
              ))}
            </ul>
          )}
          {model.flows.size > 0 && (
            <a className="hub-task-more" href={hash(['flows'])}>
              {model.flows.size === 1 ? 'The flows page →' : `All ${model.flows.size} flows →`}
            </a>
          )}
        </article>
        <article className="hub-task" aria-labelledby="hub-task-domains">
          <h3 id="hub-task-domains">Understand one part of the system</h3>
          <p>
            Start from a domain: what it is about, its components, what it depends on and the flows
            it takes part in.
          </p>
          {domains.length === 0 ? (
            <p className="muted">The dataset groups no components into domains.</p>
          ) : (
            <ul>
              {domains.slice(0, TASK_ITEMS).map((page) => (
                <li key={page.key}>
                  <a href={pageHref(page, model, route.params)}>{page.title}</a>{' '}
                  <span className="hub-task-note">{componentCount(model, page.id)}</span>
                </li>
              ))}
            </ul>
          )}
          {domains.length > TASK_ITEMS && (
            <a className="hub-task-more" href={hash([])}>
              and {domains.length - TASK_ITEMS} more on the map →
            </a>
          )}
        </article>
        <article className="hub-task" aria-labelledby="hub-task-map">
          <h3 id="hub-task-map">Explore the architecture</h3>
          <p>
            Every component on one map, grouped by domain; zoom in from the domains down to the
            operations. The board below shows where each part leads.
          </p>
          <a className="hub-task-more" href={hash([])}>
            Open the map →
          </a>
        </article>
      </div>
    </section>
  );
}

/** The flows that tell a scenario of their own, before those that only run inside others. */
function mainFlows(model: DatasetModel): Flow[] {
  const called = new Set<string>();
  for (const flow of model.flows.values())
    for (const { step } of flattenSteps(flow.steps))
      if (step.type === 'subflow') called.add(step.flowId);
  const flows = [...model.flows.values()];
  return [
    ...flows.filter((flow) => !called.has(flow.id)),
    ...flows.filter((flow) => called.has(flow.id)),
  ];
}

function flowSize(flow: Flow): string {
  const steps = flattenSteps(flow.steps).length;
  const phases = flowPhases(flow)?.phases.length;
  return phases ? `${phases} phases, ${steps} steps` : `${steps} steps`;
}

/** The components of a domain and of its subdomains. */
function componentCount(model: DatasetModel, domainId: string): string {
  const within = (id: string | undefined): boolean => {
    for (let at = id, depth = 0; at !== undefined && depth < 32; depth += 1) {
      if (at === domainId) return true;
      at = model.domains.get(at)?.parentId;
    }
    return false;
  };
  let count = 0;
  for (const component of model.components.values()) if (within(component.domainId)) count += 1;
  return count === 1 ? '1 component' : `${count} components`;
}
