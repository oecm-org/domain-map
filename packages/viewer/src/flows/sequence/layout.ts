import {
  flattenSteps,
  stepFacts,
  type DatasetModel,
  type Flow,
  type Step,
  type StepFacts,
} from '@domain-map/core';
import { domainSlot } from '../../diagram/colors.ts';

export const LANE_WIDTH = 176;
export const MARGIN = 24;
export const HEADER_HEIGHT = 72;

export interface Lane {
  id: string;
  x: number;
  slot: number;
}

interface Placed {
  /** The step's ID, which is its key in the flow. */
  key: string;
  y: number;
  facts: StepFacts;
}

export type SequenceItem =
  | (Placed & { kind: 'message'; x1: number; x2: number })
  | (Placed & { kind: 'self' | 'note' | 'end'; x: number })
  | (Placed & { kind: 'ref'; x1: number; x2: number });

/** A combined fragment: alt for a choice, par, loop for a retry, break for a failure path. */
export interface Frame {
  key: string;
  /** The choice or parallel step it draws, which selecting its tag selects. */
  stepKey?: string;
  tag: 'alt' | 'par' | 'loop' | 'break';
  x: number;
  y: number;
  width: number;
  height: number;
  /** Conditions or branch names; every one after the first starts below a dashed line. */
  guards: { y: number; text: string }[];
  facts?: StepFacts;
}

export interface SequenceLayout {
  width: number;
  height: number;
  lanes: Lane[];
  items: SequenceItem[];
  frames: Frame[];
  /** Where processing continues in the background. */
  boundaries: number[];
  /** Every step with the band of the drawing it covers. */
  bands: Map<string, { top: number; bottom: number; facts: StepFacts }>;
}

const ROW = { message: 48, self: 60, note: 66, ref: 50, end: 40, guard: 28 };

/**
 * Lays out a flow as a sequence diagram, top to bottom: a lifeline for each component that
 * takes part, in the order they appear; a message for each interaction, solid for a request,
 * open for a message sent on, dashed for an answer; an alt, par, loop or break frame for a
 * choice, a parallel step, a retry and a failure path; a ref for a subflow.
 */
