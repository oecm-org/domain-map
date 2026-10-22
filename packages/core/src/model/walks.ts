import type { DocTarget, Flow, Step } from '@domain-map/schema';
import { existsIn } from './environments.ts';
import { flattenSteps } from './flows.ts';
import type { DatasetModel } from './model.ts';
import { stepKey, type StepKey } from './steps.ts';

/** Everything a flow view shows about one step, in plain terms. */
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
  /** For an interaction: how it talks, such as request-response or publish-subscribe. */
  pattern?: string;
  /** A request that waits for its answer, as opposed to a message sent on. */
  synchronous: boolean;
  response: boolean;
  /** The documented operations or messages the interaction uses. */
  targets: readonly DocTarget[];
  /** For an interaction step: the interaction it uses. */
  interactionId?: string;
  /** Processing continues asynchronously after this step. */
  async: boolean;
  retry?: string;
  timeout?: string;
  failure?: string;
  outcome?: 'success' | 'failure' | 'cancelled';
  subflowId?: string;
  /** Branch conditions of a choice, or branch names of a parallel step. */
  branches?: string[];
  /** Where the step happens, when not in every environment. */
  environmentIds?: readonly string[];
  exceptEnvironmentIds?: readonly string[];
}

const SYNCHRONOUS = new Set(['request-response', 'polling']);

