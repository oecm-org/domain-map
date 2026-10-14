import type { ElkExtendedEdge, ElkLayout, ElkNode } from '../../diagram/elk.ts';
import type { Box, Point } from '../../diagram/paths.ts';
import type { C4Edge, C4Node, C4View, Side } from './views.ts';

export const BOX = { width: 244, height: 140 };
export const COMPACT_BOX = { width: 212, height: 96 };
export const DOMAIN_BOX = { width: 300, height: 164 };
export const FOCUS_BOX = { width: 280, height: 160 };

/**
 * Up to this size every component and relationship is laid out with ELK. Larger graphs are
 * packed in a grid whose relationships appear for the component under the pointer.
 */
export const FULL_LAYOUT_LIMIT = { nodes: 250, edges: 800 };

export interface Placed extends Box {
  id: string;
  /** Position in the whole drawing. */
  absolute: Point;
  parentId?: string;
  /** Nesting depth of a boundary. */
  depth?: number;
}

export interface EdgeLabel extends Box {
  /** What happens, then how: the last line is the protocol summary. */
  lines: string[];
}

export interface Routed {
  id: string;
  points: Point[];
  label?: EdgeLabel;
}

export interface Laid {
  mode: 'full' | 'grid';
  /** Boundaries in the order they must be drawn: parents before children. */
  groups: Map<string, Placed>;
  nodes: Map<string, Placed>;
  edges: Map<string, Routed>;
}

export function layoutMode(view: C4View): Laid['mode'] {
  return view.nodes.length <= FULL_LAYOUT_LIMIT.nodes &&
    view.edges.length <= FULL_LAYOUT_LIMIT.edges
    ? 'full'
    : 'grid';
}

/** Two lines for the overviews: "Sign in, Read balances, +3 more" and "[http ×5]". */
export function edgeLabelLines(edge: C4Edge): string[] {
  const shown = edge.names.slice(0, 2).join(', ');
  const more = edge.names.length > 2 ? `, +${edge.names.length - 2} more` : '';
  return [shorten(shown + more, 38), `[${edge.summary}]`];
}

/** One name per line for the context view, which has room above and below each neighbor. */
export function stackedLabelLines(edge: C4Edge): string[] {
  const shown = edge.names.slice(0, 2).map((name) => shorten(name, 28));
  const more = edge.names.length > 2 ? [`+${edge.names.length - 2} more`] : [];
  return [...shown, ...more, `[${edge.summary}]`];
}

/** Room for the lines and the expand marker of a label. */
function labelSize(lines: readonly string[]) {
  return {
    width: Math.ceil(Math.max(...lines.map((line) => line.length)) * 6.9) + 34,
    height: lines.length * 16 + 10,
  };
}

