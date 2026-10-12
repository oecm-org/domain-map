import { summarizeCounts, type Count } from '@domain-map/core';
import { domains, model } from '../../shared/data.ts';
import { layout, type ElkExtendedEdge, type ElkNode } from '../../shared/elk.ts';

export const CARD = { width: 240, height: 164 };
/** Room for the region name above its cards. */
const REGION_PADDING = { top: 92, side: 48, bottom: 48 };
/** The region of components without a domain. */
export const NO_DOMAIN = 'no-domain';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Region extends Rect {
  id: string;
  name: string;
  description: string;
  slot: number;
  members: string[];
}

export type RouteKind = 'call' | 'message' | 'data';

export interface Route {
  id: string;
  source: string;
  target: string;
  names: string[];
  summary: string;
  kind: RouteKind;
}

/** Interactions between two regions, drawn when zoomed out. */
export interface Band {
  id: string;
  source: string;
  target: string;
  count: number;
  summary: string;
}

export interface MapLayout {
  regions: Map<string, Region>;
  cards: Map<string, Rect & { regionId: string }>;
  routes: Route[];
  bands: Band[];
}

const MESSAGE_PROTOCOLS = new Set(['kafka', 'sns', 'sqs', 'amqp', 'mqtt', 'eventbridge']);
const DATA_PROTOCOLS = new Set(['sql', 's3', 'sftp', 'nfs', 'redis', 'file']);

function routeKind(protocols: Map<string, number>): RouteKind {
  const [top] = [...protocols].sort((a, b) => b[1] - a[1]);
  const protocol = top?.[0] ?? '';
  if (MESSAGE_PROTOCOLS.has(protocol)) return 'message';
  if (DATA_PROTOCOLS.has(protocol)) return 'data';
  return 'call';
}

function summary(protocols: Map<string, number>): string {
  const counts: Count[] = [...protocols].map(([value, count]) => ({ value, count }));
  return summarizeCounts(counts);
}

export function regionOf(componentId: string): string {
  return model.components.get(componentId)?.domainId ?? NO_DOMAIN;
}

/**
 * One stable layout for every zoom level: each domain is a region with its components laid
 * out top-down inside, and the regions are packed together like countries on a map. A
 * prototype can give some cards another size, for example to fit a store's tables.
 */
