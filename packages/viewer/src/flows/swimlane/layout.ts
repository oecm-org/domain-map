import {
  stepFacts,
  type DatasetModel,
  type Flow,
  type Step,
  type StepFacts,
} from '@domain-map/core';
import { domainSlot } from '../../diagram/colors.ts';
import type { Point } from '../../diagram/paths.ts';

/** The width of the lane names on the left. */
export const HEADER_WIDTH = 168;
/** The width of one column of steps, and the height of one row of a lane. */
export const COLUMN = 204;
export const ROW = 104;
export const TASK = { width: 148, height: 62 };

/** A lane per component that handles a step, or per domain. */
export type LaneMode = 'component' | 'domain';

export type NodeKind = 'start' | 'task' | 'call' | 'timer' | 'choice' | 'split' | 'join' | 'end';

export interface FlowNode {
  id: string;
  kind: NodeKind;
  /** The step it shows; the gateways of a choice or a parallel step carry that step. */
  stepId?: string;
  facts?: StepFacts;
  lane: string;
  /** The column: the longest way from the start. */
  rank: number;
  x: number;
  y: number;
}

export interface FlowEdge {
  from: string;
  to: string;
  label?: string;
  /** A failure path, which leaves from the boundary marker of a task or a wait. */
  failure: boolean;
  points: Point[];
  /** Where the label's first line starts, and its lines. */
  text?: { x: number; y: number; lines: string[] };
}

export interface Lane {
  id: string;
  name: string;
  detail: string;
  slot: number;
  y: number;
  height: number;
}

export interface SwimlaneLayout {
  width: number;
  height: number;
  lanes: Lane[];
  nodes: FlowNode[];
  edges: FlowEdge[];
}

/** The node where the flow starts; step IDs never contain a colon. */
export const START = ':start';
/** The lane of components without a domain. */
const NO_DOMAIN = 'no-domain';

interface Open {
  from: string;
  label?: string;
  failure?: boolean;
}

/**
 * A flowchart of a flow, left to right, BPMN style, with one lane for each component (or
 * domain) that handles a step. A request sits in the lane of the component that receives it,
 * work in the lane of the component doing it, and a wait in the lane of the component that sent
 * the last request. Choices and parallel steps are gateways, waits are timer events, failure
 * paths leave from boundary markers, and a subflow is one call node. Columns are the longest way
 * from the start, so that every arrow points right; lanes come in the order the flow reaches
 * them.
 */
