import type { Point } from '../../diagram/paths.ts';
import type { GraphData, GraphEdge, GraphNode } from '../graph.ts';

/** 0 the component in the middle, 1 a direct neighbor, 2 two or three steps away. */
export type Ring = 0 | 1 | 2;

export interface Spot {
  id: string;
  x: number;
  y: number;
  ring: Ring;
  /** Direction from the middle in radians, clockwise from the right, as SVG draws it. */
  angle: number;
  /** Negative upstream, positive downstream, 0 for the middle. */
  distance: number;
  /** On the second ring: the neighbor on the first ring it hangs from. */
  anchorId?: string;
}

/** Into the middle, out of it, or between neighbors. */
export type LinkSide = 'in' | 'out' | 'outer';

export interface Link {
  key: string;
  edge: GraphEdge;
  side: LinkSide;
  /** How far the curve bends to the left of its direction, as a share of its length. */
  bend: number;
}

export interface RadialLayout {
  focusId: string;
  spots: Map<string, Spot>;
  links: Link[];
  /** The radii of the two rings; equal when nothing is further out than one step. */
  radii: { inner: number; outer: number };
  /** Components further out that are not drawn, because the outer ring is full. */
  hidden: string[];
}

/** The radius of a spot on each ring. */
export const SPOT_RADIUS: Readonly<Record<Ring, number>> = { 0: 50, 1: 32, 2: 20 };

/** At most this many spots go on the outer ring; the list shows the rest. */
export const OUTER_LIMIT = 60;

/** The room each spot of the outer ring needs along the ring, labels included. */
const OUTER_SPACING = 56;

/** Each half keeps a gap at the top and the bottom of the first ring. */
const GAP = Math.PI / 7;

/** The outer ring may come closer to the top and the bottom. */
const OUTER_GAP = Math.PI / 14;

type Side = 'right' | 'left';

/**
 * Positions along a half run from its top (-PI/2) to its bottom (PI/2). The right half reads
 * them as angles; the left half mirrors them, so that both halves read from top to bottom.
 */
function angleOn(side: Side, position: number): number {
  return side === 'right' ? position : Math.PI - position;
}

function positionOf(side: Side, angle: number): number {
  return side === 'right' ? angle : Math.PI - angle;
}

/**
 * The focus graph as rings: the component in the middle, what calls it on the left half of
 * the first ring and what it calls on the right half, both read from top to bottom. Components
 * two or three steps away sit on the second ring, next to the neighbor that reaches them.
 * `slotOf` orders spots by domain color, so that neighbors of one domain stand together.
 */