export async function layoutMap(
  options: { size?(componentId: string): { width: number; height: number } | undefined } = {},
): Promise<MapLayout> {
  const sizeOf = (id: string) => options.size?.(id) ?? CARD;
  const components = [...model.components.values()];
  const interactions = [...model.interactions.values()];

  const routesByPair = new Map<
    string,
    { source: string; target: string; names: string[]; protocols: Map<string, number> }
  >();
  const bandsByPair = new Map<
    string,
    { source: string; target: string; protocols: Map<string, number>; count: number }
  >();
  for (const interaction of interactions) {
    const { sourceId, targetId } = interaction;
    if (sourceId === targetId) continue;
    const key = `${sourceId}->${targetId}`;
    const route = routesByPair.get(key) ?? {
      source: sourceId,
      target: targetId,
      names: [] as string[],
      protocols: new Map<string, number>(),
    };
    routesByPair.set(key, route);
    route.names.push(interaction.name ?? interaction.id);
    route.protocols.set(interaction.protocol, (route.protocols.get(interaction.protocol) ?? 0) + 1);

    const from = regionOf(sourceId);
    const to = regionOf(targetId);
    if (from === to) continue;
    const bandKey = `${from}->${to}`;
    const band = bandsByPair.get(bandKey) ?? {
      source: from,
      target: to,
      protocols: new Map<string, number>(),
      count: 0,
    };
    bandsByPair.set(bandKey, band);
    band.count += 1;
    band.protocols.set(interaction.protocol, (band.protocols.get(interaction.protocol) ?? 0) + 1);
  }
  const routes: Route[] = [...routesByPair].map(([id, route]) => ({
    id,
    source: route.source,
    target: route.target,
    names: route.names,
    summary: summary(route.protocols),
    kind: routeKind(route.protocols),
  }));
  const bands: Band[] = [...bandsByPair].map(([id, band]) => ({
    id,
    source: band.source,
    target: band.target,
    count: band.count,
    summary: summary(band.protocols),
  }));

  const places = [
    ...domains.map((domain) => ({
      id: domain.id,
      name: domain.name,
      description: domain.description ?? '',
      slot: domain.slot,
    })),
    {
      id: NO_DOMAIN,
      name: 'Not in a domain',
      description: 'Shared pieces that no single domain owns.',
      slot: 0,
    },
  ]
    .map((place) => ({
      ...place,
      members: components.filter((c) => regionOf(c.id) === place.id).map((c) => c.id),
    }))
    .filter((place) => place.members.length > 0);

  const root: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'rectpacking',
      'elk.aspectRatio': '1.7',
      'elk.spacing.nodeNode': '40',
      'elk.expandNodes': 'true',
      'elk.padding': '[top=0,left=0,bottom=0,right=0]',
    },
    children: places.map((place) => {
      const members = new Set(place.members);
      const edges: ElkExtendedEdge[] = routes
        .filter((route) => members.has(route.source) && members.has(route.target))
        .map((route) => ({
          id: `edge:${route.id}`,
          sources: [`card:${route.source}`],
          targets: [`card:${route.target}`],
        }));
      return {
        id: `region:${place.id}`,
        layoutOptions: {
          'elk.algorithm': 'layered',
          'elk.direction': 'DOWN',
          'elk.padding': `[top=${REGION_PADDING.top},left=${REGION_PADDING.side},bottom=${REGION_PADDING.bottom},right=${REGION_PADDING.side}]`,
          'elk.spacing.nodeNode': '40',
          'elk.layered.spacing.nodeNodeBetweenLayers': '64',
          'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER',
          'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
        },
        children: place.members.map((id) => ({ id: `card:${id}`, ...sizeOf(id) })),
        edges,
      };
    }),
  };

  const result = await layout(root);
  const regions = new Map<string, Region>();
  const cards = new Map<string, Rect & { regionId: string }>();
  for (const child of result.children ?? []) {
    const place = places.find((item) => `region:${item.id}` === child.id);
    if (!place) continue;
    const region: Region = {
      ...place,
      x: child.x ?? 0,
      y: child.y ?? 0,
      width: child.width ?? 0,
      height: child.height ?? 0,
    };
    regions.set(place.id, region);
    // Packing stretches regions to fill their row; their cards move to the middle of the space.
    const inner = child.children ?? [];
    const left = Math.min(...inner.map((card) => card.x ?? 0));
    const right = Math.max(...inner.map((card) => (card.x ?? 0) + (card.width ?? CARD.width)));
    const top = Math.min(...inner.map((card) => card.y ?? 0));
    const bottom = Math.max(...inner.map((card) => (card.y ?? 0) + (card.height ?? CARD.height)));
    const shiftX = (region.width - (right - left)) / 2 - left;
    const room = region.height - REGION_PADDING.top - REGION_PADDING.bottom;
    const shiftY = REGION_PADDING.top + Math.max(0, (room - (bottom - top)) / 2) - top;
    for (const card of inner) {
      cards.set(card.id.slice('card:'.length), {
        x: region.x + (card.x ?? 0) + shiftX,
        y: region.y + (card.y ?? 0) + shiftY,
        width: card.width ?? CARD.width,
        height: card.height ?? CARD.height,
        regionId: place.id,
      });
    }
  }
  return { regions, cards, routes, bands };
}

export interface Arc {
  path: string;
  /** The middle of the curve, for its label. */
  middle: { x: number; y: number };
  end: { x: number; y: number };
  /** Direction at the end, in degrees, for the arrowhead. */
  angle: number;
}

/**
 * A gentle curve between the borders of two boxes. The bend always turns the same way
 * relative to the direction, so the two directions between one pair never overlap.
 */
export function arc(from: Rect, to: Rect, bend = 0.16): Arc {
  const a = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const b = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const normal = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
  const control = {
    x: (a.x + b.x) / 2 + normal.x * length * bend,
    y: (a.y + b.y) / 2 + normal.y * length * bend,
  };
  const start = borderPoint(from, control);
  const end = borderPoint(to, control, 6);
  const middle = {
    x: 0.25 * start.x + 0.5 * control.x + 0.25 * end.x,
    y: 0.25 * start.y + 0.5 * control.y + 0.25 * end.y,
  };
  const angle = (Math.atan2(end.y - control.y, end.x - control.x) * 180) / Math.PI;
  return {
    path: `M${start.x},${start.y} Q${control.x},${control.y} ${end.x},${end.y}`,
    middle,
    end,
    angle,
  };
}

/** Where the line from the box's center towards a point leaves the box, kept a gap away. */
function borderPoint(box: Rect, towards: { x: number; y: number }, gap = 2) {
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const dx = towards.x - center.x;
  const dy = towards.y - center.y;
  const scale = Math.min(
    dx === 0 ? Infinity : (box.width / 2 + gap) / Math.abs(dx),
    dy === 0 ? Infinity : (box.height / 2 + gap) / Math.abs(dy),
  );
  return { x: center.x + dx * scale, y: center.y + dy * scale };
}
