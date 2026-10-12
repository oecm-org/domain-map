// Flow logic that works on any model, so the LikeC4 exporter can use it outside the browser.
import { flattenSteps, type DatasetModel, type Flow, type Step } from '@domain-map/core';
import { targetText } from './facts.ts';

export function flowName(model: DatasetModel, id: string): string {
  return model.flows.get(id)?.name ?? id;
}

/** Everything the prototypes show about one step, in plain terms. */
export interface StepFacts {
  id: string;
  type: Step['type'];
  /** A short name for the step: the interaction's name, or what happens. */
  title: string;
  description?: string;
  /** For an interaction: who sends and who receives; a response leg is already turned around. */
  from?: string;
  to?: string;
  /** For an action or a wait: the component doing it. */
  actor?: string;
  protocol?: string;
  /** A request that waits for its answer, as opposed to a message sent on. */
  synchronous: boolean;
  response: boolean;
  /** Documented operations the interaction uses, such as "createCharge · Payment provider API". */
  operations: string[];
  /** Processing continues asynchronously after this step. */
  async: boolean;
  retry?: string;
  timeout?: string;
  failure?: string;
  outcome?: 'success' | 'failure' | 'cancelled';
  subflowId?: string;
  /** Branch conditions of a choice, or branch names of a parallel step. */
  branches?: string[];
}

const SYNCHRONOUS = new Set(['request-response', 'polling']);

export function stepFacts(model: DatasetModel, step: Step, actor?: string): StepFacts {
  const base = {
    id: step.id,
    type: step.type,
    synchronous: false,
    response: false,
    operations: [] as string[],
    async: 'asyncBoundary' in step && step.asyncBoundary === true,
    ...(step.description ? { description: step.description } : {}),
  };
  switch (step.type) {
    case 'interaction': {
      const interaction = model.interactions.get(step.interactionId);
      const response = step.leg === 'response';
      const source = interaction?.sourceId;
      const target = interaction?.targetId;
      const name = interaction?.name ?? step.interactionId;
      return {
        ...base,
        title: response ? `Answer: ${name}` : name,
        ...(source && target
          ? response
            ? { from: target, to: source }
            : { from: source, to: target }
          : {}),
        ...(interaction ? { protocol: interaction.protocol } : {}),
        synchronous: interaction ? SYNCHRONOUS.has(interaction.pattern) : false,
        response,
        operations: (interaction?.targets ?? []).map((item) => targetText(model, item)),
        ...retryAndFailure(step),
      };
    }
    case 'action':
      return {
        ...base,
        title: firstSentence(step.description),
        actor: step.componentId,
        ...retryAndFailure(step),
      };
    case 'choice':
      return {
        ...base,
        title: step.description ? firstSentence(step.description) : 'Decision',
        branches: step.branches.map((branch) => branch.condition),
      };
    case 'parallel':
      return {
        ...base,
        title: step.description ? firstSentence(step.description) : 'At the same time',
        branches: step.branches.map((branch, index) => branch.name ?? `Branch ${index + 1}`),
      };
    case 'wait':
      return {
        ...base,
        title: firstSentence(step.description),
        ...(actor ? { actor } : {}),
        ...(step.timeout ? { timeout: step.timeout } : {}),
        ...(step.onFailure
          ? {
              failure:
                label(step.onFailure.description) ?? `Nothing arrives within ${step.timeout}`,
            }
          : {}),
      };
    case 'subflow':
      return {
        ...base,
        title: `Runs “${flowName(model, step.flowId)}”`,
        subflowId: step.flowId,
      };
    case 'end':
      return {
        ...base,
        title:
          step.outcome === 'success'
            ? 'Ends successfully'
            : step.outcome === 'failure'
              ? 'Ends in failure'
              : 'Cancelled',
        outcome: step.outcome,
      };
  }
}

function retryAndFailure(step: Extract<Step, { type: 'interaction' | 'action' }>) {
  const retry = step.retry
    ? [
        step.retry.maxAttempts ? `up to ${step.retry.maxAttempts} attempts` : 'retried',
        step.retry.backoff,
      ]
        .filter(Boolean)
        .join(', ')
    : undefined;
  return {
    ...(retry ? { retry } : {}),
    ...(step.onFailure ? { failure: label(step.onFailure.description) ?? 'It fails' } : {}),
  };
}

function label(text: string | undefined): string | undefined {
  return text?.trim().replace(/\.$/, '');
}

function firstSentence(text: string): string {
  const sentence = text.split(/(?<=\.)\s/)[0] ?? text;
  return sentence.replace(/\.$/, '');
}

/** The steps in reading order, branches and failure paths included, numbered from 1. */
export function readingOrder(flow: Flow): { step: Step; depth: number; context?: string }[] {
  return flattenSteps(flow.steps);
}

/** A point where the flow can go more than one way. */
export interface Decision {
  stepId: string;
  title: string;
  options: string[];
  chosen: number;
}

/** One step on a walk through the flow. */
export interface WalkEntry {
  key: string;
  step: Step;
  facts: StepFacts;
  /** The branches taken to get here, outermost first. */
  path: string[];
  /** The name of the parallel branch the step runs in, if any. */
  parallel?: string;
  /** Names of the subflows the step runs inside, outermost first. */
  within: string[];
}

