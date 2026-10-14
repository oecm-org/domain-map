import type { FieldFacts, StoreFacts } from '@domain-map/core';
import type { ElkExtendedEdge, ElkLayout, ElkNode } from '../../diagram/elk.ts';
import type { Box, Point } from '../../diagram/paths.ts';
import type { DataScope } from '../scope.ts';

export const TABLE = { width: 280, header: 42, row: 23, bottom: 8 };
export const PILL = { width: 196, height: 46 };
const STORE_PADDING = { top: 74, side: 30, bottom: 30 };

export interface PlacedTable extends Box {
  id: string;
  rows: FieldFacts[];
}

export interface PlacedFrame extends Box {
  id: string;
}

export interface PlacedEdge {
  id: string;
  points: Point[];
  /** Where a label fits, when the route knows a better place than its middle. */
  label?: Point;
}

export interface ErLayout {
  bounds: Box;
  stores: PlacedFrame[];
  tables: Map<string, PlacedTable>;
  pills: Map<string, Box>;
  /** Routes of the links between tables, from the referencing field to the referenced one. */
  links: Map<string, PlacedEdge>;
  /** Routes from each component to each table it reads or writes. */
  access: Map<string, PlacedEdge>;
}

export interface ErOptions {
  stores: readonly StoreFacts[];
  keysOnly: boolean;
  showUsers: boolean;
}

/** The fields drawn for a table: all of them, or only those that identify or point. */
export function shownRows(scope: DataScope, id: string, keysOnly: boolean): FieldFacts[] {
  const facts = scope.entity(id);
  if (!facts) return [];
  if (!keysOnly) return facts.fields;
  const pointedAt = new Set(facts.linkedFrom.flatMap((link) => link.toFields));
  return facts.fields.filter(
    (field) =>
      field.primary || field.unique || field.pointsTo !== undefined || pointedAt.has(field.name),
  );
}

export function rowY(table: PlacedTable, field: string): number {
  const index = table.rows.findIndex((row) => row.name === field);
  return table.y + TABLE.header + (Math.max(index, 0) + 0.5) * TABLE.row;
}

export const accessKey = (componentId: string, entityId: string) => `${componentId}->${entityId}`;

/**
 * Tables inside their store, readers and writers to the left, and every link inside a store
 * from the referenced table to the referencing one, so tables that others point to come
 * first. Links leave and enter at the rows of their fields. Links across stores are routed
 * afterwards, so the stores can sit below each other: through the gap between the two stores
 * when both tables have a free side on that row and the stores are apart, and around the
 * right of everything otherwise.
 */
