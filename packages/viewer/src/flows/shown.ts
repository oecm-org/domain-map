import { findStep, type DatasetModel, type Flow, type StepKey } from '@domain-map/core';

/**
 * The step a chart that draws subflows as one step shows for a key: a step inside a subflow
 * shows on its subflow step.
 */
export function shownStep(
  model: DatasetModel,
  flow: Flow,
  key: StepKey | undefined,
): string | undefined {
  if (key === undefined || !key.includes('.')) return key;
  const found = findStep(model, flow, key);
  return found && found.flow === flow ? key : key.slice(0, key.indexOf('.'));
}