export function layoutSwimlane(model: DatasetModel, flow: Flow, mode: LaneMode): SwimlaneLayout {
  const laneOf = (componentId: string | undefined): string => {
    if (!componentId) return '';
    if (mode === 'component') return componentId;
    return model.components.get(componentId)?.domainId ?? NO_DOMAIN;
  };
  const nodes: FlowNode[] = [];
  const raw: { from: string; to: string; label?: string; failure: boolean }[] = [];
  let actor: string | undefined;
  let lane = '';

  const node = (kind: NodeKind, id: string, nodeLane: string, step?: Step, facts?: StepFacts) => {
    const created: FlowNode = {
      id,
      kind,
      lane: nodeLane || lane,
      rank: 0,
      x: 0,
      y: 0,
      ...(step ? { stepId: step.id } : {}),
      ...(facts ? { facts } : {}),
    };
    nodes.push(created);
    lane = created.lane;
    return created;
  };
  const connect = (incoming: readonly Open[], to: string) => {
    for (const open of incoming)
      raw.push({
        from: open.from,
        to,
        failure: open.failure === true,
        ...(open.label ? { label: open.label } : {}),
      });
  };

  /** Lays out steps one after another; returns the ends that the next step continues from. */
  const chain = (steps: readonly Step[], incoming: Open[]): Open[] => {
    let open = incoming;
    for (const step of steps) {
      const facts = stepFacts(model, step, actor);
      switch (step.type) {
        case 'interaction':
        case 'action':
        case 'wait':
        case 'subflow': {
          const kind: NodeKind =
            step.type === 'wait' ? 'timer' : step.type === 'subflow' ? 'call' : 'task';
          const where =
            step.type === 'interaction'
              ? laneOf(facts.to)
              : step.type === 'subflow'
                ? lane
                : laneOf(facts.actor);
          const created = node(kind, step.id, where, step, facts);
          connect(open, created.id);
          open = [{ from: created.id }];
          if (facts.from && !facts.response) actor = facts.from;
          if (step.type === 'action') actor = facts.actor;
          if ('onFailure' in step && step.onFailure) {
            const saved = { actor, lane };
            const failed = chain(step.onFailure.steps, [
              { from: created.id, label: facts.failure ?? 'If it fails', failure: true },
            ]);
            actor = saved.actor;
            lane = saved.lane;
            open = [...open, ...failed];
          }
          break;
        }
        case 'choice': {
          const gateway = node('choice', step.id, lane, step, facts);
          connect(open, gateway.id);
          const saved = { actor, lane };
          open = step.branches.flatMap((branch) => {
            actor = saved.actor;
            lane = saved.lane;
            return chain(branch.steps, [{ from: gateway.id, label: branch.condition }]);
          });
          lane = saved.lane;
          break;
        }
        case 'parallel': {
          const split = node('split', step.id, lane, step, facts);
          connect(open, split.id);
          const saved = { actor, lane };
          const ends = step.branches.flatMap((branch, index) => {
            actor = saved.actor;
            lane = saved.lane;
            return chain(branch.steps, [
              { from: split.id, label: branch.name ?? `Branch ${index + 1}` },
            ]);
          });
          lane = saved.lane;
          const join = node('join', `${step.id}:join`, lane);
          connect(ends, join.id);
          open = [{ from: join.id }];
          break;
        }
        case 'end': {
          const end = node('end', step.id, lane, step, facts);
          connect(open, end.id);
          open = [];
          break;
        }
      }
    }
    return open;
  };

  // The flow starts in the lane of whoever sends or does the first thing.
  const first = flow.steps[0];
  const firstFacts = first ? stepFacts(model, first) : undefined;
  lane = laneOf(firstFacts?.from ?? firstFacts?.actor);
  const start = node('start', START, lane);
  chain(flow.steps, [{ from: start.id }]);

  // Columns: the longest way from the start, so that every arrow points right.
  const incoming = new Map<string, string[]>(nodes.map((item) => [item.id, []]));
  for (const edge of raw) incoming.get(edge.to)?.push(edge.from);
  const byId = new Map(nodes.map((item) => [item.id, item]));
  const ranked = new Set<string>([start.id]);
  const rankOf = (id: string, seen: Set<string>): number => {
    const item = byId.get(id);
    if (!item) return 0;
    if (ranked.has(id) || seen.has(id)) return item.rank;
    seen.add(id);
    item.rank = Math.max(0, ...(incoming.get(id) ?? []).map((from) => rankOf(from, seen) + 1));
    ranked.add(id);
    return item.rank;
  };
  for (const item of nodes) rankOf(item.id, new Set());

  // Lanes in the order the flow first reaches them; a lane is as tall as its busiest column.
  const laneIds: string[] = [];
  for (const item of [...nodes].sort((a, b) => a.rank - b.rank))
    if (!laneIds.includes(item.lane)) laneIds.push(item.lane);
  const stacks = new Map<string, number>();
  const rowOf = new Map<string, number>();
  for (const item of nodes) {
    const cell = `${item.lane}|${item.rank}`;
    const row = stacks.get(cell) ?? 0;
    rowOf.set(item.id, row);
    stacks.set(cell, row + 1);
  }
  const lanes: Lane[] = [];
  let y = 0;
  for (const id of laneIds) {
    const rows = Math.max(
      1,
      ...nodes.filter((item) => item.lane === id).map((item) => (rowOf.get(item.id) ?? 0) + 1),
    );
    lanes.push({ id, ...laneLabel(model, id, mode), y, height: rows * ROW });
    y += rows * ROW;
  }
  const laneById = new Map(lanes.map((item) => [item.id, item]));
  for (const item of nodes) {
    item.x = HEADER_WIDTH + item.rank * COLUMN + COLUMN / 2;
    item.y = (laneById.get(item.lane)?.y ?? 0) + (rowOf.get(item.id) ?? 0) * ROW + ROW / 2;
  }
  const columns = Math.max(0, ...nodes.map((item) => item.rank)) + 1;

  const edges = raw.flatMap((edge): FlowEdge[] => {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to) return [];
    return [{ ...edge, ...route(from, to, edge, nodes) }];
  });

  return { width: HEADER_WIDTH + columns * COLUMN + 24, height: y, lanes, nodes, edges };
}

/** How far from a column's edge arrows run between the columns, clear of every step. */
const GUTTER = 12;

/** Half the height of a node's shape. */
export function halfHeight(item: Pick<FlowNode, 'kind'>): number {
  return item.kind === 'task' || item.kind === 'call' ? TASK.height / 2 : halfWidth(item);
}

/** The box a node's shape covers. */
export function boxOf(item: Pick<FlowNode, 'kind' | 'x' | 'y'>) {
  const width = halfWidth(item);
  const height = halfHeight(item);
  return { x: item.x - width, y: item.y - height, width: width * 2, height: height * 2 };
}

/**
 * The way an arrow takes between two nodes, and where its label goes. Arrows turn only in the
 * gutters between columns and along the boundaries between rows, where no step stands, so that
 * they never cross another step. Labels take one line next to the arrow; the full text is the
 * arrow's tooltip.
 */