function shorten(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

export function sizeOf(node: C4Node): { width: number; height: number } {
  if (node.type === 'domain') return DOMAIN_BOX;
  if (node.side === 'center') return FOCUS_BOX;
  return node.muted ? COMPACT_BOX : BOX;
}

export function layoutC4(view: C4View, elk: ElkLayout): Promise<Laid> {
  if (layoutMode(view) === 'grid') return Promise.resolve(gridLayout(view));
  if (view.kind === 'context') return Promise.resolve(layoutContext(view));
  return layoutLayered(view, elk);
}

/** Top to bottom with ELK; boundaries nest, and in focus graphs each distance is a layer. */
async function layoutLayered(view: C4View, elk: ElkLayout): Promise<Laid> {
  const focus = view.kind === 'neighborhood';
  const groups = new Map<string, ElkNode>(
    view.groups.map((group) => [
      group.id,
      {
        id: `group:${group.id}`,
        layoutOptions: { 'elk.padding': '[top=28,left=28,bottom=52,right=28]' },
        children: [],
      },
    ]),
  );
  const root: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.spacing.nodeNodeBetweenLayers': '44',
      'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER',
      'elk.spacing.nodeNode': '48',
      'elk.spacing.edgeNode': '28',
      'elk.spacing.edgeEdge': '16',
      'elk.spacing.edgeLabel': '6',
      'elk.edgeLabels.placement': 'CENTER',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.json.edgeCoords': 'ROOT',
      'elk.randomSeed': '3',
      ...(focus ? { 'elk.partitioning.activate': 'true' } : {}),
    },
    children: [],
    edges: [],
  };
  // A boundary takes the place of its first member in the model order, so that callers listed
  // before it stay above it. Nested boundaries go into their parents.
  const attach = (id: string): ElkNode => {
    const group = groups.get(id) as ElkNode;
    const parentId = view.groups.find((item) => item.id === id)?.parentId;
    const parent = parentId !== undefined && groups.has(parentId) ? attach(parentId) : root;
    if (!parent.children?.includes(group)) parent.children?.push(group);
    return group;
  };
  for (const group of view.groups) attach(group.id);
  for (const node of view.nodes) {
    const container =
      node.groupId !== undefined && groups.has(node.groupId) ? attach(node.groupId) : root;
    container.children?.push({
      id: `node:${node.id}`,
      ...sizeOf(node),
      ...(focus && node.node?.distance !== undefined
        ? { layoutOptions: { 'elk.partitioning.partition': String(node.node.distance + 10) } }
        : {}),
    });
  }
  const lineSets = new Map(view.edges.map((edge) => [edge.id, edgeLabelLines(edge)]));
  root.edges = view.edges.map((edge): ElkExtendedEdge => {
    const lines = lineSets.get(edge.id) ?? [];
    return {
      id: `edge:${edge.id}`,
      sources: [`node:${edge.source}`],
      targets: [`node:${edge.target}`],
      labels: [{ id: `label:${edge.id}`, text: lines.join('\n'), ...labelSize(lines) }],
    };
  });

  // ELK cannot always keep the layers by distance, for example when a boundary holds members of
  // several of them; the chart is then laid out without them rather than not at all.
  const result = await elk(root).catch((error: unknown) => {
    if (!focus) throw error;
    return elk(withoutPartitions(root));
  });
  const laid: Laid = { mode: 'full', groups: new Map(), nodes: new Map(), edges: new Map() };
  const place = (parent: ElkNode, origin: Point, parentId: string | undefined, depth: number) => {
    for (const child of parent.children ?? []) {
      const absolute = { x: origin.x + (child.x ?? 0), y: origin.y + (child.y ?? 0) };
      const placed: Placed = {
        id: child.id.replace(/^(node|group):/, ''),
        x: child.x ?? 0,
        y: child.y ?? 0,
        width: child.width ?? 0,
        height: child.height ?? 0,
        absolute,
        ...(parentId === undefined ? {} : { parentId }),
      };
      if (child.id.startsWith('group:')) {
        laid.groups.set(placed.id, { ...placed, depth });
        place(child, absolute, placed.id, depth + 1);
      } else {
        laid.nodes.set(placed.id, placed);
      }
    }
  };
  place(result, { x: 0, y: 0 }, undefined, 0);
  // ELK lists edges in the boundary that contains them; with edgeCoords ROOT their coordinates
  // are absolute wherever they are listed.
  const collect = (parent: ElkNode) => {
    for (const edge of parent.edges ?? []) {
      const section = edge.sections?.[0];
      if (!section) continue;
      const label = edge.labels?.[0];
      const id = edge.id.slice('edge:'.length);
      laid.edges.set(id, {
        id,
        points: [section.startPoint, ...(section.bendPoints ?? []), section.endPoint],
        ...(label
          ? {
              label: {
                x: label.x ?? 0,
                y: label.y ?? 0,
                width: label.width ?? 0,
                height: label.height ?? 0,
                lines: lineSets.get(id) ?? [],
              },
            }
          : {}),
      });
    }
    for (const child of parent.children ?? []) collect(child);
  };
  collect(result);
  return laid;
}

/** Room for a label between the component and its neighbors. */
const RING_Y = 165;
const RING_X = 260;
const ROW_GAP = 64;
const COLUMN_GAP = 24;
/** Space a column keeps from a row beside it: its labels sit on that side. */
const LABEL_ROOM = 250;

/**
 * Places the neighbors of one component around it, by side, with straight relationships and
 * each label next to the neighbor it belongs to. Lines from one side never cross.
 */
