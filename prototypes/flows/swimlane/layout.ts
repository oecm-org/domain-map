import { flattenSteps, type Flow, type Step } from '@domain-map/core';
import { domains, model, slotOf } from '../../shared/data.ts';
import { stepFacts, type StepFacts } from '../../shared/flows.ts';

export const HEADER_WIDTH = 168;
export const COLUMN = 204;
export const ROW = 104;
export const TASK = { width: 148, height: 62 };

export type LaneMode = 'component' | 'domain';

export type NodeKind = 'start' | 'task' | 'call' | 'timer' | 'choice' | 'split' | 'join' | 'end';

export interface FlowNode {
  id: string;
  kind: NodeKind;
  /** The step it shows; gateways of a choice or parallel step carry that step. */
  stepId?: string;
  number?: number;
  facts?: StepFacts;
  lane: string;
  rank: number;
  x: number;
  y: number;
}

export interface FlowEdge {
  from: string;
  to: string;
  label?: string;
  failure: boolean;
  points: { x: number; y: number }[];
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

interface Open {
  from: string;
  label?: string;
  failure?: boolean;
}

/**
 * A flowchart of the flow, left to right, with one lane for each component (or domain) that
 * handles a step. A request sits in the lane of the component that receives it.
 */
export function layoutSwimlane(flow: Flow, mode: LaneMode): SwimlaneLayout {
  const numbers = new Map(flattenSteps(flow.steps).map(({ step }, index) => [step.id, index + 1]));
  const laneOf = (componentId: string | undefined): string => {
    if (!componentId) return '';
    if (mode === 'component') return componentId;
    return model.components.get(componentId)?.domainId ?? 'no-domain';
  };
  const nodes: FlowNode[] = [];
  const raw: { from: string; to: string; label?: string; failure: boolean }[] = [];
  let actor: string | undefined;
  let lane = '';

  const node = (kind: NodeKind, id: string, nodeLane: string, step?: Step, facts?: StepFacts) => {
    const number = step ? numbers.get(step.id) : undefined;
    const created: FlowNode = {
      id,
      kind,
      lane: nodeLane || lane,
      rank: 0,
      x: 0,
      y: 0,
      ...(step ? { stepId: step.id } : {}),
      ...(number === undefined ? {} : { number }),
      ...(facts ? { facts } : {}),
    };
    nodes.push(created);
    lane = created.lane;
    return created;
  };
  const connect = (incoming: Open[], to: string) => {
    for (const open of incoming)
      raw.push({
        from: open.from,
        to,
        failure: open.failure === true,
        ...(open.label ? { label: open.label } : {}),
      });
  };

  /** Lays the steps one after another; returns the ends that the next step continues from. */
  const chain = (steps: readonly Step[], incoming: Open[]): Open[] => {
    let open = incoming;
    for (const step of steps) {
      const facts = stepFacts(step, actor);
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
              { from: created.id, label: facts.failure ?? 'It fails', failure: true },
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

  const first = flattenSteps(flow.steps)[0]?.step;
  const firstFacts = first ? stepFacts(first) : undefined;
  lane = laneOf(firstFacts?.from ?? firstFacts?.actor);
  const start = node('start', 'start', lane);
  chain(flow.steps, [{ from: start.id }]);

  // Columns: the longest way from the start, so every arrow points right.
  const incoming = new Map<string, string[]>(nodes.map((item) => [item.id, []]));
  for (const edge of raw) incoming.get(edge.to)?.push(edge.from);
  const byId = new Map(nodes.map((item) => [item.id, item]));
  const rankOf = (id: string, seen = new Set<string>()): number => {
    const item = byId.get(id);
    if (!item) return 0;
    if (item.rank > 0 || id === start.id || seen.has(id)) return item.rank;
    seen.add(id);
    item.rank = Math.max(0, ...(incoming.get(id) ?? []).map((from) => rankOf(from, seen) + 1));
    return item.rank;
  };
  for (const item of nodes) rankOf(item.id);

  // Lanes in the order the flow first reaches them; a lane is as tall as its busiest column.
  const laneIds: string[] = [];
  for (const item of [...nodes].sort((a, b) => a.rank - b.rank))
    if (item.lane && !laneIds.includes(item.lane)) laneIds.push(item.lane);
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
    lanes.push({ id, ...laneLabel(id, mode), y, height: rows * ROW });
    y += rows * ROW;
  }
  for (const item of nodes) {
    const laneBox = lanes.find((candidate) => candidate.id === item.lane);
    item.x = HEADER_WIDTH + item.rank * COLUMN + COLUMN / 2;
    item.y = (laneBox?.y ?? 0) + (rowOf.get(item.id) ?? 0) * ROW + ROW / 2;
  }
  const columns = Math.max(...nodes.map((item) => item.rank)) + 1;

  const edges: FlowEdge[] = raw.map((edge) => {
    const from = byId.get(edge.from) as FlowNode;
    const to = byId.get(edge.to) as FlowNode;
    const exitX = from.x + halfWidth(from);
    const entryX = to.x - halfWidth(to);
    const bendX = entryX - 22;
    const lines = edge.label ? wrap(edge.label, 20) : [];
    let points: { x: number; y: number }[];
    let text: FlowEdge['text'];
    if (edge.failure) {
      // A failure path leaves from the boundary marker on the task's or timer's corner.
      const marker = boundaryMarker(from);
      const below = marker.y + 22;
      points = [
        { x: marker.x, y: marker.y + 8 },
        { x: marker.x, y: below },
        { x: bendX, y: below },
        { x: bendX, y: to.y },
        { x: entryX, y: to.y },
      ];
      text = { x: marker.x + 8, y: below + 15, lines };
    } else if ((from.kind === 'choice' || from.kind === 'split') && Math.abs(from.y - to.y) > 1) {
      // Branches leave the diamond up or down, so each has its own line and label.
      const edgeY = to.y < from.y ? from.y - 22 : from.y + 22;
      points = [
        { x: from.x, y: edgeY },
        { x: from.x, y: to.y },
        { x: entryX, y: to.y },
      ];
      text = { x: from.x + 8, y: to.y - 8 - (lines.length - 1) * 14, lines };
    } else if (Math.abs(from.y - to.y) < 1) {
      points = [
        { x: exitX, y: from.y },
        { x: entryX, y: to.y },
      ];
      text = { x: exitX + 6, y: from.y - 8 - (lines.length - 1) * 14, lines };
    } else {
      points = [
        { x: exitX, y: from.y },
        { x: bendX, y: from.y },
        { x: bendX, y: to.y },
        { x: entryX, y: to.y },
      ];
      text = { x: bendX + 6, y: to.y - 8 - (lines.length - 1) * 14, lines };
    }
    return { ...edge, points, ...(lines.length > 0 && text ? { text } : {}) };
  });

  return {
    width: HEADER_WIDTH + columns * COLUMN + 24,
    height: y,
    lanes,
    nodes,
    edges,
  };
}

/** Where the marker for a failure path sits on a node. */
export function boundaryMarker(item: FlowNode): { x: number; y: number } {
  return item.kind === 'timer'
    ? { x: item.x + 15, y: item.y + 15 }
    : { x: item.x + TASK.width / 2 - 8, y: item.y + TASK.height / 2 };
}

export function halfWidth(item: FlowNode): number {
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

function laneLabel(id: string, mode: LaneMode) {
  if (mode === 'domain') {
    const domain = domains.find((item) => item.id === id);
    return {
      name: domain?.name ?? 'Not in a domain',
      detail: 'Domain',
      slot: domain?.slot ?? 0,
    };
  }
  const component = model.components.get(id);
  return {
    name: component?.name ?? id,
    detail: component?.domainId
      ? (domains.find((item) => item.id === component.domainId)?.name ?? '')
      : 'Not in a domain',
    slot: slotOf(id),
  };
}

function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && `${line} ${word}`.length > width) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > 2) return [lines[0] ?? '', `${lines[1] ?? ''}…`];
  return lines;
}
