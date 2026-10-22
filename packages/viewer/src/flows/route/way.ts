import {
  picksTo,
  walk,
  type DatasetModel,
  type Flow,
  type Picks,
  type StepKey,
  type Walk,
} from '@domain-map/core';
import type { RendererState } from '../../renderers/state.ts';

/** A step key: step IDs, which never contain "." or "_", joined by "." into subflows. */
const KEY = /^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*)*$/;

/**
 * Reads route.way: the options chosen at decisions, as "<step key>.<option>" joined by "_"
 * ("risk-decision.0_charge-card.1"). Anything else in it is left out.
 */
export function parseWay(text: string | undefined): Picks {
  const picks: Record<StepKey, number> = {};
  for (const part of text?.split('_') ?? []) {
    const dot = part.lastIndexOf('.');
    const key = part.slice(0, dot);
    const option = part.slice(dot + 1);
    if (dot > 0 && KEY.test(key) && /^\d{1,3}$/.test(option)) picks[key] = Number(option);
  }
  return picks;
}

/**
 * Writes route.way for a walk: only the decisions where it goes another way than a walk would
 * by itself, in the order the walk reaches them. Undefined for the usual way.
 */
export function formatWay(value: Walk): string | undefined {
  const parts = value.decisions
    .filter((decision) => decision.chosen !== decision.usual)
    .map((decision) => `${decision.key}.${decision.chosen}`);
  return parts.length > 0 ? parts.join('_') : undefined;
}

interface Known {
  /** By the address's way and the selected step. */
  asked: Map<string, Walk>;
  /** By the way they take, so that one way is always the same walk. */
  taken: Map<string, Walk>;
}

const known = new WeakMap<Flow, Known>();

/**
 * The walk the route shows: the way in the address, or, when the selected step is not on it,
 * the way to that step that keeps most of the address's choices. Walks are kept per flow, as
 * the walkthrough asks for them on every render of the page.
 */
export function routeWalk(
  model: DatasetModel,
  flow: Flow,
  state: RendererState,
  selected: StepKey | undefined,
  environmentId?: string,
): Walk {
  const options = environmentId === undefined ? {} : { environmentId };
  const kept = known.get(flow) ?? {
    asked: new Map<string, Walk>(),
    taken: new Map<string, Walk>(),
  };
  known.set(flow, kept);
  const id = `${state['way'] ?? ''} ${selected ?? ''} ${environmentId ?? ''}`;
  const asked = kept.asked.get(id);
  if (asked) return asked;
  const picks = parseWay(state['way']);
  const found = walk(
    model,
    flow,
    selected === undefined ? picks : (picksTo(model, flow, selected, picks, options) ?? picks),
    options,
  );
  const way = formatWay(found) ?? '';
  const same = kept.taken.get(way) ?? found;
  if (kept.asked.size >= 256) kept.asked.clear();
  if (kept.taken.size >= 64) kept.taken.clear();
  kept.asked.set(id, same);
  kept.taken.set(way, same);
  return same;
}