export function layoutContext(view: C4View): Laid {
  const laid: Laid = { mode: 'full', groups: new Map(), nodes: new Map(), edges: new Map() };
  const focus = view.nodes.find((node) => node.side === 'center');
  if (!focus) return laid;
  const bySide = (side: Side) => view.nodes.filter((node) => node.side === side);
  const put = (node: C4Node, x: number, y: number) => {
    laid.nodes.set(node.id, { id: node.id, x, y, ...sizeOf(node), absolute: { x, y } });
  };
  put(focus, -FOCUS_BOX.width / 2, -FOCUS_BOX.height / 2);

  const rowWidth = (count: number) => count * BOX.width + Math.max(0, count - 1) * ROW_GAP;
  const row = (nodes: C4Node[], y: number) => {
    let x = -rowWidth(nodes.length) / 2;
    for (const node of nodes) {
      put(node, x, y);
      x += BOX.width + ROW_GAP;
    }
  };
  const north = bySide('north');
  const south = bySide('south');
  const northY = -FOCUS_BOX.height / 2 - RING_Y - BOX.height;
  const southY = FOCUS_BOX.height / 2 + RING_Y;
  row(north, northY);
  row(south, southY);

  // A column moves out past a row it would otherwise run into.
  const column = (nodes: C4Node[], side: 1 | -1) => {
    const height = nodes.length * BOX.height + Math.max(0, nodes.length - 1) * COLUMN_GAP;
    const top = -height / 2;
    let inner = FOCUS_BOX.width / 2 + RING_X;
    if (top + height > southY && south.length > 0)
      inner = Math.max(inner, rowWidth(south.length) / 2 + LABEL_ROOM);
    if (top < northY + BOX.height && north.length > 0)
      inner = Math.max(inner, rowWidth(north.length) / 2 + LABEL_ROOM);
    let y = top;
    for (const node of nodes) {
      put(node, side === 1 ? inner : -inner - BOX.width, y);
      y += BOX.height + COLUMN_GAP;
    }
  };
  column(bySide('east'), 1);
  column(bySide('west'), -1);

  // Each side of the focus spreads its ends in the order of the neighbors, so lines never cross.
  const center = laid.nodes.get(focus.id) as Placed;
  const sideOf = new Map(view.nodes.map((node) => [node.id, node.side]));
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const edges = view.edges
      .map((edge) => ({ edge, otherId: edge.source === focus.id ? edge.target : edge.source }))
      .filter(({ otherId }) => sideOf.get(otherId) === side)
      .map(({ edge, otherId }) => ({ edge, other: laid.nodes.get(otherId) as Placed }))
      .sort((a, b) =>
        side === 'north' || side === 'south'
          ? a.other.x - b.other.x || a.edge.id.localeCompare(b.edge.id)
          : a.other.y - b.other.y || a.edge.id.localeCompare(b.edge.id),
      );
    edges.forEach(({ edge, other }, index) => {
      const share = (index + 1) / (edges.length + 1);
      // Two arrows between the same pair sit a little apart.
      const twin = edges.some((item) => item.other.id === other.id && item.edge.id !== edge.id);
      const offset = twin ? (edge.source === focus.id ? -10 : 10) : 0;
      const lines = stackedLabelLines(edge);
      const size = labelSize(lines);
      let near: Point;
      let far: Point;
      let labelCenter: Point;
      switch (side) {
        case 'north':
          near = { x: center.x + center.width * share, y: center.y };
          far = { x: other.x + other.width / 2 + offset, y: other.y + other.height };
          labelCenter = { x: far.x, y: far.y + 14 + size.height / 2 };
          break;
        case 'south':
          near = { x: center.x + center.width * share, y: center.y + center.height };
          far = { x: other.x + other.width / 2 + offset, y: other.y };
          labelCenter = { x: far.x, y: far.y - 18 - size.height / 2 };
          break;
        case 'east':
          near = { x: center.x + center.width, y: center.y + center.height * share };
          far = { x: other.x, y: other.y + other.height / 2 + offset };
          labelCenter = { x: far.x - 18 - size.width / 2, y: far.y };
          break;
        default:
          near = { x: center.x, y: center.y + center.height * share };
          far = { x: other.x + other.width, y: other.y + other.height / 2 + offset };
          labelCenter = { x: far.x + 18 + size.width / 2, y: far.y };
      }
      if (offset !== 0) {
        const away = Math.sign(offset);
        if (side === 'north' || side === 'south') labelCenter.x += away * (size.width / 2 + 4);
        else labelCenter.y += away * (size.height / 2 + 4);
      }
      laid.edges.set(edge.id, {
        id: edge.id,
        points: edge.source === focus.id ? [near, far] : [far, near],
        label: {
          x: labelCenter.x - size.width / 2,
          y: labelCenter.y - size.height / 2,
          ...size,
          lines,
        },
      });
    });
  }
  return laid;
}

const GRID_GAP = 16;
const GRID_PADDING = { top: 28, side: 20, bottom: 48 };

/**
 * Lays out a large graph without ELK: each boundary packs its components in a grid and its
 * nested boundaries below them, and boundaries are packed in rows. Relationships are not
 * routed; the diagram draws those of one component on demand.
 */