export function layoutSequence(model: DatasetModel, flow: Flow): SequenceLayout {
  const ids: string[] = [];
  const see = (id: string | undefined) => {
    if (id && model.components.has(id) && !ids.includes(id)) ids.push(id);
  };
  let actor: string | undefined;
  for (const { step } of flattenSteps(flow.steps)) {
    const facts = stepFacts(model, step, actor);
    see(facts.from);
    see(facts.to);
    see(facts.actor);
    if (facts.from && !facts.response) actor = facts.from;
    if (step.type === 'action') actor = facts.actor;
  }
  const lanes: Lane[] = ids.map((id, index) => ({
    id,
    x: MARGIN + LANE_WIDTH * index + LANE_WIDTH / 2,
    slot: domainSlot(model, model.components.get(id)?.domainId),
  }));
  const width = MARGIN * 2 + LANE_WIDTH * Math.max(lanes.length, 2);
  const laneX = (id: string | undefined) =>
    lanes.find((lane) => lane.id === id)?.x ?? lanes[0]?.x ?? width / 2;
  const inset = (depth: number) => 6 + depth * 12;

  const layout: SequenceLayout = {
    width,
    height: 0,
    lanes,
    items: [],
    frames: [],
    boundaries: [],
    bands: new Map(),
  };
  let y = 18;
  let last: string | undefined;
  actor = undefined;

  const openFrame = (
    key: string,
    tag: Frame['tag'],
    depth: number,
    guard: string,
    step?: { key: string; facts: StepFacts },
  ): Frame => {
    const frame: Frame = {
      key,
      tag,
      x: inset(depth),
      y,
      width: width - 2 * inset(depth),
      height: 0,
      guards: [{ y, text: guard }],
      ...(step ? { stepKey: step.key, facts: step.facts } : {}),
    };
    layout.frames.push(frame);
    y += ROW.guard;
    return frame;
  };
  const closeFrame = (frame: Frame) => {
    y += 8;
    frame.height = y - frame.y;
    y += 12;
  };

  const failurePath = (step: Step, facts: StepFacts, depth: number) => {
    if (!('onFailure' in step) || !step.onFailure) return;
    const frame = openFrame(`${step.id}:break`, 'break', depth, `[${facts.failure ?? 'It fails'}]`);
    const before = { actor, last };
    block(step.onFailure.steps, depth + 1);
    actor = before.actor;
    last = before.last;
    closeFrame(frame);
  };

  const block = (steps: readonly Step[], depth: number): void => {
    for (const step of steps) {
      const facts = stepFacts(model, step, actor);
      const placed = { key: step.id, facts };
      const top = y;
      switch (step.type) {
        case 'interaction':
        case 'action': {
          const loop = facts.retry
            ? openFrame(`${step.id}:loop`, 'loop', depth, `[${facts.retry}]`)
            : undefined;
          if (step.type === 'interaction') {
            layout.items.push({
              ...placed,
              kind: 'message',
              y: y + 30,
              x1: laneX(facts.from),
              x2: laneX(facts.to),
            });
            y += ROW.message;
            last = facts.to;
            if (facts.from && !facts.response) actor = facts.from;
          } else {
            layout.items.push({ ...placed, kind: 'self', y: y + 16, x: laneX(facts.actor) });
            y += ROW.self;
            actor = facts.actor;
            last = facts.actor;
          }
          if (loop) closeFrame(loop);
          layout.bands.set(step.id, { top, bottom: y, facts });
          failurePath(step, facts, depth);
          if (facts.async) {
            layout.boundaries.push(y + 6);
            y += 22;
          }
          break;
        }
        case 'wait': {
          layout.items.push({ ...placed, kind: 'note', y: y + 8, x: laneX(facts.actor) });
          y += ROW.note;
          layout.bands.set(step.id, { top, bottom: y, facts });
          last = facts.actor ?? last;
          failurePath(step, facts, depth);
          break;
        }
        case 'choice':
        case 'parallel': {
          const tag = step.type === 'choice' ? 'alt' : 'par';
          const names = facts.branches ?? [];
          const frame = openFrame(step.id, tag, depth, `[${names[0] ?? ''}]`, placed);
          layout.bands.set(step.id, { top, bottom: y, facts });
          const before = { actor, last };
          step.branches.forEach((branch, index) => {
            if (index > 0) {
              frame.guards.push({ y, text: `[${names[index] ?? ''}]` });
              y += ROW.guard;
              actor = before.actor;
              last = before.last;
            }
            block(branch.steps, depth + 1);
          });
          closeFrame(frame);
          break;
        }
        case 'subflow': {
          // The ref spans the lifelines of the components the subflow uses.
          const inside = new Set<string>();
          const sub = model.flows.get(step.flowId);
          let subActor: string | undefined;
          for (const { step: inner } of sub ? flattenSteps(sub.steps) : []) {
            const innerFacts = stepFacts(model, inner, subActor);
            for (const id of [innerFacts.from, innerFacts.to, innerFacts.actor])
              if (id && ids.includes(id)) inside.add(id);
            if (innerFacts.from && !innerFacts.response) subActor = innerFacts.from;
          }
          const xs = [...inside].map(laneX);
          const x1 = xs.length > 0 ? Math.min(...xs) - LANE_WIDTH / 2 + 12 : laneX(last) - 80;
          const x2 = xs.length > 0 ? Math.max(...xs) + LANE_WIDTH / 2 - 12 : laneX(last) + 80;
          layout.items.push({ ...placed, kind: 'ref', y: y + 6, x1, x2 });
          y += ROW.ref;
          layout.bands.set(step.id, { top, bottom: y, facts });
          break;
        }
        case 'end': {
          layout.items.push({ ...placed, kind: 'end', y: y + 20, x: laneX(last) });
          y += ROW.end;
          layout.bands.set(step.id, { top, bottom: y, facts });
          break;
        }
      }
    }
  };

  block(flow.steps, 0);
  layout.height = y + 24;
  return layout;
}
