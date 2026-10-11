import type { Flow, Step } from '@domain-map/schema';
import type { DatasetModel } from './model.ts';

export interface FlowStepEntry {
  step: Step;
  /** Nesting depth: 0 for top-level steps, more inside branches and failure paths. */
  depth: number;
  /** The branch condition or name, or "If it fails", for the first step of a nested list. */
  context?: string;
}

/** Lists the steps of a flow in reading order, branches and failure paths included. */
export function flattenSteps(steps: readonly Step[], depth = 0): FlowStepEntry[] {
  const entries: FlowStepEntry[] = [];
  for (const step of steps) {
    entries.push({ step, depth });
    if (step.type === 'choice') {
      for (const branch of step.branches)
        entries.push(...nested(branch.steps, depth + 1, branch.condition));
    } else if (step.type === 'parallel') {
      step.branches.forEach((branch, index) =>
        entries.push(...nested(branch.steps, depth + 1, branch.name ?? `Branch ${index + 1}`)),
      );
    }
    if ('onFailure' in step && step.onFailure) {
      entries.push(...nested(step.onFailure.steps, depth + 1, 'If it fails'));
    }
  }
  return entries;
}

function nested(steps: readonly Step[], depth: number, context: string): FlowStepEntry[] {
  const entries = flattenSteps(steps, depth);
  const first = entries[0];
  if (first) first.context = context;
  return entries;
}

/** The components a step touches: both ends of its interaction, or the acting component. */
export function stepComponents(model: DatasetModel, step: Step): string[] {
  if (step.type === 'interaction') {
    const interaction = model.interactions.get(step.interactionId);
    return interaction ? [interaction.sourceId, interaction.targetId] : [];
  }
  return step.type === 'action' ? [step.componentId] : [];
}

/** Flows in which a component takes part, in dataset order. */
export function flowsInvolving(model: DatasetModel, componentId: string): Flow[] {
  return [...model.flows.values()].filter((flow) =>
    flattenSteps(flow.steps).some(({ step }) => stepComponents(model, step).includes(componentId)),
  );
}