export async function layoutEr(
  scope: DataScope,
  elk: ElkLayout,
  options: ErOptions,
): Promise<ErLayout> {
  const entityIds = new Set(options.stores.flatMap((store) => store.entities));
  const links = scope.links.filter(
    (link) => entityIds.has(link.fromEntityId) && entityIds.has(link.toEntityId),
  );
  const access = scope.access.filter((item) => entityIds.has(item.entityId));
  const rows = new Map(
    [...entityIds].map((id) => [id, shownRows(scope, id, options.keysOnly)] as const),
  );
  const height = (id: string) =>
    TABLE.header + (rows.get(id)?.length ?? 0) * TABLE.row + TABLE.bottom;
  const portY = (id: string, field: string) => {
    const list = rows.get(id) ?? [];
    const index = Math.max(
      list.findIndex((row) => row.name === field),
      0,
    );
    return TABLE.header + (index + 0.5) * TABLE.row;
  };

  const ports = new Map<string, { id: string; side: 'EAST' | 'WEST'; y: number }[]>();
  const addPort = (entityId: string, field: string, side: 'EAST' | 'WEST') => {
    const id = `port:${entityId}:${field}:${side}`;
    const list = ports.get(entityId) ?? [];
    if (!list.some((port) => port.id === id)) list.push({ id, side, y: portY(entityId, field) });
    ports.set(entityId, list);
    return id;
  };

  const edges: ElkExtendedEdge[] = [];
  for (const link of links) {
    if (link.crossStore) continue;
    edges.push({
      id: `link:${link.id}`,
      sources: [addPort(link.toEntityId, link.toFields[0] ?? '', 'EAST')],
      targets: [addPort(link.fromEntityId, link.fromFields[0] ?? '', 'WEST')],
    });
  }
  const users = options.showUsers ? [...new Set(access.map((item) => item.componentId))] : [];
  if (options.showUsers) {
    for (const item of access) {
      edges.push({
        id: `access:${accessKey(item.componentId, item.entityId)}`,
        sources: [`pill:${item.componentId}`],
        targets: [`table:${item.entityId}`],
      });
    }
  }

  const tableNode = (id: string): ElkNode => ({
    id: `table:${id}`,
    width: TABLE.width,
    height: height(id),
    layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
    ports: (ports.get(id) ?? []).map((port) => ({
      id: port.id,
      width: 1,
      height: 1,
      x: port.side === 'EAST' ? TABLE.width : -1,
      y: port.y,
      layoutOptions: { 'elk.port.side': port.side },
    })),
  });

  const graph: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '34',
      'elk.layered.spacing.nodeNodeBetweenLayers': '84',
      'elk.spacing.edgeNode': '18',
      'elk.spacing.edgeEdge': '10',
      'elk.layered.spacing.edgeNodeBetweenLayers': '20',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.json.shapeCoords': 'ROOT',
      'elk.json.edgeCoords': 'ROOT',
    },
    children: [
      ...users.map((id) => ({ id: `pill:${id}`, width: PILL.width, height: PILL.height })),
      ...options.stores.map((store) => ({
        id: `store:${store.id}`,
        layoutOptions: {
          'elk.padding': `[top=${STORE_PADDING.top},left=${STORE_PADDING.side},bottom=${STORE_PADDING.bottom},right=${STORE_PADDING.side}]`,
        },
        // A store without tables still needs room for its name.
        ...(store.entities.length === 0 ? { width: TABLE.width, height: 40 } : {}),
        children: store.entities.map(tableNode),
      })),
    ],
    edges,
  };

  const result = await elk(graph);
  const boxOf = (node: ElkNode): Box => ({
    x: node.x ?? 0,
    y: node.y ?? 0,
    width: node.width ?? 0,
    height: node.height ?? 0,
  });
  const placedStores: PlacedFrame[] = [];
  const tables = new Map<string, PlacedTable>();
  const pills = new Map<string, Box>();
  const storeOf = new Map<string, string>();
  for (const child of result.children ?? []) {
    if (child.id.startsWith('pill:')) {
      pills.set(child.id.slice('pill:'.length), boxOf(child));
      continue;
    }
    const storeId = child.id.slice('store:'.length);
    placedStores.push({ id: storeId, ...boxOf(child) });
    for (const table of child.children ?? []) {
      const id = table.id.slice('table:'.length);
      tables.set(id, { id, rows: rows.get(id) ?? [], ...boxOf(table) });
      storeOf.set(id, storeId);
    }
  }

  const routes = new Map<string, PlacedEdge>();
  const collect = (node: ElkNode) => {
    for (const edge of node.edges ?? []) {
      const section = edge.sections?.[0];
      if (!section) continue;
      routes.set(edge.id, {
        id: edge.id,
        points: [section.startPoint, ...(section.bendPoints ?? []), section.endPoint],
      });
    }
    for (const child of node.children ?? []) collect(child);
  };
  collect(result);

  const linkRoutes = new Map<string, PlacedEdge>();
  const accessRoutes = new Map<string, PlacedEdge>();
  for (const [id, route] of routes) {
    if (id.startsWith('link:')) linkRoutes.set(id.slice('link:'.length), route);
    else if (id.startsWith('access:')) accessRoutes.set(id.slice('access:'.length), route);
  }

  // Across stores: out of the side of each table that has nothing else on that row, along
  // the inside edge of its store, and through the gap between the two stores. When there is no
  // such way, around the right of everything.
  const frames = new Map(placedStores.map((frame) => [frame.id, frame]));
  const byStore = new Map<string, PlacedTable[]>();
  for (const table of tables.values()) {
    const storeId = storeOf.get(table.id) ?? '';
    const list = byStore.get(storeId);
    if (list) list.push(table);
    else byStore.set(storeId, [table]);
  }
  const freeSide = (table: PlacedTable, y: number): 'EAST' | 'WEST' | undefined => {
    const row = (byStore.get(storeOf.get(table.id) ?? '') ?? []).filter(
      (other) => other !== table && y >= other.y - 6 && y <= other.y + other.height + 6,
    );
    if (!row.some((other) => other.x < table.x)) return 'WEST';
    if (!row.some((other) => other.x > table.x)) return 'EAST';
    return undefined;
  };
  const outside = Math.max(0, ...placedStores.map((box) => box.x + box.width));
  let lane = 0;
  let around = 0;
  for (const link of links) {
    if (!link.crossStore) continue;
    const from = tables.get(link.toEntityId);
    const to = tables.get(link.fromEntityId);
    const fromFrame = frames.get(storeOf.get(link.toEntityId) ?? '');
    const toFrame = frames.get(storeOf.get(link.fromEntityId) ?? '');
    if (!from || !to || !fromFrame || !toFrame) continue;
    const fromY = rowY(from, link.toFields[0] ?? '');
    const toY = rowY(to, link.fromFields[0] ?? '');
    const fromSide = freeSide(from, fromY);
    const toSide = freeSide(to, toY);
    const [upper, lower] = fromFrame.y < toFrame.y ? [fromFrame, toFrame] : [toFrame, fromFrame];
    const apart = upper.y + upper.height < lower.y;
    if (fromSide && toSide && apart) {
      const channel = (frame: PlacedFrame, side: 'EAST' | 'WEST') =>
        side === 'WEST' ? frame.x + 14 + lane * 8 : frame.x + frame.width - 14 - lane * 8;
      const edge = (table: PlacedTable, side: 'EAST' | 'WEST') =>
        side === 'WEST' ? table.x : table.x + table.width;
      const gap = (upper.y + upper.height + lower.y) / 2;
      const fromX = channel(fromFrame, fromSide);
      const toX = channel(toFrame, toSide);
      lane += 1;
      linkRoutes.set(link.id, {
        id: link.id,
        points: simplify([
          { x: edge(from, fromSide), y: fromY },
          { x: fromX, y: fromY },
          { x: fromX, y: gap },
          { x: toX, y: gap },
          { x: toX, y: toY },
          { x: edge(to, toSide), y: toY },
        ]),
        label: { x: toX + 10, y: gap + 4 },
      });
      continue;
    }
    const x = outside + 28 + around * 14;
    around += 1;
    linkRoutes.set(link.id, {
      id: link.id,
      points: [
        { x: from.x + from.width, y: fromY },
        { x, y: fromY },
        { x, y: toY },
        { x: to.x + to.width, y: toY },
      ],
    });
  }

  const all = [...placedStores, ...pills.values()];
  const left = Math.min(...all.map((box) => box.x));
  const top = Math.min(...all.map((box) => box.y));
  const right = Math.max(...all.map((box) => box.x + box.width), outside + 28 + around * 14);
  const bottom = Math.max(...all.map((box) => box.y + box.height));
  return {
    bounds:
      all.length === 0
        ? { x: 0, y: 0, width: 1, height: 1 }
        : { x: left, y: top, width: right - left, height: bottom - top },
    stores: placedStores,
    tables,
    pills,
    links: linkRoutes,
    access: accessRoutes,
  };
}

/** Drops repeated points and points in the middle of a straight run. */
function simplify(points: Point[]): Point[] {
  const unique = points.filter(
    (point, index) =>
      index === 0 || point.x !== points[index - 1]?.x || point.y !== points[index - 1]?.y,
  );
  return unique.filter((point, index) => {
    const before = unique[index - 1];
    const after = unique[index + 1];
    if (!before || !after) return true;
    return !(
      (before.x === point.x && point.x === after.x) ||
      (before.y === point.y && point.y === after.y)
    );
  });
}