function route(
  from: FlowNode,
  to: FlowNode,
  edge: { label?: string; failure: boolean },
  nodes: readonly FlowNode[],
): Pick<FlowEdge, 'points' | 'text'> {
  const exitX = from.x + halfWidth(from);
  const entryX = to.x - halfWidth(to);
  // The gutter left of the target's column, and right of the source's.
  const inX = to.x - COLUMN / 2 + GUTTER;
  const outX = from.x + COLUMN / 2 - GUTTER;
  /** Whether a straight line along y between x1 and x2 runs into a step other than the ends. */
  const blocked = (y: number, x1: number, x2: number) =>
    nodes.some((item) => {
      if (item === from || item === to) return false;
      const box = boxOf(item);
      return (
        y > box.y - 2 &&
        y < box.y + box.height + 2 &&
        Math.max(x1, x2) > box.x &&
        Math.min(x1, x2) < box.x + box.width
      );
    });
  // The boundary between rows next to the source, on the side of the target.
  const rowLine = (y: number, towards: number) => (towards < y ? y - ROW / 2 : y + ROW / 2);
  const label = (x: number, y: number, room: number): FlowEdge['text'] | undefined =>
    edge.label
      ? { x, y, lines: wrap(edge.label, Math.max(10, Math.floor(room / 7)), 1) }
      : undefined;

  let points: Point[];
  let text: FlowEdge['text'];
  if (edge.failure) {
    // A failure path leaves from the boundary marker on the corner of the task or wait, down to
    // the boundary below its row, and along it to the target's column.
    const marker = boundaryMarker(from);
    const below = from.y + ROW / 2;
    points = [
      { x: marker.x, y: marker.y + 8 },
      { x: marker.x, y: below },
      { x: inX, y: below },
      { x: inX, y: to.y },
      { x: entryX, y: to.y },
    ];
    text = label(marker.x + 12, below - 5, Math.max(inX - marker.x - 16, 120));
  } else if (Math.abs(from.y - to.y) < 1 && !blocked(from.y, exitX, entryX)) {
    points = [
      { x: exitX, y: from.y },
      { x: entryX, y: to.y },
    ];
    text = label(exitX + 6, from.y - halfHeight(from) - 6, entryX - exitX - 12);
  } else if (!blocked(from.y, exitX, inX)) {
    points = [
      { x: exitX, y: from.y },
      { x: inX, y: from.y },
      { x: inX, y: to.y },
      { x: entryX, y: to.y },
    ];
    text = label(inX + 4, to.y - halfHeight(to) - 6, COLUMN - 2 * GUTTER);
  } else {
    // Across columns with steps in the way: out to the source's gutter, along a row boundary.
    const line = rowLine(from.y, to.y === from.y ? from.y - 1 : to.y);
    points = [
      { x: exitX, y: from.y },
      { x: outX, y: from.y },
      { x: outX, y: line },
      { x: inX, y: line },
      { x: inX, y: to.y },
      { x: entryX, y: to.y },
    ];
    text = label(inX + 4, to.y - halfHeight(to) - 6, COLUMN - 2 * GUTTER);
  }
  return { points, ...(text ? { text } : {}) };
}

/** Where the marker of a failure path sits on a node. */
export function boundaryMarker(item: Pick<FlowNode, 'kind' | 'x' | 'y'>): Point {
  return item.kind === 'timer'
    ? { x: item.x + 15, y: item.y + 15 }
    : { x: item.x + TASK.width / 2 - 8, y: item.y + TASK.height / 2 };
}

/** Half the width of a node's shape, where arrows start and end. */
export function halfWidth(item: Pick<FlowNode, 'kind'>): number {
  switch (item.kind) {
    case 'task':
    case 'call':
      return TASK.width / 2;
    case 'choice':
    case 'split':
    case 'join':
      return 22;
    case 'timer':
      return 19;
    default:
      return 16;
  }
}

function laneLabel(model: DatasetModel, id: string, mode: LaneMode) {
  if (id === '') return { name: 'Not known', detail: '', slot: 0 };
  if (mode === 'domain') {
    const domain = model.domains.get(id);
    return {
      name: domain?.name ?? 'Not in a domain',
      detail: 'Domain',
      slot: domainSlot(model, domain ? id : undefined),
    };
  }
  const component = model.components.get(id);
  const domainId = component?.domainId;
  return {
    name: component?.name ?? id,
    detail: domainId ? (model.domains.get(domainId)?.name ?? domainId) : 'Not in a domain',
    slot: domainSlot(model, domainId),
  };
}

/** Breaks text into at most `max` lines of about `width` characters. */
export function wrap(text: string, width: number, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && `${line} ${word}`.length > width) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= max) return lines;
  const last = lines.slice(max - 1).join(' ');
  return [...lines.slice(0, max - 1), `${last.slice(0, Math.max(1, width - 1))}…`];
}
