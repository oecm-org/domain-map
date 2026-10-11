import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api.js';
import type { DerivedEdge, GraphData, GraphEdge, GraphGroup, GraphNode } from '../graph.ts';

export const NODE_WIDTH = 220;
export const NODE_HEIGHT = 76;
const LABEL_HEIGHT = 26;
const GROUP_PADDING = { top: 40, side: 16, bottom: 16 };
const GAP = 16;

/**
 * Up to this size every component and connection is laid out with ELK. Larger graphs are
 * drawn as a map of groups whose connections appear on demand, which keeps them responsive.
 */
export const FULL_LAYOUT_LIMIT = { nodes: 250, edges: 800 };

export type DiagramMode = 'full' | 'map';

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PlacedComponent extends Box {
  type: 'component';
  id: string;
  node: GraphNode;
  parentId?: string;
  /** The position in the whole diagram, for centering on it. */
  absolute: Point;
}

export interface PlacedGroup extends Box {
  type: 'group';
  id: string;
  group: GraphGroup;
  parentId?: string;
  depth: number;
  absolute: Point;
}

export interface RoutedEdge {
  key: string;
  sourceId: string;
  targetId: string;
  /** In diagram coordinates, from the source to the target. */
  points: Point[];
  label?: Box;
  edge?: GraphEdge;
  derived?: DerivedEdge;
}

export interface DiagramLayout {
  mode: DiagramMode;
  /** Groups before their members, as React Flow requires. */
  placed: (PlacedGroup | PlacedComponent)[];
  edges: RoutedEdge[];
}

export function modeFor(graph: GraphData): DiagramMode {
  const edges = graph.edges.length + graph.derivedEdges.length;
  return graph.nodes.length <= FULL_LAYOUT_LIMIT.nodes && edges <= FULL_LAYOUT_LIMIT.edges
    ? 'full'
    : 'map';
}

/** The text on a collapsed edge, for example "http ×5", or "kafka" for a single one. */
export function edgeSummary(edge: GraphEdge): string {
  return edge.protocols
    .map((item) => (item.count === 1 ? item.value : `${item.value} ×${item.count}`))
    .join(', ');
}

const groupKey = (id: string) => `group:${id}`;
const nodeKey = (id: string) => `node:${id}`;
const edgeKey = (key: string) => `edge:${key}`;

/**
 * The groups a full layout draws as boxes. Focus graphs have none: their columns are the
 * distances from the focus. Components without a domain or a deployment (channels,
 * external systems) are not boxed, so that the layout can put them next to their partners.
 */
export function diagramGroups(graph: GraphData): {
  groups: readonly GraphGroup[];
  groupOf: (node: GraphNode) => string | undefined;
} {
  if (graph.focusId !== undefined) return { groups: [], groupOf: () => undefined };
  const groups = graph.groups.filter((group) => group.kind !== 'none');
  const drawn = new Set(groups.map((group) => group.id));
  return {
    groups,
    groupOf: (node) =>
      node.groupId !== undefined && drawn.has(node.groupId) ? node.groupId : undefined,
  };
}