/** Describes one step. `actor` is who waits, for a wait step: the sender of the last request. */
export function stepFacts(model: DatasetModel, step: Step, actor?: string): StepFacts {
  const base = {
    id: step.id,
    type: step.type,
    synchronous: false,
    response: false,
    targets: [] as readonly DocTarget[],
    async: 'asyncBoundary' in step && step.asyncBoundary === true,
    ...(step.description ? { description: step.description } : {}),
    ...(step.environmentIds ? { environmentIds: step.environmentIds } : {}),
    ...(step.exceptEnvironmentIds ? { exceptEnvironmentIds: step.exceptEnvironmentIds } : {}),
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
        ...(interaction ? { protocol: interaction.protocol, pattern: interaction.pattern } : {}),
        synchronous: interaction ? SYNCHRONOUS.has(interaction.pattern) : false,
        response,
        targets: interaction?.targets ?? [],
        interactionId: step.interactionId,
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
        branches: step.branches.map((branch, index) => branchName(branch, index)),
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
                label(step.onFailure.description) ??
                (step.timeout ? `Nothing arrives within ${step.timeout}` : 'Nothing arrives'),
            }
          : {}),
      };
    case 'subflow':
      return {
        ...base,
        title: `Runs “${model.flows.get(step.flowId)?.name ?? step.flowId}”`,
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

function branchName(branch: { name?: string }, index: number): string {
  return branch.name ?? `Branch ${index + 1}`;
}

function label(text: string | undefined): string | undefined {
  const trimmed = text?.trim().replace(/\.$/, '');
  return trimmed ? trimmed : undefined;
}

function firstSentence(text: string): string {
  const sentence = text.split(/(?<=\.)\s/)[0] ?? text;
  return sentence.replace(/\.$/, '');
}

/** A point where a walk can go more than one way: a choice, or a step with a failure path. */
export interface Decision {
  key: StepKey;
  stepId: string;
  kind: 'choice' | 'failure';
  title: string;
  options: string[];
  chosen: number;
  /** The option a walk takes when nobody chose. */
  usual: number;
}

/** One step on a walk through a flow. */
export interface WalkEntry {
  key: StepKey;
  step: Step;
  facts: StepFacts;
  /** The branch conditions and failure descriptions taken to get here, outermost first. */
  path: string[];
  /** The name of the parallel branch the step runs in, if any. */
  parallel?: string;
  /** Names of the subflows the step runs inside, outermost first. */
  within: string[];
  /** IDs of the flows from the walked flow to the one the step belongs to. */
  flowPath: readonly string[];
}

export interface Walk {
  entries: WalkEntry[];
  decisions: Decision[];
}

/** The option chosen at each decision, by the decision's step key. */
export type Picks = Readonly<Record<StepKey, number>>;

interface WalkContext {
  path: string[];
  parallel?: string;
  within: string[];
  flows: string[];
  /** Keys of the subflow steps the walk is inside. */
  prefix: string[];
}

/** How a walk goes beyond the picks. */
export interface WalkOptions {
  /** Leaves out the steps, and the subflows, that do not exist in this environment. */
  environmentId?: string;
}

/**
 * Follows one way through a flow: the chosen branch at each choice, and the failure path where
 * it was chosen. Subflows are walked inline. Without a pick, a choice takes the branch that ends
 * well and does the most, and a step with a failure path succeeds. In an environment, the steps
 * that do not exist there are left out.
 */
export function walk(
  model: DatasetModel,
  flow: Flow,
  picks: Picks = {},
  options: WalkOptions = {},
): Walk {
  const { environmentId } = options;
  const entries: WalkEntry[] = [];
  const decisions: Decision[] = [];
  let actor: string | undefined;
  // Picks come from addresses, so anything but a non-negative whole number is ignored.
  const pick = (key: StepKey): number | undefined => {
    const value = Object.hasOwn(picks, key) ? picks[key] : undefined;
    return value !== undefined && Number.isInteger(value) && value >= 0 ? value : undefined;
  };
  const add = (step: Step, context: WalkContext) => {
    const facts = stepFacts(model, step, actor);
    // Whoever sent the last request is the one that waits; an answer changes nothing.
    if (facts.from && !facts.response) actor = facts.from;
    if (step.type === 'action') actor = step.componentId;
    const entry: WalkEntry = {
      key: stepKey(context.prefix, step.id),
      step,
      facts,
      path: context.path,
      within: context.within,
      flowPath: context.flows,
    };
    if (context.parallel) entry.parallel = context.parallel;
    entries.push(entry);
    return entry;
  };
  /** Returns true when the walk reached an end step of the flow it is in. */
  const go = (steps: readonly Step[], context: WalkContext): boolean => {
    for (const step of steps) {
      if (!existsIn(step, environmentId)) continue;
      if (step.type === 'choice') {
        const { key, facts } = add(step, context);
        const usual = bestBranch(step);
        const chosen = Math.min(pick(key) ?? usual, step.branches.length - 1);
        decisions.push({
          key,
          stepId: step.id,
          kind: 'choice',
          title: facts.title,
          options: step.branches.map((branch) => branch.condition),
          chosen,
          usual,
        });
        const branch = step.branches[chosen];
        if (branch && go(branch.steps, { ...context, path: [...context.path, branch.condition] }))
          return true;
        continue;
      }
      if (step.type === 'parallel') {
        add(step, context);
        step.branches.forEach((branch, index) =>
          go(branch.steps, { ...context, parallel: branchName(branch, index) }),
        );
        continue;
      }
      const { key, facts } = add(step, context);
      if (step.type === 'subflow') {
        const sub = model.flows.get(step.flowId);
        if (sub && !context.flows.includes(sub.id) && existsIn(sub, environmentId))
          go(sub.steps, {
            ...context,
            within: [...context.within, sub.name],
            flows: [...context.flows, sub.id],
            prefix: [...context.prefix, step.id],
          });
        continue;
      }
      if ('onFailure' in step && step.onFailure) {
        const failure = facts.failure ?? 'It fails';
        const chosen = Math.min(pick(key) ?? 0, 1);
        decisions.push({
          key,
          stepId: step.id,
          kind: 'failure',
          title: facts.title,
          options: [step.type === 'wait' ? 'It arrives in time' : 'It succeeds', failure],
          chosen,
          usual: 0,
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
  go(flow.steps, { path: [], within: [], flows: [flow.id], prefix: [] });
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

/** One distinct way through a flow, with the picks that lead there and a name. */
export interface Scenario {
  name: string;
  picks: Record<StepKey, number>;
  walk: Walk;
}

export interface ScenarioOptions extends WalkOptions {
  /** At most this many ways are listed; combinations grow quickly. Default 64. */
  limit?: number;
}

/** Every distinct way through a flow, the way a walk takes without picks first. */
export function scenarios(
  model: DatasetModel,
  flow: Flow,
  options: ScenarioOptions = {},
): Scenario[] {
  const limit = options.limit ?? 64;
  const found: Scenario[] = [];
  const explore = (picks: Record<StepKey, number>) => {
    if (found.length >= limit) return;
    const current = walk(model, flow, picks, options);
    const open = current.decisions.find((decision) => !Object.hasOwn(picks, decision.key));
    if (!open) {
      const labels = current.decisions
        .filter((decision) => decision.kind === 'choice' || decision.chosen === 1)
        .map((decision) => decision.options[decision.chosen] ?? '');
      found.push({ name: labels.join(' · ') || 'The usual way', picks, walk: current });
      return;
    }
    open.options.forEach((_, index) => explore({ ...picks, [open.key]: index }));
  };
  explore({});
  const usual = signature(walk(model, flow, {}, options));
  return found.sort(
    (a, b) => Number(signature(b.walk) === usual) - Number(signature(a.walk) === usual),
  );
}

function signature(value: Walk): string {
  return value.entries.map((entry) => entry.key).join(' ');
}

/**
 * Picks that lead a walk through the step with the given key, keeping the preferred picks where
 * they allow it. Undefined when no way through the flow reaches the step.
 */
export function picksTo(
  model: DatasetModel,
  flow: Flow,
  key: StepKey,
  preferred: Picks = {},
  options: WalkOptions = {},
): Record<StepKey, number> | undefined {
  const reaches = (value: Walk) => value.entries.some((entry) => entry.key === key);
  if (reaches(walk(model, flow, preferred, options))) return { ...preferred };
  let best: { picks: Record<StepKey, number>; kept: number } | undefined;
  for (const scenario of scenarios(model, flow, { ...options, limit: 256 })) {
    if (!reaches(scenario.walk)) continue;
    const kept = scenario.walk.decisions.filter(
      (decision) => preferred[decision.key] === decision.chosen,
    ).length;
    if (!best || kept > best.kept) best = { picks: scenario.picks, kept };
  }
  return best?.picks;
}
