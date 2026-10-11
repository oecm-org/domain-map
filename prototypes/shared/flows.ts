import type { Flow, Step } from '@domain-map/core';
import { model } from './data.ts';
import * as logic from './flowlogic.ts';

export type { Decision, Scenario, StepFacts, Walk, WalkEntry } from './flowlogic.ts';
export { readingOrder } from './flowlogic.ts';

/** The flows of the demo dataset, bound to its model for the prototypes. */
export const flows: Flow[] = [...model.flows.values()];

export const flowName = (id: string) => logic.flowName(model, id);
export const stepFacts = (step: Step, actor?: string) => logic.stepFacts(model, step, actor);
export const walk = (flow: Flow, picks?: Readonly<Record<string, number>>) =>
  logic.walk(model, flow, picks);
export const scenarios = (flow: Flow) => logic.scenarios(model, flow);
