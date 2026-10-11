import type { ElkNode } from 'elkjs/lib/elk-api.js';
import type { GraphData, GraphEdge, GraphGroup, GraphNode } from '../graph.ts';

export const NODE_WIDTH = 200;
export const NODE_HEIGHT = 64;
const GAP = 16;
const GROUP_PADDING = 28;

/** Up to this size the layout is computed by ELK; larger graphs are drawn as a map. */
export const FULL_LAYOUT_LIMIT = { nodes: 250, edges: 800 };

export type DiagramMode = 'full' | 'map';

export interface Point {
  x: number;
  y: number;
}

export function modeFor(graph: GraphData): DiagramMode {
  return graph.nodes.length <= FULL_LAYOUT_LIMIT.nodes &&
    graph.edges.length + graph.derivedEdges.length <= FULL_LAYOUT_LIMIT.edges
    ? 'full'
    : 'map';
}

/** The text on an edge, for example "http ×5", or "kafka" for a single one. */
export function edgeSummary(edge: GraphEdge): string {
  return edge.protocols
    .map((item) => (item.count === 1 ? item.value : `${item.value} ×${item.count}`))
    .join(', ');
}

/**
 * The groups drawn as boxes. Focus graphs have none: their columns are the distances from
 * the focus. Components without a domain or deployment are left free.
 */
export function drawnGroups(graph: GraphData): GraphGroup[] {
  if (graph.focusId !== undefined) return [];
  return graph.groups.filter((group) => group.kind !== 'none');
}

/** The ELK input: components with their groups, and one edge per connection. */
export function toElk(graph: GraphData): ElkNode {
  const focus = graph.focusId !== undefined;
  const groups = drawnGroups(graph);
  const elkGroups = new Map<string, ElkNode>(
    groups.map((group) => [
      group.id,
      {
        id: `group:${group.id}`,
        layoutOptions: {
          'elk.padding': `[top=${GROUP_PADDING + 20},left=${GROUP_PADDING},bottom=${GROUP_PADDING},right=${GROUP_PADDING}]`,
        },
        children: [],
      },
    ]),
  );
  const root: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.layered.spacing.nodeNodeBetweenLayers': '110',
      'elk.spacing.nodeNode': '36',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.json.edgeCoords': 'ROOT',
      'elk.randomSeed': '1',
      ...(focus ? { 'elk.partitioning.activate': 'true' } : {}),
    },
    children: [],
    edges: [],
  };
  for (const group of groups) {
    const elk = elkGroups.get(group.id);
    const parent = group.parentId === undefined ? undefined : elkGroups.get(group.parentId);
    if (elk) (parent ?? root).children?.push(elk);
  }
  for (const node of graph.nodes) {
    const container =
      (node.groupId === undefined ? undefined : elkGroups.get(node.groupId)) ?? root;
    container.children?.push({
      id: `node:${node.id}`,
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
      ...(focus
        ? { layoutOptions: { 'elk.partitioning.partition': String((node.distance ?? 0) + 10) } }
        : {}),
    });
  }
  root.edges = graph.edges.map((edge) => ({
    id: `edge:${edge.key}`,
    sources: [`node:${edge.sourceId}`],
    targets: [`node:${edge.targetId}`],
  }));
  return root;
}

/** The centers of the components in an ELK result, in diagram coordinates. */
export function centersFromElk(result: ElkNode): Map<string, Point> {
  const centers = new Map<string, Point>();
  const visit = (elk: ElkNode, origin: Point) => {
    for (const child of elk.children ?? []) {
      const position = { x: origin.x + (child.x ?? 0), y: origin.y + (child.y ?? 0) };
      if (child.id.startsWith('node:')) {
        centers.set(child.id.slice('node:'.length), {
          x: position.x + (child.width ?? NODE_WIDTH) / 2,
          y: position.y + (child.height ?? NODE_HEIGHT) / 2,
        });
      } else {
        visit(child, position);
      }
    }
  };
  visit(result, { x: 0, y: 0 });
  return centers;
}

export interface GroupBox {
  /** Top left corner, in diagram coordinates. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Nesting depth, 0 for top-level groups. */
  depth: number;
}

export interface MapLayout {
  centers: Map<string, Point>;
  boxes: Map<string, GroupBox>;
}

/**
 * A map of a large graph: each group packs its components in a grid and its subgroups
 * below them; groups are packed in rows. The boxes of the groups are computed here, so
 * that they can be drawn as plain shapes rather than compound nodes, which are slow to
 * create in large numbers.
 */