export function gridLayout(view: C4View): Laid {
  const laid: Laid = { mode: 'grid', groups: new Map(), nodes: new Map(), edges: new Map() };
  const box = COMPACT_BOX;
  const members = new Map<string | undefined, C4Node[]>();
  for (const node of view.nodes) {
    const key = node.groupId;
    members.set(key, [...(members.get(key) ?? []), node]);
  }
  const children = new Map<string | undefined, string[]>();
  for (const group of view.groups) {
    const parent =
      group.parentId !== undefined && view.groups.some((item) => item.id === group.parentId)
        ? group.parentId
        : undefined;
    children.set(parent, [...(children.get(parent) ?? []), group.id]);
  }

  interface Block {
    width: number;
    height: number;
    place(x: number, y: number, parentId: string | undefined, origin: Point, depth: number): void;
  }
  const gridOf = (nodes: readonly C4Node[]) => {
    const columns = Math.max(1, Math.ceil(Math.sqrt(nodes.length * 1.5)));
    const rows = Math.ceil(nodes.length / columns);
    return {
      width: nodes.length === 0 ? 0 : columns * (box.width + GRID_GAP) - GRID_GAP,
      height: nodes.length === 0 ? 0 : rows * (box.height + GRID_GAP) - GRID_GAP,
      place: (x: number, y: number, parentId: string | undefined, origin: Point) =>
        nodes.forEach((node, index) => {
          const placed = {
            x: x + (index % columns) * (box.width + GRID_GAP),
            y: y + Math.floor(index / columns) * (box.height + GRID_GAP),
            ...box,
          };
          laid.nodes.set(node.id, {
            id: node.id,
            ...placed,
            absolute: { x: origin.x + placed.x, y: origin.y + placed.y },
            ...(parentId === undefined ? {} : { parentId }),
          });
        }),
    };
  };
  const shelves = (blocks: readonly Block[], limit: number) => {
    const positions: Point[] = [];
    let x = 0;
    let y = 0;
    let rowHeight = 0;
    let width = 0;
    for (const block of blocks) {
      if (x > 0 && x + block.width > limit) {
        x = 0;
        y += rowHeight + GRID_GAP * 2;
        rowHeight = 0;
      }
      positions.push({ x, y });
      x += block.width + GRID_GAP * 2;
      rowHeight = Math.max(rowHeight, block.height);
      width = Math.max(width, x - GRID_GAP * 2);
    }
    return { positions, width, height: blocks.length === 0 ? 0 : y + rowHeight };
  };
  const blockOf = (groupId: string): Block => {
    const grid = gridOf(members.get(groupId) ?? []);
    const nested = (children.get(groupId) ?? []).map(blockOf);
    const packed = shelves(nested, Math.max(grid.width, 3 * (box.width + GRID_GAP)));
    const inner = {
      width: Math.max(grid.width, packed.width, box.width),
      height:
        grid.height + (grid.height > 0 && packed.height > 0 ? GRID_GAP * 2 : 0) + packed.height,
    };
    const width = inner.width + GRID_PADDING.side * 2;
    const height = inner.height + GRID_PADDING.top + GRID_PADDING.bottom;
    return {
      width,
      height,
      place: (x, y, parentId, origin, depth) => {
        const absolute = { x: origin.x + x, y: origin.y + y };
        laid.groups.set(groupId, {
          id: groupId,
          x,
          y,
          width,
          height,
          absolute,
          depth,
          ...(parentId === undefined ? {} : { parentId }),
        });
        grid.place(GRID_PADDING.side, GRID_PADDING.top, groupId, absolute);
        const top = GRID_PADDING.top + grid.height + (grid.height > 0 ? GRID_GAP * 2 : 0);
        nested.forEach((block, index) => {
          const position = packed.positions[index] ?? { x: 0, y: 0 };
          block.place(
            GRID_PADDING.side + position.x,
            top + position.y,
            groupId,
            absolute,
            depth + 1,
          );
        });
      },
    };
  };
  const loose = gridOf(members.get(undefined) ?? []);
  const blocks: Block[] = [
    ...(children.get(undefined) ?? []).map(blockOf),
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
  return laid;
}

/** The same graph without layers by distance. */
function withoutPartitions(node: ElkNode): ElkNode {
  const { layoutOptions, children, ...rest } = node;
  return {
    ...rest,
    layoutOptions: Object.fromEntries(
      Object.entries(layoutOptions ?? {}).filter(([key]) => !key.startsWith('elk.partitioning')),
    ),
    ...(children ? { children: children.map(withoutPartitions) } : {}),
  };
}
