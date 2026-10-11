import type { Step } from '@domain-map/schema';
import { joinPointer } from './pointer.ts';

/** Visits every step of a flow, including steps in branches and failure paths. */
export function walkSteps(
  steps: readonly Step[],
  path: string,
  visit: (step: Step, path: string) => void,
): void {
  steps.forEach((step, index) => {
    const stepPath = joinPointer(path, index);
    visit(step, stepPath);
    if (step.type === 'choice' || step.type === 'parallel') {
      step.branches.forEach((branch, branchIndex) =>
        walkSteps(branch.steps, joinPointer(stepPath, 'branches', branchIndex, 'steps'), visit),
      );
    }
    if ('onFailure' in step && step.onFailure) {
      walkSteps(step.onFailure.steps, joinPointer(stepPath, 'onFailure', 'steps'), visit);
    }
  });
}
