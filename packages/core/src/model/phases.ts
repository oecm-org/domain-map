import type { Flow } from '@domain-map/schema';
import { extensionsOf } from '../extensions.ts';
import { flattenSteps } from './flows.ts';
import type { StepKey } from './steps.ts';

/**
 * A named stage of a flow's story, from the trial extension `x-phases` of a flow. A phase starts
 * with a step of the flow and lasts until the next phase starts.
 */
export interface FlowPhase {
  id: string;
  name: string;
  description?: string;
  startStepId: string;
}

/** Something wrong with the phases of a flow; the phases are not shown while any is found. */
export interface PhaseProblem {
  code: 'invalid-phase' | 'unknown-phase-step' | 'phase-order';
  /** The entry of `x-phases` it is about, or none for the list as a whole. */
  index?: number;
  /** The property of the entry it is about. */
  property?: string;
  message: string;
}

export interface FlowPhases {
  phases: readonly FlowPhase[];
  /**
   * The index of the phase a step belongs to: the last phase that starts at or before it in
   * reading order, branches and failure paths included. A step of a subflow belongs to the phase
   * of the subflow step it runs in.
   */
  phaseOf(key: StepKey): number | undefined;
}

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Reads the phases of a flow and lists what is wrong with them. */
export function checkPhases(flow: Flow): { phases: FlowPhase[]; problems: PhaseProblem[] } {
  const value = extensionsOf(flow)['x-phases'];
  const phases: FlowPhase[] = [];
  const problems: PhaseProblem[] = [];
  if (value === undefined) return { phases, problems };
  if (!Array.isArray(value)) {
    problems.push({
      code: 'invalid-phase',
      message: `x-phases of flow '${flow.id}' must be a list of phases`,
    });
    return { phases, problems };
  }

  const ids = new Set<string>();
  value.forEach((item: unknown, index) => {
    const problem = (message: string, property?: string) =>
      problems.push({ code: 'invalid-phase', index, ...(property ? { property } : {}), message });
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      problem(`phase ${index + 1} of flow '${flow.id}' must be an object`);
      return;
    }
    const { id, name, description, startStepId, ...rest } = item as Record<string, unknown>;
    if (typeof id !== 'string' || !ID.test(id)) {
      problem('a phase needs an id in lowercase letters, digits and hyphens', 'id');
      return;
    }
    if (ids.has(id)) {
      problem(`phase ID '${id}' is used more than once in flow '${flow.id}'`, 'id');
      return;
    }
    ids.add(id);
    const unknown = Object.keys(rest)[0];
    if (unknown !== undefined) problem(`a phase has no property '${unknown}'`, unknown);
    else if (typeof name !== 'string' || name.trim() === '')
      problem(`phase '${id}' needs a name`, 'name');
    else if (description !== undefined && typeof description !== 'string')
      problem(`the description of phase '${id}' must be text`, 'description');
    else if (typeof startStepId !== 'string')
      problem(`phase '${id}' needs a startStepId`, 'startStepId');
    else phases.push({ id, name, ...(description ? { description } : {}), startStepId });
  });
  if (problems.length > 0) return { phases: [], problems };

  // Only whole phases are placed among the steps.
  const order = new Map(flattenSteps(flow.steps).map((entry, index) => [entry.step.id, index]));
  let last: number | undefined;
  phases.forEach((phase, index) => {
    const at = order.get(phase.startStepId);
    const problem = (code: PhaseProblem['code'], message: string) =>
      problems.push({ code, index, property: 'startStepId', message });
    if (at === undefined) {
      problem(
        'unknown-phase-step',
        `phase '${phase.id}' starts with step '${phase.startStepId}', which flow '${flow.id}' does not have`,
      );
      return;
    }
    if (last === undefined && at !== 0)
      problem('phase-order', `the first phase must start with the first step of flow '${flow.id}'`);
    else if (last !== undefined && at <= last)
      problem(
        'phase-order',
        `phase '${phase.id}' must start after the phase before it, in the order the steps are written`,
      );
    last = at;
  });
  return { phases, problems };
}

const known = new WeakMap<Flow, FlowPhases | null>();

/** The phases of a flow, or undefined when it has none or they have problems. */
export function flowPhases(flow: Flow): FlowPhases | undefined {
  const cached = known.get(flow);
  if (cached !== undefined) return cached ?? undefined;
  const { phases, problems } = checkPhases(flow);
  let result: FlowPhases | null = null;
  if (phases.length > 0 && problems.length === 0) {
    const starts = new Map(phases.map((phase, index) => [phase.startStepId, index]));
    const byStep = new Map<string, number>();
    let current = 0;
    for (const { step } of flattenSteps(flow.steps)) {
      current = starts.get(step.id) ?? current;
      byStep.set(step.id, current);
    }
    result = { phases, phaseOf: (key) => byStep.get(key.split('.')[0] ?? '') };
  }
  known.set(flow, result);
  return result ?? undefined;
}