export function mapLayout(graph: GraphData): MapLayout {
  const groups = mapGroups(graph);
  const groupOf = mapGroupOf(graph);
  const known = new Set(groups.map((group) => group.id));
  const members = new Map<string | undefined, GraphNode[]>();
  for (const node of graph.nodes) {
    const id = groupOf(node);
    const key = id !== undefined && known.has(id) ? id : undefined;
    members.set(key, [...(members.get(key) ?? []), node]);
  }
  const children = new Map<string | undefined, GraphGroup[]>();
  for (const group of groups) {
    children.set(group.parentId, [...(children.get(group.parentId) ?? []), group]);
  }

  const centers = new Map<string, Point>();
  const boxes = new Map<string, GroupBox>();
  interface Block {
    width: number;
    height: number;
    place(x: number, y: number): void;
  }
  const grid = (nodes: readonly GraphNode[]): Block => {
    const columns = Math.max(1, Math.ceil(Math.sqrt(nodes.length * 1.5)));
    const rows = Math.ceil(nodes.length / columns);
    return {
      width: nodes.length === 0 ? 0 : columns * (NODE_WIDTH + GAP) - GAP,
      height: nodes.length === 0 ? 0 : rows * (NODE_HEIGHT + GAP) - GAP,
      place: (x, y) =>
        nodes.forEach((node, index) =>
          centers.set(node.id, {
            x: x + (index % columns) * (NODE_WIDTH + GAP) + NODE_WIDTH / 2,
            y: y + Math.floor(index / columns) * (NODE_HEIGHT + GAP) + NODE_HEIGHT / 2,
          }),
        ),
    };
  };
  const shelves = (blocks: readonly Block[], limit: number): Block => {
    const positions: Point[] = [];
    let x = 0;
    let y = 0;
    let row = 0;
    let width = 0;
    for (const block of blocks) {
      if (x > 0 && x + block.width > limit) {
        x = 0;
        y += row + GROUP_PADDING * 3;
        row = 0;
      }
      positions.push({ x, y });
      x += block.width + GROUP_PADDING * 3;
      row = Math.max(row, block.height);
      width = Math.max(width, x - GROUP_PADDING * 3);
    }
    return {
      width,
      height: blocks.length === 0 ? 0 : y + row,
      place: (left, top) =>
        blocks.forEach((block, index) => {
          const position = positions[index] ?? { x: 0, y: 0 };
          block.place(left + position.x, top + position.y);
        }),
    };
  };
  const blockOf = (group: GraphGroup, depth: number): Block => {
    const own = grid(members.get(group.id) ?? []);
    const nested = shelves(
      (children.get(group.id) ?? []).map((child) => blockOf(child, depth + 1)),
      Math.max(own.width, 3 * NODE_WIDTH),
    );
    const gap = own.height > 0 && nested.height > 0 ? GROUP_PADDING * 3 : 0;
    const width = Math.max(own.width, nested.width) + GROUP_PADDING * 2;
    const height = own.height + gap + nested.height + GROUP_PADDING * 3;
    return {
      width,
      height,
      place: (x, y) => {
        boxes.set(group.id, { x, y, width, height, depth });
        own.place(x + GROUP_PADDING, y + GROUP_PADDING * 2);
        nested.place(x + GROUP_PADDING, y + GROUP_PADDING * 2 + own.height + gap);
      },
    };
  };
  const blocks = [
    ...(children.get(undefined) ?? []).map((group) => blockOf(group, 0)),
    grid(members.get(undefined) ?? []),
  ].filter((block) => block.width > 0);
  const area = blocks.reduce((sum, block) => sum + block.width * block.height, 0);
  shelves(blocks, Math.max(Math.sqrt(area) * 1.6, ...blocks.map((block) => block.width))).place(
    0,
    0,
  );
  return { centers, boxes };
}

/** The boxes of a map: the graph's groups, or for a large neighborhood its distances. */
export function mapGroups(graph: GraphData): GraphGroup[] {
  if (graph.focusId === undefined) return [...graph.groups];
  const distances = [...new Set(graph.nodes.map((node) => node.distance ?? 0))].sort(
    (a, b) => a - b,
  );
  return distances.map((distance) => ({
    id: `distance:${distance}`,
    kind: 'none',
    name:
      distance === 0
        ? 'The component itself'
        : `${Math.abs(distance)} ${Math.abs(distance) === 1 ? 'step' : 'steps'} ${distance < 0 ? 'upstream' : 'downstream'}`,
  }));
}

export function mapGroupOf(graph: GraphData): (node: GraphNode) => string | undefined {
  return graph.focusId === undefined
    ? (node) => node.groupId
    : (node) => `distance:${node.distance ?? 0}`;
}

/** The routed path of every edge, from its start to its end, in diagram coordinates. */
export function routesFromElk(result: ElkNode): Map<string, Point[]> {
  const routes = new Map<string, Point[]>();
  const visit = (elk: ElkNode) => {
    for (const edge of elk.edges ?? []) {
      const section = edge.sections?.[0];
      if (!section || !edge.id.startsWith('edge:')) continue;
      routes.set(edge.id.slice('edge:'.length), [
        section.startPoint,
        ...(section.bendPoints ?? []),
        section.endPoint,
      ]);
    }
    for (const child of elk.children ?? []) visit(child);
  };
  visit(result);
  return routes;
}

/** A routed path in the terms of Cytoscape's segment edges. */
export interface Segments {
  /** "segments" with bends, "straight" without. */
  curve: 'segments' | 'straight';
  /** End points as offsets from the node centers, for example "100px -6px". */
  sourceEndpoint: string;
  targetEndpoint: string;
  /** Bends as positions along the line between the node centers... */
  weights: number[];
  /** ...and distances across it. */
  distances: number[];
}

export function segmentsFor(
  route: readonly Point[],
  source: Point,
  target: Point,
): Segments | undefined {
  const start = route[0];
  const end = route.at(-1);
  if (!start || !end || route.length < 2) return undefined;
  const offset = (point: Point, from: Point) =>
    `${round(point.x - from.x)}px ${round(point.y - from.y)}px`;
  const bends = route.slice(1, -1);
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const squared = dx * dx + dy * dy;
  const straight = bends.length === 0 || squared === 0;
  const length = Math.sqrt(squared);
  return {
    curve: straight ? 'straight' : 'segments',
    sourceEndpoint: offset(start, source),
    targetEndpoint: offset(end, target),
    weights: straight
      ? []
      : bends.map((point) =>
          Number((((point.x - source.x) * dx + (point.y - source.y) * dy) / squared).toFixed(4)),
        ),
    distances: straight
      ? []
      : bends.map((point) =>
          Number((((point.y - source.y) * dx - (point.x - source.x) * dy) / length).toFixed(1)),
        ),
  };
}

function round(value: number): string {
  return String(Number(value.toFixed(1)));
}