export interface Walk {
  entries: WalkEntry[];
  decisions: Decision[];
}

interface WalkContext {
  path: string[];
  parallel?: string;
  within: string[];
  flows: string[];
}

/**
 * Follows one way through the flow: the chosen branch at each choice, and the failure path
 * where it was chosen. Subflows are walked inline. Without a pick, a choice takes the branch
 * that ends well and does the most, and a step with a failure path succeeds.
 */
export function walk(
  model: DatasetModel,
  flow: Flow,
  picks: Readonly<Record<string, number>> = {},
): Walk {
  const entries: WalkEntry[] = [];
  const decisions: Decision[] = [];
  let actor: string | undefined;
  const add = (step: Step, context: WalkContext) => {
    const facts = stepFacts(model, step, actor);
    // Whoever sent the last request is the one that waits; an answer changes nothing.
    if (facts.from && !facts.response) actor = facts.from;
    if (facts.actor && step.type === 'action') actor = facts.actor;
    entries.push({
      key: `${context.flows.join('/')}/${step.id}`,
      step,
      facts,
      path: context.path,
      ...(context.parallel ? { parallel: context.parallel } : {}),
      within: context.within,
    });
    return facts;
  };
  /** Returns true when the walk reached an end step of the flow it is in. */
  const go = (steps: readonly Step[], context: WalkContext): boolean => {
    for (const step of steps) {
      if (step.type === 'choice') {
        const facts = add(step, context);
        const chosen = Math.min(picks[step.id] ?? bestBranch(step), step.branches.length - 1);
        decisions.push({
          stepId: step.id,
          title: facts.title,
          options: step.branches.map((branch) => branch.condition),
          chosen,
        });
        const branch = step.branches[chosen];
        if (branch && go(branch.steps, { ...context, path: [...context.path, branch.condition] }))
          return true;
        continue;
      }
      if (step.type === 'parallel') {
        add(step, context);
        step.branches.forEach((branch, index) =>
          go(branch.steps, { ...context, parallel: branch.name ?? `Branch ${index + 1}` }),
        );
        continue;
      }
      const facts = add(step, context);
      if (step.type === 'subflow') {
        const sub = model.flows.get(step.flowId);
        if (sub && !context.flows.includes(sub.id))
          go(sub.steps, {
            ...context,
            within: [...context.within, sub.name],
            flows: [...context.flows, sub.id],
          });
        continue;
      }
      if ('onFailure' in step && step.onFailure) {
        const failure = facts.failure ?? 'It fails';
        const chosen = Math.min(picks[step.id] ?? 0, 1);
        decisions.push({
          stepId: step.id,
          title: facts.title,
          options: [step.type === 'wait' ? 'It arrives in time' : 'It succeeds', failure],
          chosen,
        });
        if (
          chosen === 1 &&
          go(step.onFailure.steps, { ...context, path: [...context.path, failure] })
        )
          return true;
      }
      if (step.type === 'end') return true;
    }
    return false;
  };
  go(flow.steps, { path: [], within: [], flows: [flow.id] });
  return { entries, decisions };
}

/** The branch a walk takes when nobody chose: the one that ends well and does the most. */
function bestBranch(step: Extract<Step, { type: 'choice' }>): number {
  let best = 0;
  let bestScore = -1;
  step.branches.forEach((branch, index) => {
    const score = (endsWell(branch.steps) ? 1000 : 0) + flattenSteps(branch.steps).length;
    if (score > bestScore) {
      best = index;
      bestScore = score;
    }
  });
  return best;
}

function endsWell(steps: readonly Step[]): boolean {
  const last = steps.at(-1);
  if (!last) return true;
  if (last.type === 'end') return last.outcome === 'success';
  if (last.type === 'choice') return last.branches.some((branch) => endsWell(branch.steps));
  return true;
}

/** Every distinct way through the flow, each with the picks that lead there and a name. */
export interface Scenario {
  name: string;
  picks: Record<string, number>;
  walk: Walk;
}

export function scenarios(model: DatasetModel, flow: Flow): Scenario[] {
  const found: Scenario[] = [];
  const explore = (picks: Record<string, number>) => {
    const current = walk(model, flow, picks);
    const open = current.decisions.find((decision) => !(decision.stepId in picks));
    if (!open) {
      const labels = current.decisions
        .filter((decision) => !isFailureChoice(decision) || decision.chosen === 1)
        .map((decision) => decision.options[decision.chosen] ?? '');
      found.push({ name: labels.join(' · ') || 'The usual way', picks, walk: current });
      return;
    }
    open.options.forEach((_, index) => explore({ ...picks, [open.stepId]: index }));
  };
  explore({});
  // The way a walk takes without picks comes first.
  const usual = walk(model, flow)
    .entries.map((entry) => entry.key)
    .join();
  return found.sort(
    (a, b) =>
      Number(b.walk.entries.map((entry) => entry.key).join() === usual) -
      Number(a.walk.entries.map((entry) => entry.key).join() === usual),
  );
}

function isFailureChoice(decision: Decision): boolean {
  return decision.options[0] === 'It succeeds' || decision.options[0] === 'It arrives in time';
}
