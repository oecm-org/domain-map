import type { Flow } from '../view/types.ts';
import { flattenSteps } from './flows.ts';
import type { StepKey } from './steps.ts';

/** A main stage of a flow's story: it starts with a step and lasts until the next one starts. */
export interface FlowPhase {
  id: string;
  name: string;
  description?: string;
  startStepId: string;
}

/** Something wrong with the phases of a flow; the phases are not shown while any is found. */
export interface PhaseProblem {
  code: 'duplicate-id' | 'unknown-phase-step' | 'phase-order';
  /** The phase it is about. */
  index: number;
  /** The property of the phase it is about. */
  property: 'id' | 'startStepId';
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

/**
 * Reads the phases of a flow and lists what the schema cannot check: an ID used twice, a start
 * that is not a step of the flow, and phases out of the order of their steps.
 */
export function checkPhases(flow: Flow): { phases: FlowPhase[]; problems: PhaseProblem[] } {
  const phases: FlowPhase[] = (flow.phases ?? []).map(({ id, name, description, startStepId }) => ({
    id,
    name,
    ...(description ? { description } : {}),
    startStepId,
  }));
  const problems: PhaseProblem[] = [];
  const ids = new Set<string>();
  phases.forEach((phase, index) => {
    if (ids.has(phase.id))
      problems.push({
        code: 'duplicate-id',
        index,
        property: 'id',
        message: `phase ID '${phase.id}' is used more than once in flow '${flow.id}'`,
      });
    ids.add(phase.id);
  });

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

/**
 * The phases of a flow when only some of its steps are left: a phase whose first step went starts
 * with its next step left, and goes when none is left before the next phase.
 */
export function phasesLeft<Phase extends { startStepId: string }>(
  phases: readonly Phase[],
  /** The IDs of all the steps, in reading order. */
  order: readonly string[],
  left: ReadonlySet<string>,
): Phase[] {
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
