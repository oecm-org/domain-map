import type { GraphData, GraphEdge, GraphGroup, GraphNode } from '../graph.ts';

/** What runs from one row to one column: its interactions and the edges they belong to. */
export interface MatrixCell {
  count: number;
  edges: GraphEdge[];
}

export interface DomainMatrix {
  /** The domains, and the components without one, in the order of the graph. */
  domains: readonly GraphGroup[];
  /** The components of each domain, by name. */
  members: ReadonlyMap<string, readonly GraphNode[]>;
  /** The domain of each component. */
  domainOf: ReadonlyMap<string, string>;
  /** From a domain to a domain, by `cellKey(from, to)`. */
  cells: ReadonlyMap<string, MatrixCell>;
  /** From a component to a domain, by `cellKey(componentRow(id), to)`. */
  componentCells: ReadonlyMap<string, MatrixCell>;
  /** The largest count between two different domains, which the shading is relative to. */
  max: number;
}

/** The row of a component, told apart from a domain's row. */
export const componentRow = (id: string) => `component:${id}`;

/** The key of the cell from a row (a domain, or a component's row) to a domain. */
export const cellKey = (from: string, to: string) => `${from}~${to}`;

/** Splits a cell key, or returns undefined for one that is not. */
export function parseCell(key: string | undefined): { from: string; to: string } | undefined {
  const at = key?.lastIndexOf('~') ?? -1;
  if (!key || at <= 0 || at === key.length - 1) return undefined;
  return { from: key.slice(0, at), to: key.slice(at + 1) };
}

/**
 * Counts the interactions between the domains of a graph, from each calling domain to each
 * called one, and from each component to each domain. The graph is the one the filters keep.
 */
export function domainMatrix(graph: GraphData): DomainMatrix {
  const domains = graph.groups.filter((group) => group.kind !== 'resource');
  const domainOf = new Map<string, string>();
  const members = new Map<string, GraphNode[]>();
  for (const node of graph.nodes) {
    if (node.groupId === undefined) continue;
    domainOf.set(node.id, node.groupId);
    members.set(node.groupId, [...(members.get(node.groupId) ?? []), node]);
  }
  for (const list of members.values()) list.sort((a, b) => a.name.localeCompare(b.name));

  const cells = new Map<string, MatrixCell>();
  const componentCells = new Map<string, MatrixCell>();
  const add = (map: Map<string, MatrixCell>, key: string, edge: GraphEdge) => {
    const cell = map.get(key) ?? { count: 0, edges: [] };
    cell.count += edge.interactionIds.length;
    cell.edges.push(edge);
    map.set(key, cell);
  };
  for (const edge of graph.edges) {
    const from = domainOf.get(edge.sourceId);
    const to = domainOf.get(edge.targetId);
    if (from === undefined || to === undefined) continue;
    add(cells, cellKey(from, to), edge);
    add(componentCells, cellKey(componentRow(edge.sourceId), to), edge);
  }
  let max = 0;
  for (const [key, cell] of cells) {
    const parsed = parseCell(key);
    if (parsed && parsed.from !== parsed.to) max = Math.max(max, cell.count);
  }
  return { domains, members, domainOf, cells, componentCells, max };
}

/** How strongly a cell is shaded, from 0 (nothing) to 5 (the most), on a square-root scale. */
export function heat(count: number, max: number): number {
  if (count <= 0 || max <= 0) return 0;
  return Math.max(1, Math.min(5, Math.ceil(Math.sqrt(count / max) * 5)));
}
