import type { Flow, Step } from '@domain-map/schema';
import { flattenSteps } from './flows.ts';
import type { DatasetModel } from './model.ts';

/** Where an element says it exists: in only some environments, or in all but some. */
export interface Presence {
  environmentIds?: readonly string[];
  exceptEnvironmentIds?: readonly string[];
}

/**
 * Whether an element exists in an environment. Every element exists in every environment unless
 * it says otherwise; with no environment chosen, everything exists.
 */
export function existsIn(element: Presence, environmentId: string | undefined): boolean {
  if (environmentId === undefined) return true;
  if (element.environmentIds?.length) return element.environmentIds.includes(environmentId);
  if (element.exceptEnvironmentIds?.length)
    return !element.exceptEnvironmentIds.includes(environmentId);
  return true;
}

/** The environments of the dataset an element exists in, by ID, in dataset order. */
export function environmentsOf(model: DatasetModel, element: Presence): string[] {
  return [...model.environments.keys()].filter((id) => existsIn(element, id));
}

/** Whether an element exists in only some of the environments of the dataset. */
export function inSomeEnvironments(model: DatasetModel, element: Presence): boolean {
  return environmentsOf(model, element).length < model.environments.size;
}

/**
 * A flow as it runs in an environment: without the steps that do not exist there, in its
 * branches and failure paths too. A parallel branch left without steps goes, and so does a
 * failure path. A phase whose first step goes starts with its next step left, and goes when none
 * is left. With no environment chosen, the flow as it is.
 */
export function flowInEnvironment(flow: Flow, environmentId: string | undefined): Flow {
  if (environmentId === undefined) return flow;
  const shown: Flow = { ...flow, steps: stepsIn(flow.steps, environmentId) as Flow['steps'] };
  if (!flow.phases) return shown;
  const [first, ...rest] = phasesIn(flow, shown.steps);
  if (first) shown.phases = [first, ...rest];
  else delete shown.phases;
  return shown;
}

function phasesIn(flow: Flow, steps: Flow['steps']): NonNullable<Flow['phases']>[number][] {
  const order = flattenSteps(flow.steps).map((entry) => entry.step.id);
  const left = new Set(flattenSteps(steps).map((entry) => entry.step.id));
  const phases = flow.phases ?? [];
  const starts = phases.map((phase) => order.indexOf(phase.startStepId));
  return phases.flatMap((phase, index) => {
    const start = starts[index] ?? -1;
    // A phase that names no step of the flow stays, for the check of the phases to report.
    if (start < 0 || left.has(phase.startStepId)) return [phase];
    const next = starts.slice(index + 1).find((at) => at > start) ?? order.length;
    const first = order.slice(start, next).find((id) => left.has(id));
    return first === undefined ? [] : [{ ...phase, startStepId: first }];
  });
}

function stepsIn(steps: readonly Step[], environmentId: string): Step[] {
  return steps
    .filter((step) => existsIn(step, environmentId))
    .map((step): Step => {
      switch (step.type) {
        case 'choice':
          return {
            ...step,
            branches: step.branches.map((branch) => ({
              ...branch,
              steps: stepsIn(branch.steps, environmentId),
            })) as typeof step.branches,
          };
        case 'parallel': {
          const branches = step.branches
            .map((branch) => ({ ...branch, steps: stepsIn(branch.steps, environmentId) }))
            .filter((branch) => branch.steps.length > 0);
          return { ...step, branches: branches as typeof step.branches };
        }
        case 'interaction':
        case 'action':
        case 'wait': {
          if (!step.onFailure) return step;
          const failure = stepsIn(step.onFailure.steps, environmentId);
          const { onFailure, ...rest } = step;
          return failure.length > 0
            ? { ...rest, onFailure: { ...onFailure, steps: failure as typeof onFailure.steps } }
            : rest;
        }
        default:
          return step;
      }
    });
}