export function layoutRadial(
  graph: GraphData,
  slotOf: (node: GraphNode) => number = () => 0,
): RadialLayout {
  const focusId = graph.focusId;
  const empty: RadialLayout = {
    focusId: focusId ?? '',
    spots: new Map(),
    links: [],
    radii: { inner: 210, outer: 210 },
    hidden: [],
  };
  const focus = graph.nodes.find((node) => node.id === focusId);
  if (focusId === undefined || !focus) return empty;

  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const order = (a: GraphNode, b: GraphNode) =>
    slotOf(a) - slotOf(b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  const distance = (node: GraphNode) => node.distance ?? 0;
  const right = graph.nodes.filter((node) => distance(node) === 1).sort(order);
  const left = graph.nodes.filter((node) => distance(node) === -1).sort(order);

  const half = Math.max(right.length, left.length, 1);
  const inner = Math.max(210, (half * 125) / Math.PI);

  const spots = new Map<string, Spot>();
  spots.set(focusId, { id: focusId, x: 0, y: 0, ring: 0, angle: Math.PI / 2, distance: 0 });
  // Each spot sits in the middle of an equal share of its half.
  const placeFirst = (list: readonly GraphNode[], side: Side) => {
    const from = -Math.PI / 2 + GAP;
    const to = Math.PI / 2 - GAP;
    list.forEach((node, index) => {
      const angle = angleOn(side, from + ((to - from) * (index + 0.5)) / list.length);
      spots.set(node.id, {
        id: node.id,
        x: Math.cos(angle) * inner,
        y: Math.sin(angle) * inner,
        ring: 1,
        angle,
        distance: distance(node),
      });
    });
  };
  placeFirst(right, 'right');
  placeFirst(left, 'left');

  // Further out: each component hangs from the first spot (in reading order) that reaches it
  // one step closer to the middle: downstream along an edge from it, upstream along an edge
  // into it.
  const rank = new Map<string, number>([...right, ...left].map((node, index) => [node.id, index]));
  const parentOf = new Map<string, string>();
  const children = new Map<string, GraphNode[]>();
  /**
   * The drawn neighbor a component hangs from: one that reaches it in the walk's direction (an
   * edge from it downstream, an edge to it upstream), preferably one step closer on the same
   * side, else the nearest; a component that the other side reached first has only those.
   */
  const parentFor = (node: GraphNode): string | undefined => {
    const closer = Math.sign(distance(node)) * (Math.abs(distance(node)) - 1);
    const preference = (candidate: GraphNode) =>
      (distance(candidate) === closer ? 0 : 1000) +
      Math.abs(distance(candidate)) * 100 +
      (rank.get(candidate.id) ?? 0) / (rank.size + 1);
    let best: GraphNode | undefined;
    for (const edge of graph.edges) {
      const other =
        distance(node) > 0
          ? edge.targetId === node.id
            ? edge.sourceId
            : undefined
          : edge.sourceId === node.id
            ? edge.targetId
            : undefined;
      const candidate = other === undefined ? undefined : nodes.get(other);
      if (!candidate || candidate.id === node.id || !rank.has(candidate.id)) continue;
      if (!best || preference(candidate) < preference(best)) best = candidate;
    }
    return best?.id;
  };
  const hang = (list: readonly GraphNode[]) => {
    const placed: GraphNode[] = [];
    for (const node of list) {
      const parent = parentFor(node);
      if (parent === undefined) continue;
      parentOf.set(node.id, parent);
      children.set(parent, [...(children.get(parent) ?? []), node]);
      placed.push(node);
    }
    // What hangs further out ranks by the reading order of its parent, to stay near it.
    const parentRank = (node: GraphNode) => rank.get(parentOf.get(node.id) ?? '') ?? 0;
    placed.sort((a, b) => parentRank(a) - parentRank(b) || order(a, b));
    for (const node of placed) rank.set(node.id, rank.size);
    return placed.length;
  };
  for (const step of [2, 3])
    hang(graph.nodes.filter((node) => Math.abs(distance(node)) === step).sort(order));
  // Components reached only through others of their own ring come last.
  while (
    hang(
      graph.nodes
        .filter((node) => Math.abs(distance(node)) >= 2 && !parentOf.has(node.id))
        .sort(order),
    ) > 0
  );

  // Groups in reading order: each first-ring spot with what hangs from it, depth first.
  interface Member {
    node: GraphNode;
    anchorId: string;
    /** Position within the members of its group at the same distance, for sharing out room. */
    turn: number;
  }
  const groups: { anchor: GraphNode; side: Side; members: Member[] }[] = [];
  for (const [list, side] of [
    [right, 'right'],
    [left, 'left'],
  ] as const) {
    for (const anchor of list) {
      const members: Member[] = [];
      const turns = new Map<number, number>();
      const visit = (node: GraphNode) => {
        for (const child of children.get(node.id) ?? []) {
          const step = Math.abs(distance(child));
          const turn = turns.get(step) ?? 0;
          turns.set(step, turn + 1);
          members.push({ node: child, anchorId: anchor.id, turn });
          visit(child);
        }
      };
      visit(anchor);
      if (members.length > 0) groups.push({ anchor, side, members });
    }
  }

  // A full outer ring keeps the nearer components, shared out between the groups in turn.
  const all = groups.flatMap((group, index) =>
    group.members.map((member) => ({ member, group: index })),
  );
  const kept = new Set<string>();
  [...all]
    .sort(
      (a, b) =>
        Math.abs(distance(a.member.node)) - Math.abs(distance(b.member.node)) ||
        a.member.turn - b.member.turn ||
        a.group - b.group,
    )
    .slice(0, OUTER_LIMIT)
    .forEach((item) => kept.add(item.member.node.id));

  // The outer ring grows when one half needs more room than the usual radius gives.
  const shown = groups.map((group) => ({
    ...group,
    members: group.members.filter((member) => kept.has(member.node.id)),
  }));
  const count = (side: Side) =>
    shown
      .filter((group) => group.side === side)
      .reduce((total, group) => total + group.members.length, 0);
  const span = Math.PI - 2 * OUTER_GAP;
  const needed = Math.max(count('right'), count('left')) * OUTER_SPACING;
  // The names of first-ring spots stand between the rings, so the gap fits the longest of them.
  const labelWidth = Math.max(
    0,
    ...shown
      .filter((group) => group.members.length > 0)
      .map((group) => Math.max(...wrap(group.anchor.name, 18).map((line) => line.length)) * 9.5),
  );
  const outer =
    kept.size === 0
      ? inner
      : Math.max(
          inner + 180,
          inner + SPOT_RADIUS[1] + 10 + labelWidth + 60 + SPOT_RADIUS[2],
          needed / span,
        );
  const separation = OUTER_SPACING / outer;
  for (const side of ['right', 'left'] as const) {
    // Each group would like to be centered on its anchor; crowded groups make room.
    const wanted = shown
      .filter((group) => group.side === side)
      .flatMap((group) => {
        const around = positionOf(side, spots.get(group.anchor.id)?.angle ?? 0);
        // An odd group moves half a step aside, so that no member hides behind the anchor's name.
        const aside = group.members.length % 2 === 1 ? 0.5 : 0;
        return group.members.map((member, index) => ({
          member,
          position: around + (index - (group.members.length - 1) / 2 + aside) * separation,
        }));
      });
    const positions = spread(
      wanted.map((item) => item.position),
      separation,
      -Math.PI / 2 + OUTER_GAP,
      Math.PI / 2 - OUTER_GAP,
    );
    wanted.forEach(({ member }, index) => {
      const angle = angleOn(side, positions[index] ?? 0);
      spots.set(member.node.id, {
        id: member.node.id,
        x: Math.cos(angle) * outer,
        y: Math.sin(angle) * outer,
        ring: 2,
        angle,
        distance: distance(member.node),
        anchorId: member.anchorId,
      });
    });
  }

  const pairs = new Set(graph.edges.map((edge) => `${edge.sourceId}\n${edge.targetId}`));
  const links: Link[] = graph.edges
    .filter(
      (edge) =>
        edge.sourceId !== edge.targetId && spots.has(edge.sourceId) && spots.has(edge.targetId),
    )
    .map((edge) => ({
      key: edge.key,
      edge,
      side: edge.targetId === focusId ? 'in' : edge.sourceId === focusId ? 'out' : 'outer',
      // Two directions between one pair bend apart, each to the left of its direction.
      bend: pairs.has(`${edge.targetId}\n${edge.sourceId}`) ? 0.2 : 0.1,
    }));

  const hidden = graph.nodes.filter((node) => !spots.has(node.id)).map((node) => node.id);
  return { focusId, spots, links, radii: { inner, outer }, hidden };
}

/**
 * Moves positions, given in order, as little as possible so that neighbors keep at least
 * `separation` apart and all stay between `low` and `high` (which must have room for them):
 * clusters of crowded positions are centered on what they wanted, then pushed inside.
 */
export function spread(
  wanted: readonly number[],
  separation: number,
  low: number,
  high: number,
): number[] {
  interface Cluster {
    start: number;
    count: number;
    /** Sum of what each member wants, minus its offset in the cluster. */
    total: number;
  }
  const clusters: Cluster[] = [];
  for (const position of wanted) {
    let cluster: Cluster = { start: position, count: 1, total: position };
    for (;;) {
      const previous = clusters.at(-1);
      if (!previous || previous.start + previous.count * separation <= cluster.start) break;
      clusters.pop();
      const total = previous.total + cluster.total - cluster.count * previous.count * separation;
      const count = previous.count + cluster.count;
      cluster = { start: total / count, count, total };
    }
    clusters.push(cluster);
  }
  const result = clusters.flatMap((cluster) =>
    Array.from({ length: cluster.count }, (_, index) => cluster.start + index * separation),
  );
  for (let index = 0; index < result.length; index++)
    result[index] = Math.max(
      result[index] ?? 0,
      index === 0 ? low : (result[index - 1] ?? 0) + separation,
    );
  for (let index = result.length - 1; index >= 0; index--)
    result[index] = Math.min(
      result[index] ?? 0,
      index === result.length - 1 ? high : (result[index + 1] ?? 0) - separation,
    );
  return result;
}

export interface Circle extends Point {
  radius: number;
}

export interface LinkGeometry {
  /** A quadratic curve from the edge of one spot to the edge of the other. */
  path: string;
  /** Where its badge goes: the middle of the curve unless asked otherwise. */
  middle: Point;
}

/**
 * A gentle curve between two spots, bent to the left of its direction; none when they touch.
 * `at` is where along the curve its badge goes, from 0 at the start to 1 at the end.
 */
export function linkGeometry(
  from: Circle,
  to: Circle,
  bend: number,
  at = 0.5,
): LinkGeometry | undefined {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < from.radius + to.radius + 8) return undefined;
  const control = { x: from.x + dx / 2 + dy * bend, y: from.y + dy / 2 - dx * bend };
  const trim = (circle: Circle, extra: number) => {
    const ux = control.x - circle.x;
    const uy = control.y - circle.y;
    const size = Math.hypot(ux, uy) || 1;
    const by = circle.radius + extra;
    return { x: circle.x + (ux / size) * by, y: circle.y + (uy / size) * by };
  };
  const start = trim(from, 3);
  const end = trim(to, 5);
  const middle = {
    x: (1 - at) ** 2 * start.x + 2 * at * (1 - at) * control.x + at ** 2 * end.x,
    y: (1 - at) ** 2 * start.y + 2 * at * (1 - at) * control.y + at ** 2 * end.y,
  };
  const round = (value: number) => Math.round(value * 10) / 10;
  return {
    path: `M${round(start.x)},${round(start.y)} Q${round(control.x)},${round(control.y)} ${round(end.x)},${round(end.y)}`,
    middle,
  };
}

/** Breaks a name into at most three lines of about `width` characters. */
export function wrap(text: string, width: number): string[] {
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
  if (lines.length <= 3) return lines;
  const last = lines.slice(2).join(' ');
  return [...lines.slice(0, 2), `${last.slice(0, Math.max(1, width - 1))}…`];
}
