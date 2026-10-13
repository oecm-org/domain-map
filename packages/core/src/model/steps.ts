import type { Flow, Step } from '@domain-map/schema';
import { flattenSteps } from './flows.ts';
import type { DatasetModel } from './model.ts';

// Step keys are kept apart from the walks, so that the viewer's first view needs no more than
// these few lines to find a step.

/**
 * Where a step sits in a flow whose subflows are walked inline. A step of the flow itself is
 * keyed by its ID; a step inside a subflow by the subflow step and its own ID, joined by a dot
 * ("book-entry.write-entry"). IDs are kebab-case, so the dot never appears inside one.
 */
export type StepKey = string;

const KEY_SEPARATOR = '.';

export function stepKey(subflowSteps: readonly string[], stepId: string): StepKey {
  return [...subflowSteps, stepId].join(KEY_SEPARATOR);
}

/** A step found by its key, with the flow it belongs to and the flows on the way there. */
export interface FoundStep {
  step: Step;
  flow: Flow;
  /** IDs of the flows from the given flow to the one the step belongs to. */
  flowPath: readonly string[];
}

/**
 * Resolves a step key against a flow. The whole key is tried as a step ID first, so datasets
 * whose IDs break the naming rules still resolve; then the key is followed into subflows.
 */
export function findStep(model: DatasetModel, flow: Flow, key: StepKey): FoundStep | undefined {
  const resolve = (current: Flow, rest: string, flowPath: string[]): FoundStep | undefined => {
    const direct = stepsOf(current).find((step) => step.id === rest);
    if (direct) return { step: direct, flow: current, flowPath };
    const separator = rest.indexOf(KEY_SEPARATOR);
    if (separator < 0) return undefined;
    const call = stepsOf(current).find((step) => step.id === rest.slice(0, separator));
    if (!call || call.type !== 'subflow') return undefined;
    const sub = model.flows.get(call.flowId);
    if (!sub || flowPath.includes(sub.id)) return undefined;
    return resolve(sub, rest.slice(separator + 1), [...flowPath, sub.id]);
  };
  return resolve(flow, key, [flow.id]);
}

function stepsOf(flow: Flow): Step[] {
  return flattenSteps(flow.steps).map((entry) => entry.step);
}