/** Builds the ELK input for a graph that is small enough for a full layout. */
export function toElk(graph: GraphData, nameOf: (id: string) => string): ElkNode {
  const focus = graph.focusId !== undefined;
  const { groups, groupOf } = diagramGroups(graph);
  const visible = new Set(graph.nodes.map((node) => node.id));

  const elkGroups = new Map<string, ElkNode>(
    groups.map((group) => [
      group.id,
      {
        id: groupKey(group.id),
        layoutOptions: {
          'elk.padding': `[top=${GROUP_PADDING.top},left=${GROUP_PADDING.side},bottom=${GROUP_PADDING.bottom},right=${GROUP_PADDING.side}]`,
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
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.spacing.nodeNodeBetweenLayers': '72',
      'elk.spacing.nodeNode': '28',
      'elk.spacing.edgeNode': '18',
      'elk.spacing.edgeEdge': '12',
      'elk.spacing.edgeLabel': '4',
      'elk.edgeLabels.placement': 'CENTER',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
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
    const groupId = groupOf(node);
    const container = (groupId === undefined ? undefined : elkGroups.get(groupId)) ?? root;
    container.children?.push({
      id: nodeKey(node.id),
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
      ...(focus
        ? { layoutOptions: { 'elk.partitioning.partition': String((node.distance ?? 0) + 10) } }
        : {}),
    });
  }

  const edges: ElkExtendedEdge[] = graph.edges.map((edge) => ({
    id: edgeKey(edge.key),
    sources: [nodeKey(edge.sourceId)],
    targets: [nodeKey(edge.targetId)],
    labels: [
      {
        id: `${edgeKey(edge.key)}:label`,
        text: edgeSummary(edge),
        ...labelSize(edgeSummary(edge)),
      },
    ],
  }));
  // A connection through a channel is only drawn when the channel itself is not shown.
  for (const derived of graph.derivedEdges) {
    if (visible.has(derived.channelId)) continue;
    const text = `via ${nameOf(derived.channelId)}`;
    edges.push({
      id: edgeKey(derived.key),
      sources: [nodeKey(derived.sourceId)],
      targets: [nodeKey(derived.targetId)],
      labels: [{ id: `${edgeKey(derived.key)}:label`, text, ...labelSize(text) }],
    });
  }
  root.edges = edges;
  return root;
}

/** Room for the text and the expand button of an edge label. */
function labelSize(text: string): { width: number; height: number } {
  return { width: Math.ceil(text.length * 7.2) + 34, height: LABEL_HEIGHT };
}

/** Turns the ELK result into placed groups, components and routed edges. */
export function fromElk(result: ElkNode, graph: GraphData): DiagramLayout {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const groups = new Map(diagramGroups(graph).groups.map((group) => [group.id, group]));
  const edges = new Map(graph.edges.map((edge) => [edge.key, edge]));
  const derived = new Map(graph.derivedEdges.map((edge) => [edge.key, edge]));

  const placed: DiagramLayout['placed'] = [];
  const place = (elk: ElkNode, parentId: string | undefined, origin: Point, depth: number) => {
    for (const child of elk.children ?? []) {
      const box = {
        x: child.x ?? 0,
        y: child.y ?? 0,
        width: child.width ?? 0,
        height: child.height ?? 0,
      };
      const absolute = { x: origin.x + box.x, y: origin.y + box.y };
      const group = groups.get(child.id.slice('group:'.length));
      const node = nodes.get(child.id.slice('node:'.length));
      if (child.id.startsWith('group:') && group) {
        placed.push({
          type: 'group',
          id: group.id,
          group,
          depth,
          absolute,
          ...box,
          ...parent(parentId),
        });
        place(child, group.id, absolute, depth + 1);
      } else if (child.id.startsWith('node:') && node) {
        placed.push({
          type: 'component',
          id: node.id,
          node,
          absolute,
          ...box,
          ...parent(parentId),
        });
      }
    }
  };
  place(result, undefined, { x: 0, y: 0 }, 0);

  // ELK lists edges in the group that contains them; with edgeCoords ROOT their coordinates
  // are absolute wherever they are listed.
  const routed: RoutedEdge[] = [];
  const seen = new Set<string>();
  const collect = (elk: ElkNode) => {
    for (const edge of elk.edges ?? []) {
      const section = edge.sections?.[0];
      if (seen.has(edge.id) || !section) continue;
      seen.add(edge.id);
      const key = edge.id.slice('edge:'.length);
      const item: RoutedEdge = {
        key,
        sourceId: (edge.sources[0] ?? '').slice('node:'.length),
        targetId: (edge.targets[0] ?? '').slice('node:'.length),
        points: [section.startPoint, ...(section.bendPoints ?? []), section.endPoint],
      };
      const label = edge.labels?.[0];
      if (label) {
        item.label = {
          x: label.x ?? 0,
          y: label.y ?? 0,
          width: label.width ?? 0,
          height: label.height ?? 0,
        };
      }
      const aggregated = edges.get(key);
      if (aggregated) item.edge = aggregated;
      const through = derived.get(key);
      if (through) item.derived = through;
      routed.push(item);
    }
    for (const child of elk.children ?? []) collect(child);
  };
  collect(result);
  return { mode: 'full', placed, edges: routed };
}

function parent(parentId: string | undefined): { parentId?: string } {
  return parentId === undefined ? {} : { parentId };
}

/**
 * Lays out a large graph without ELK: each group packs its components in a grid and its
 * subgroups below them, and groups are packed in rows. Connections are not routed; the
 * diagram draws those of one component on demand.
 */
export function mapLayout(graph: GraphData): DiagramLayout {
  const groups: GraphGroup[] =
    graph.focusId === undefined ? [...graph.groups] : distanceGroups(graph);
  const groupOf = (node: GraphNode) =>
    graph.focusId === undefined ? node.groupId : `distance:${node.distance ?? 0}`;
  const members = new Map<string | undefined, GraphNode[]>();
  for (const node of graph.nodes) {
    const id = groupOf(node);
    const known = id !== undefined && groups.some((group) => group.id === id) ? id : undefined;
    members.set(known, [...(members.get(known) ?? []), node]);
  }
  const children = new Map<string | undefined, GraphGroup[]>();
  for (const group of groups) {
    children.set(group.parentId, [...(children.get(group.parentId) ?? []), group]);
  }

  interface Block {
    width: number;
    height: number;
    /** Places the block's content at a position relative to its parent. */
    place(x: number, y: number, parentId: string | undefined, origin: Point, depth: number): void;
  }
  const placed: DiagramLayout['placed'] = [];

  const gridOf = (nodes: readonly GraphNode[]) => {
    const columns = Math.max(1, Math.ceil(Math.sqrt(nodes.length * 1.5)));
    const rows = Math.ceil(nodes.length / columns);
    return {
      width: nodes.length === 0 ? 0 : columns * (NODE_WIDTH + GAP) - GAP,
      height: nodes.length === 0 ? 0 : rows * (NODE_HEIGHT + GAP) - GAP,
      place: (x: number, y: number, parentId: string | undefined, origin: Point) =>
        nodes.forEach((node, index) => {
          const box = {
            x: x + (index % columns) * (NODE_WIDTH + GAP),
            y: y + Math.floor(index / columns) * (NODE_HEIGHT + GAP),
            width: NODE_WIDTH,
            height: NODE_HEIGHT,
          };
          placed.push({
            type: 'component',
            id: node.id,
            node,
            ...box,
            absolute: { x: origin.x + box.x, y: origin.y + box.y },
            ...parent(parentId),
          });
        }),
    };
  };

  /** Packs blocks in rows no wider than the limit. */
  const shelves = (blocks: readonly Block[], limit: number) => {
    const positions: Point[] = [];
    let x = 0;
    let y = 0;
    let rowHeight = 0;
    let width = 0;
    for (const block of blocks) {
      if (x > 0 && x + block.width > limit) {
        x = 0;
        y += rowHeight + GAP * 2;
        rowHeight = 0;
      }
      positions.push({ x, y });
      x += block.width + GAP * 2;
      rowHeight = Math.max(rowHeight, block.height);
      width = Math.max(width, x - GAP * 2);
    }
    return { positions, width, height: blocks.length === 0 ? 0 : y + rowHeight };
  };

  const blockOf = (group: GraphGroup): Block => {
    const grid = gridOf(members.get(group.id) ?? []);
    const subgroups = (children.get(group.id) ?? []).map(blockOf);
    const limit = Math.max(grid.width, 3 * (NODE_WIDTH + GAP));
    const packed = shelves(subgroups, limit);
    const inner = {
      width: Math.max(grid.width, packed.width, NODE_WIDTH),
      height: grid.height + (grid.height > 0 && packed.height > 0 ? GAP * 2 : 0) + packed.height,
    };
    return {
      width: inner.width + GROUP_PADDING.side * 2,
      height: inner.height + GROUP_PADDING.top + GROUP_PADDING.bottom,
      place: (x, y, parentId, origin, depth) => {
        const absolute = { x: origin.x + x, y: origin.y + y };
        placed.push({
          type: 'group',
          id: group.id,
          group,
          depth,
          x,
          y,
          width: inner.width + GROUP_PADDING.side * 2,
          height: inner.height + GROUP_PADDING.top + GROUP_PADDING.bottom,
          absolute,
          ...parent(parentId),
        });
        grid.place(GROUP_PADDING.side, GROUP_PADDING.top, group.id, absolute);
        const top = GROUP_PADDING.top + grid.height + (grid.height > 0 ? GAP * 2 : 0);
        subgroups.forEach((block, index) => {
          const position = packed.positions[index] ?? { x: 0, y: 0 };
          block.place(
            GROUP_PADDING.side + position.x,
            top + position.y,
            group.id,
            absolute,
            depth + 1,
          );
        });
      },
    };
  };

  const topBlocks = (children.get(undefined) ?? []).map(blockOf);
  const loose = gridOf(members.get(undefined) ?? []);
  const blocks: Block[] = [
    ...topBlocks,
    ...(loose.width > 0
      ? [
          {
            width: loose.width,
            height: loose.height,
            place: (x: number, y: number) => loose.place(x, y, undefined, { x: 0, y: 0 }),
          },
        ]
      : []),
  ];
  const area = blocks.reduce((sum, block) => sum + block.width * block.height, 0);
  const limit = Math.max(Math.sqrt(area) * 1.6, ...blocks.map((block) => block.width));
  const packed = shelves(blocks, limit);
  blocks.forEach((block, index) => {
    const position = packed.positions[index] ?? { x: 0, y: 0 };
    block.place(position.x, position.y, undefined, { x: 0, y: 0 }, 0);
  });
  return { mode: 'map', placed, edges: [] };
}

/** Columns of a large focus graph: upstream distances, the focus, downstream distances. */
function distanceGroups(graph: GraphData): GraphGroup[] {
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

/** Below this zoom level, the text of a full layout is hard to read. */
export const READABLE_ZOOM = 0.7;
const MARGIN = 16;

/** The area that a layout covers, including edges that run around groups. */
export function boundsOf(layout: DiagramLayout): Box {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  const include = (x: number, y: number, width = 0, height = 0) => {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x + width);
    bottom = Math.max(bottom, y + height);
  };
  for (const item of layout.placed)
    include(item.absolute.x, item.absolute.y, item.width, item.height);
  for (const edge of layout.edges) {
    for (const point of edge.points) include(point.x, point.y);
    if (edge.label) include(edge.label.x, edge.label.y, edge.label.width, edge.label.height);
  }
  if (left === Infinity) return { x: 0, y: 0, width: 1, height: 1 };
  return { x: left, y: top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) };
}

/**
 * Where the diagram starts. A full layout is shown whole when its text stays readable;
 * otherwise it starts on the left at a readable size, since the flow reads from left to
 * right. Maps are always shown whole.
 */
export function initialView(
  layout: DiagramLayout,
  viewport: { width: number; height: number },
): { x: number; y: number; zoom: number; whole: boolean } {
  const bounds = boundsOf(layout);
  const width = Math.max(1, viewport.width - MARGIN * 2);
  const height = Math.max(1, viewport.height - MARGIN * 2);
  const fit = Math.min(width / bounds.width, height / bounds.height);
  const zoom =
    layout.mode === 'map' || fit >= READABLE_ZOOM
      ? Math.min(1, fit)
      : Math.min(1, Math.max(fit, Math.min(READABLE_ZOOM, height / bounds.height)));
  const whole = bounds.width * zoom <= width + 0.5 && bounds.height * zoom <= height + 0.5;
  const x = whole
    ? (viewport.width - bounds.width * zoom) / 2 - bounds.x * zoom
    : MARGIN - bounds.x * zoom;
  const y =
    bounds.height * zoom <= height + 0.5
      ? (viewport.height - bounds.height * zoom) / 2 - bounds.y * zoom
      : MARGIN - bounds.y * zoom;
  return { x, y, zoom, whole };
}

/** An SVG path through the points of a routed edge. */
export function pathThrough(points: readonly Point[]): string {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' ');
}
