import { layout, type ElkExtendedEdge, type ElkNode } from '../../shared/elk.ts';
import type { Side, View, ViewEdge, ViewGraph, ViewNode } from './views.ts';

export const BOX = { width: 244, height: 140 };
export const COMPACT_BOX = { width: 212, height: 96 };
export const DOMAIN_BOX = { width: 300, height: 164 };
export const FOCUS_BOX = { width: 280, height: 160 };

export interface Point {
  x: number;
  y: number;
}

export interface Placed {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Position in the whole drawing. */
  absolute: Point;
  parentId?: string;
}

export interface EdgeLabel {
  x: number;
  y: number;
  width: number;
  height: number;
  /** What happens, then how: the last line is the protocol summary. */
  lines: string[];
}

export interface Routed {
  id: string;
  points: Point[];
  label?: EdgeLabel;
}

export interface Laid {
  nodes: Map<string, Placed>;
  groups: Map<string, Placed>;
  edges: Map<string, Routed>;
}

/** Two lines for the overviews: "Sign in, Read balances, +3 more" and "[http ×5]". */
export function edgeLabelLines(edge: ViewEdge): string[] {
  const shown = edge.names.slice(0, 2).join(', ');
  const more = edge.names.length > 2 ? `, +${edge.names.length - 2} more` : '';
  return [shorten(shown + more, 38), `[${edge.summary}]`];
}

/** One name per line for the context view, which has room above and below each neighbor. */
export function stackedLabelLines(edge: ViewEdge): string[] {
  const shown = edge.names.slice(0, 2).map((name) => shorten(name, 28));
  const more = edge.names.length > 2 ? [`+${edge.names.length - 2} more`] : [];
  return [...shown, ...more, `[${edge.summary}]`];
}

function labelSize(lines: readonly string[]) {
  return {
    width: Math.ceil(Math.max(...lines.map((line) => line.length)) * 6.9) + 18,
    height: lines.length * 16 + 10,
  };
}

function shorten(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

function sizeOf(node: ViewNode) {
  if (node.type === 'domain') return DOMAIN_BOX;
  if (node.side === 'center') return FOCUS_BOX;
  return node.muted ? COMPACT_BOX : BOX;
}

export async function layoutView(graph: ViewGraph, view: View): Promise<Laid> {
  if (view.type === 'component') return layoutContext(graph);
  const groups = new Map<string, ElkNode>(
    graph.groups.map((group) => [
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
    },
    children: [],
    edges: [],
  };
  // A boundary takes the place of its first member in the model order, so callers listed
  // before it stay above it.
  for (const node of graph.nodes) {
    const group = node.groupId === undefined ? undefined : groups.get(node.groupId);
    if (group && !root.children?.includes(group)) root.children?.push(group);
    (group ?? root).children?.push({ id: `node:${node.id}`, ...sizeOf(node) });
  }
  const lineSets = new Map(graph.edges.map((edge) => [edge.id, edgeLabelLines(edge)]));
  root.edges = graph.edges.map((edge): ElkExtendedEdge => {
    const lines = lineSets.get(edge.id) ?? [];
    return {
      id: `edge:${edge.id}`,
      sources: [`node:${edge.source}`],
      targets: [`node:${edge.target}`],
      labels: [{ id: `label:${edge.id}`, text: lines.join('\n'), ...labelSize(lines) }],
    };
  });

  const result = await layout(root);
  const laid: Laid = { nodes: new Map(), groups: new Map(), edges: new Map() };
  const place = (elk: ElkNode, origin: Point, parentId: string | undefined) => {
    for (const child of elk.children ?? []) {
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
        laid.groups.set(placed.id, placed);
        place(child, absolute, placed.id);
      } else {
        laid.nodes.set(placed.id, placed);
      }
    }
  };
  place(result, { x: 0, y: 0 }, undefined);
  const collect = (elk: ElkNode) => {
    for (const edge of elk.edges ?? []) {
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
    for (const child of elk.children ?? []) collect(child);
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
function layoutContext(graph: ViewGraph): Laid {
  const laid: Laid = { nodes: new Map(), groups: new Map(), edges: new Map() };
  const focus = graph.nodes.find((node) => node.side === 'center');
  if (!focus) return laid;
  const bySide = (side: Side) => graph.nodes.filter((node) => node.side === side);
  const put = (node: ViewNode, x: number, y: number) => {
    const size = sizeOf(node);
    laid.nodes.set(node.id, { id: node.id, x, y, ...size, absolute: { x, y } });
  };
  put(focus, -FOCUS_BOX.width / 2, -FOCUS_BOX.height / 2);

  const rowWidth = (count: number) => count * BOX.width + Math.max(0, count - 1) * ROW_GAP;
  const row = (nodes: ViewNode[], y: number) => {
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
  const column = (nodes: ViewNode[], side: 1 | -1) => {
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
  const sides: Side[] = ['north', 'south', 'east', 'west'];
  for (const side of sides) {
    const edges = graph.edges
      .filter((edge) => {
        const other = edge.source === focus.id ? edge.target : edge.source;
        return graph.nodes.find((node) => node.id === other)?.side === side;
      })
      .map((edge) => {
        const other = laid.nodes.get(edge.source === focus.id ? edge.target : edge.source);
        return { edge, other: other as Placed };
      })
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
      let near: Point;
      let far: Point;
      let labelCenter: Point;
      const lines = stackedLabelLines(edge);
      const size = labelSize(lines);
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

/** An orthogonal path with rounded corners through the points. */
export function roundedPath(points: readonly Point[], radius = 10): string {
  if (points.length < 2) return '';
  const first = points[0] as Point;
  let path = `M${first.x},${first.y}`;
  for (let index = 1; index < points.length - 1; index++) {
    const previous = points[index - 1] as Point;
    const corner = points[index] as Point;
    const next = points[index + 1] as Point;
    const into = Math.min(radius, distance(previous, corner) / 2);
    const out = Math.min(radius, distance(corner, next) / 2);
    const before = towards(corner, previous, into);
    const after = towards(corner, next, out);
    path += ` L${before.x},${before.y} Q${corner.x},${corner.y} ${after.x},${after.y}`;
  }
  const last = points.at(-1) as Point;
  return `${path} L${last.x},${last.y}`;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function towards(from: Point, to: Point, length: number): Point {
  const total = distance(from, to) || 1;
  return {
    x: from.x + ((to.x - from.x) / total) * length,
    y: from.y + ((to.y - from.y) / total) * length,
  };
}
