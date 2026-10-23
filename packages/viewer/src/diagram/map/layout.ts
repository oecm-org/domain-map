import type { Count } from '@domain-map/core';
import type { GraphData, GraphEdge } from '../../graph/graph.ts';
import type { ElkExtendedEdge, ElkLayout, ElkNode } from '../elk.ts';
import { boundsOf, type Box, type Point } from '../paths.ts';

/** The size of a component card. */
export const CARD = { width: 240, height: 164 };
/** Room for the region name above its cards. */
export const REGION_PADDING = { top: 92, side: 48, bottom: 48 };
/** Room for a system's name above its cards, and around them inside its frame. */
export const SYSTEM_PADDING = { top: 52, side: 24, bottom: 24 };
/** Space between cards, and between regions. */
const GAP = 40;
/**
 * The room between regions: zoomed out to the domains, the band between two neighbours needs it
 * to show beyond its label, which keeps its size on screen.
 */
const REGION_GAP = 300;
/** The group that buildGraph puts components without a domain in. */
export const NO_DOMAIN = 'no-domain';
/**
 * Up to this many components, each region lays out its cards in layers along the
 * interactions between them. Larger maps pack the cards of a region in a grid.
 */
export const LAYERED_LIMIT = 400;
/**
 * Beyond this many lines between components, a map is crowded: drawn whole, its lines and bands
 * hide one another and the regions, so it draws them on demand, like a map too large to lay out
 * in layers.
 */
export const CROWDED_LINES = 150;

/** One domain, or the components without a domain. */
export interface MapRegion extends Box {
  id: string;
  name: string;
  description?: string;
  /** Whether the region is a domain, not the place of components without one. */
  domain: boolean;
  /** Its components, in dataset order. */
  members: readonly string[];
}

/** Where a component stands. */
export interface MapCard extends Box {
  id: string;
  regionId: string;
}

/**
 * The frame of a system around its cards, inside a region. A system whose components serve
 * several domains has a frame in each of their regions.
 */
export interface MapSystem extends Box {
  /** "<region>|<system>" */
  key: string;
  systemId: string;
  name: string;
  regionId: string;
  /** Its components in the region, in dataset order. */
  members: readonly string[];
}

/** One picture for every zoom level and every page; filters only hide cards. */
/**
 * How each region arranges its cards: in layers along the interactions inside it, in a grid, or
 * mixed, the cards that call one another in layers and the others in a grid below them.
 */
export type Arrangement = 'mixed' | 'layered' | 'grid';

export interface MapLayout {
  /** Whole, or as a large map whose regions hold grids and whose lines are drawn on demand. */
  mode: 'layered' | 'grid';
  /** How the regions arranged their cards; always a grid on a large map. */
  arrangement: Arrangement;
  regions: ReadonlyMap<string, MapRegion>;
  cards: ReadonlyMap<string, MapCard>;
  /** The frames of systems, by key. */
  systems: ReadonlyMap<string, MapSystem>;
  bounds: Box;
}

/**
 * Lays out the map of a graph, which should hold every component of the dataset: one region
 * per domain, plus one for components without a domain, packed together like countries. Inside
 * a region the cards stand as the arrangement says (mixed by default), or in a grid when the
 * map is large. Packing stretches regions to fill their row; their cards move to the middle of
 * the space.
 */
export async function layoutMap(
  graph: GraphData,
  elk: ElkLayout,
  /** A size for cards that need more room than the usual one, such as data stores. */
  size: (componentId: string) => Size | undefined = () => undefined,
  arrangement: Arrangement = 'mixed',
): Promise<MapLayout> {
  const mode: MapLayout['mode'] = graph.nodes.length <= LAYERED_LIMIT ? 'layered' : 'grid';
  const sizeOf = (id: string): Size => size(id) ?? CARD;
  const members = new Map<string, string[]>();
  for (const node of graph.nodes) {
    const regionId = node.groupId ?? NO_DOMAIN;
    const list = members.get(regionId);
    if (list) list.push(node.id);
    else members.set(regionId, [node.id]);
  }
  const places = graph.groups
    .filter((group) => members.has(group.id))
    .map((group) => ({
      id: group.id,
      name: group.name,
      domain: group.kind === 'domain',
      ...(group.description !== undefined ? { description: group.description } : {}),
      members: members.get(group.id) ?? [],
    }));

  const arranged: Arrangement = mode === 'grid' ? 'grid' : arrangement;
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  // The cards of a grid stand by kind, then by name, so that like stands with like.
  const tidy = (ids: readonly string[]) => [...ids].sort((a, b) => tidyOrder(nodes, a, b));
  const innerEdges = (members: readonly string[]): ElkExtendedEdge[] => {
    const inside = new Set(members);
    return graph.edges
      .filter(
        (edge) =>
          edge.sourceId !== edge.targetId && inside.has(edge.sourceId) && inside.has(edge.targetId),
      )
      .map((edge) => ({
        id: `edge:${edge.key}`,
        sources: [`card:${edge.sourceId}`],
        targets: [`card:${edge.targetId}`],
      }));
  };
  const layered = (padding: string) => ({
    'elk.algorithm': 'layered',
    'elk.direction': 'DOWN',
    'elk.padding': padding,
    'elk.spacing.nodeNode': String(GAP),
    'elk.layered.spacing.nodeNodeBetweenLayers': '64',
    'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER',
    'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    'elk.randomSeed': '3',
  });

  const standsBack = (id: string) => nodes.get(id)?.background === true;
  // Mixed: each chain of cards linked by interactions inside their region is laid out in layers,
  // as a tile of its own. Retired and peripheral cards stay out of the chains and stand last,
  // so that the map of the system, which leaves them out, has no gaps between the others.
  const chainsOf = async (key: string, ids: readonly string[]): Promise<Block[]> => {
    const core = ids.filter((id) => !standsBack(id));
    const edges = innerEdges(core);
    const groups = linkedGroups(core, edges);
    if (groups.length === 0) return [];
    const linked = groups.flat();
    const result = await elk({
      id: `chains:${key}`,
      layoutOptions: layered('[top=0,left=0,bottom=0,right=0]'),
      children: linked.map((id) => ({ id: `card:${id}`, ...sizeOf(id) })),
      edges,
    });
    const at = new Map(
      (result.children ?? []).map((card) => [
        card.id.slice('card:'.length),
        { x: card.x ?? 0, y: card.y ?? 0 },
      ]),
    );
    return groups.map((group) => {
      const boxes = group.map((id) => ({ ...(at.get(id) ?? { x: 0, y: 0 }), ...sizeOf(id) }));
      const box = boundsOf(boxes);
      return {
        width: box.width,
        height: box.height,
        places: new Map(
          group.map((id) => {
            const point = at.get(id) ?? { x: 0, y: 0 };
            return [id, { x: point.x - box.x, y: point.y - box.y }];
          }),
        ),
      };
    });
  };

  // A system's cards stand together inside its frame, arranged as a region arranges its own.
  const systemNames = new Map((graph.systems ?? []).map((system) => [system.id, system.name]));
  const systemOf = (id: string) => {
    const systemId = nodes.get(id)?.systemId;
    return systemId !== undefined && systemNames.has(systemId) ? systemId : undefined;
  };
  const systemBlock = async (key: string, systemId: string, ids: string[]): Promise<Block> => {
    const content =
      mode === 'grid'
        ? gridOf(ids, sizeOf)
        : arranged === 'grid'
          ? gridOf(tidy(ids), sizeOf)
          : mixedOf(await chainsOf(key, ids), tidy(ids), sizeOf, standsBack);
    return {
      width: content.width + SYSTEM_PADDING.side * 2,
      height: content.height + SYSTEM_PADDING.top + SYSTEM_PADDING.bottom,
      places: new Map(
        [...content.places].map(([id, at]) => [
          id,
          { x: at.x + SYSTEM_PADDING.side, y: at.y + SYSTEM_PADDING.top },
        ]),
      ),
      systemId,
    };
  };
  const systemBlocks = new Map<string, Block[]>();
  const chains = new Map<string, Block[]>();
  await Promise.all(
    places.map(async (place) => {
      const bySystem = new Map<string, string[]>();
      for (const id of place.members) {
        const systemId = systemOf(id);
        if (systemId !== undefined) bySystem.set(systemId, [...(bySystem.get(systemId) ?? []), id]);
      }
      systemBlocks.set(
        place.id,
        await Promise.all(
          [...bySystem].map(([systemId, ids]) =>
            systemBlock(`${place.id}|${systemId}`, systemId, ids),
          ),
        ),
      );
      if (arranged === 'mixed')
        chains.set(
          place.id,
          await chainsOf(
            place.id,
            place.members.filter((id) => systemOf(id) === undefined),
          ),
        );
    }),
  );

  // In a grid, and in a mixed region, cards stand at fixed places inside their region before
  // packing; so do the frames of systems, wherever they are.
  const grids = new Map<string, Map<string, Point>>();
  const frames = new Map<string, Map<Block, Point>>();
  const children: ElkNode[] = places.map((place) => {
    const blocks = systemBlocks.get(place.id) ?? [];
    if (arranged === 'layered') {
      // A system stands in the layers as one node the size of its frame.
      const nodeOf = (id: string) => {
        const systemId = systemOf(id);
        return systemId === undefined ? `card:${id}` : `system:${systemId}`;
      };
      const seen = new Set<string>();
      const edges = innerEdges(place.members).flatMap((edge) => {
        const source = nodeOf((edge.sources[0] ?? '').slice('card:'.length));
        const target = nodeOf((edge.targets[0] ?? '').slice('card:'.length));
        const key = `${source}>${target}`;
        if (source === target || seen.has(key)) return [];
        seen.add(key);
        return [{ id: `edge:${key}`, sources: [source], targets: [target] }];
      });
      return {
        id: `region:${place.id}`,
        layoutOptions: layered(
          `[top=${REGION_PADDING.top},left=${REGION_PADDING.side},bottom=${REGION_PADDING.bottom},right=${REGION_PADDING.side}]`,
        ),
        children: [
          ...blocks.map((block) => ({
            id: `system:${block.systemId}`,
            width: block.width,
            height: block.height,
          })),
          ...place.members
            .filter((id) => systemOf(id) === undefined)
            .map((id) => ({ id: `card:${id}`, ...sizeOf(id) })),
        ],
        edges,
      };
    }
    const order = mode === 'grid' ? place.members : tidy(place.members);
    if (blocks.length === 0 && arranged === 'grid') {
      const content = gridOf(order, sizeOf);
      grids.set(place.id, content.places);
      return {
        id: `region:${place.id}`,
        width: content.width + REGION_PADDING.side * 2,
        height: content.height + REGION_PADDING.top + REGION_PADDING.bottom,
      };
    }
    const content = mixedOf(
      [...blocks, ...(chains.get(place.id) ?? [])],
      order,
      sizeOf,
      mode === 'grid' ? undefined : standsBack,
    );
    grids.set(place.id, content.places);
    frames.set(place.id, content.blocks);
    return {
      id: `region:${place.id}`,
      width: content.width + REGION_PADDING.side * 2,
      height: content.height + REGION_PADDING.top + REGION_PADDING.bottom,
    };
  });

  const result = await elk({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'rectpacking',
      'elk.aspectRatio': '1.7',
      'elk.spacing.nodeNode': String(REGION_GAP),
      'elk.expandNodes': 'true',
      'elk.padding': '[top=0,left=0,bottom=0,right=0]',
    },
    children,
  });

  const regions = new Map<string, MapRegion>();
  const cards = new Map<string, MapCard>();
  const systems = new Map<string, MapSystem>();
  const byId = new Map(places.map((place) => [`region:${place.id}`, place]));
  for (const child of result.children ?? []) {
    const place = byId.get(child.id);
    if (!place) continue;
    const region: MapRegion = {
      ...place,
      x: child.x ?? 0,
      y: child.y ?? 0,
      width: child.width ?? 0,
      height: child.height ?? 0,
    };
    regions.set(place.id, region);
    const blocks = systemBlocks.get(place.id) ?? [];
    // Where each system's block stands in the region, before the cards move to the middle.
    const blockAt = new Map<Block, Point>(frames.get(place.id) ?? []);
    const grid = grids.get(place.id);
    const inner: MapCard[] = [];
    if (grid) {
      for (const id of place.members) {
        const at = grid.get(id) ?? { x: 0, y: 0 };
        inner.push({ id, regionId: place.id, ...sizeOf(id), x: at.x, y: at.y });
      }
    } else {
      for (const node of child.children ?? []) {
        if (node.id.startsWith('system:')) {
          const block = blocks.find((item) => `system:${item.systemId}` === node.id);
          if (!block) continue;
          const at = { x: node.x ?? 0, y: node.y ?? 0 };
          blockAt.set(block, at);
          for (const [id, point] of block.places)
            inner.push({
              id,
              regionId: place.id,
              ...sizeOf(id),
              x: at.x + point.x,
              y: at.y + point.y,
            });
        } else
          inner.push({
            id: node.id.slice('card:'.length),
            regionId: place.id,
            x: node.x ?? 0,
            y: node.y ?? 0,
            width: node.width ?? CARD.width,
            height: node.height ?? CARD.height,
          });
      }
    }
    const boxes = blocks.flatMap((block) => {
      const at = blockAt.get(block);
      return at
        ? [{ block, box: { x: at.x, y: at.y, width: block.width, height: block.height } }]
        : [];
    });
    const extent = boundsOf([...inner, ...boxes.map((item) => item.box)]);
    const shiftX = (region.width - extent.width) / 2 - extent.x;
    const room = region.height - REGION_PADDING.top - REGION_PADDING.bottom;
    const shiftY = REGION_PADDING.top + Math.max(0, (room - extent.height) / 2) - extent.y;
    for (const card of inner) {
      cards.set(card.id, { ...card, x: region.x + card.x + shiftX, y: region.y + card.y + shiftY });
    }
    for (const { block, box } of boxes) {
      const systemId = block.systemId ?? '';
      const key = `${place.id}|${systemId}`;
      systems.set(key, {
        key,
        systemId,
        name: systemNames.get(systemId) ?? systemId,
        regionId: place.id,
        members: place.members.filter((id) => block.places.has(id)),
        x: region.x + box.x + shiftX,
        y: region.y + box.y + shiftY,
        width: box.width,
        height: box.height,
      });
    }
  }
  return {
    mode,
    arrangement: arranged,
    regions,
    cards,
    systems,
    bounds: boundsOf(regions.values()),
  };
}

/** Cards laid out together, with their size. */
interface Block {
  width: number;
  height: number;
  places: Map<string, Point>;
  /** The system whose frame the block is. */
  systemId?: string;
}

/**
 * The order of kinds in a grid: what people use first, what is outside last. Retired and
 * peripheral cards come after all the others.
 */
const KIND_ORDER = [
  'web-client',
  'mobile-client',
  'gateway',
  'service',
  'function',
  'job',
  'channel',
  'broker',
  'data-store',
  'cache',
  'external-system',
  'unknown',
];

function tidyOrder(
  nodes: ReadonlyMap<string, { kind: string; name: string; background?: true }>,
  a: string,
  b: string,
): number {
  const back = (id: string) => (nodes.get(id)?.background ? 1 : 0);
  const rank = (id: string) => {
    const index = KIND_ORDER.indexOf(nodes.get(id)?.kind ?? '');
    return index < 0 ? KIND_ORDER.length : index;
  };
  return (
    back(a) - back(b) ||
    rank(a) - rank(b) ||
    (nodes.get(a)?.name ?? a).localeCompare(nodes.get(b)?.name ?? b)
  );
}

/**
 * The groups of members that interactions inside the region link together, the larger first;
 * members on their own are left out.
 */
function linkedGroups(members: readonly string[], edges: readonly ElkExtendedEdge[]): string[][] {
  const parent = new Map(members.map((id) => [id, id]));
  const root = (id: string): string => {
    const up = parent.get(id) ?? id;
    if (up === id) return id;
    const top = root(up);
    parent.set(id, top);
    return top;
  };
  const linked = new Set<string>();
  for (const edge of edges) {
    const [source, target] = [edge.sources[0], edge.targets[0]].map((id) =>
      (id ?? '').slice('card:'.length),
    );
    if (!source || !target || !parent.has(source) || !parent.has(target)) continue;
    linked.add(source);
    linked.add(target);
    parent.set(root(source), root(target));
  }
  const groups = new Map<string, string[]>();
  for (const id of members) {
    if (!linked.has(id)) continue;
    const key = root(id);
    groups.set(key, [...(groups.get(key) ?? []), id]);
  }
  return [...groups.values()].sort((a, b) => b.length - a.length);
}

/**
 * A mixed region: its chains, each in layers, packed in rows about as wide as a grid of the
 * same cards would be, the larger first; the cards on their own fill the room a row of chains
 * leaves at its end, in a small grid as tall as the row, and then rows of their own, in grid
 * order, so that no row has gaps. Cards that stand back, retired or peripheral, come last of all
 * and never fill the room beside the chains.
 */
function mixedOf(
  chains: readonly Block[],
  members: readonly string[],
  sizeOf: (id: string) => Size,
  standsBack: (id: string) => boolean = () => false,
) {
  const inChains = new Set(chains.flatMap((chain) => [...chain.places.keys()]));
  const singles = members.filter((id) => !inChains.has(id));
  const foremost = singles.filter((id) => !standsBack(id)).length;
  const cell = {
    width: Math.max(CARD.width, ...singles.map((id) => sizeOf(id).width)),
    height: Math.max(CARD.height, ...singles.map((id) => sizeOf(id).height)),
  };
  const area =
    chains.reduce((sum, chain) => sum + (chain.width + GAP) * (chain.height + GAP), 0) +
    singles.length * (cell.width + GAP) * (cell.height + GAP);
  const rowWidth = Math.max(
    cell.width,
    ...chains.map((chain) => chain.width),
    Math.sqrt(area * 1.7),
  );
  const places = new Map<string, Point>();
  let width = 0;
  let next = 0;
  // Fills a rectangle with the next cards on their own, row by row, up to a number of them.
  const fill = (left: number, top: number, room: Size, until = singles.length) => {
    const columns = Math.floor((room.width + GAP) / (cell.width + GAP));
    const rows = Math.floor((room.height + GAP) / (cell.height + GAP));
    for (let row = 0; row < rows; row++)
      for (let column = 0; column < columns && next < until; column++) {
        const id = singles[next++] as string;
        const x = left + column * (cell.width + GAP);
        places.set(id, { x, y: top + row * (cell.height + GAP) });
        width = Math.max(width, x + cell.width);
      }
  };

  let x = 0;
  let y = 0;
  let rowHeight = 0;
  const endRow = () => {
    fill(x, y, { width: rowWidth - x, height: rowHeight }, foremost);
    y += rowHeight + GAP;
    x = 0;
    rowHeight = 0;
  };
  const blocks = new Map<Block, Point>();
  for (const chain of chains) {
    if (x > 0 && x + chain.width > rowWidth) endRow();
    blocks.set(chain, { x, y });
    for (const [id, at] of chain.places) places.set(id, { x: x + at.x, y: y + at.y });
    width = Math.max(width, x + chain.width);
    x += chain.width + GAP;
    rowHeight = Math.max(rowHeight, chain.height);
  }
  if (chains.length > 0) endRow();
  // The cards left stand in rows of their own.
  const left = singles.length - next;
  if (left > 0) {
    const columns = Math.max(1, Math.floor((rowWidth + GAP) / (cell.width + GAP)));
    const rows = Math.ceil(left / columns);
    fill(0, y, { width: rowWidth, height: rows * (cell.height + GAP) - GAP });
    y += rows * (cell.height + GAP);
  }
  return { places, blocks, width, height: Math.max(0, y - GAP) };
}

/**
 * A grid of cards, about as wide as it is high, relative to its top left corner. Every cell
 * has the size of the largest card in it.
 */
function gridOf(
  ids: readonly string[],
  sizeOf: (id: string) => Size,
  wanted = Math.ceil(Math.sqrt(ids.length * 0.9)),
) {
  const columns = Math.max(1, wanted);
  const rows = Math.ceil(ids.length / columns);
  const cell = {
    width: Math.max(CARD.width, ...ids.map((id) => sizeOf(id).width)),
    height: Math.max(CARD.height, ...ids.map((id) => sizeOf(id).height)),
  };
  const places = new Map<string, Point>();
  ids.forEach((id, index) => {
    places.set(id, {
      x: (index % columns) * (cell.width + GAP),
      y: Math.floor(index / columns) * (cell.height + GAP),
    });
  });
  return {
    places,
    width: Math.min(ids.length, columns) * (cell.width + GAP) - GAP,
    height: rows * (cell.height + GAP) - GAP,
  };
}

/** What a graph shows of the map: its cards, and the regions that keep any of them. */
export interface PlacedGraph {
  cards: MapCard[];
  regions: MapRegion[];
}

/** Takes the cards of a graph's components from the map; nothing moves, filtered cards go. */
export function placeGraph(layout: MapLayout, graph: Pick<GraphData, 'nodes'>): PlacedGraph {
  const cards: MapCard[] = [];
  const used = new Set<string>();
  for (const node of graph.nodes) {
    const card = layout.cards.get(node.id);
    if (!card) continue;
    cards.push(card);
    used.add(card.regionId);
  }
  return {
    cards,
    regions: [...layout.regions.values()].filter((region) => used.has(region.id)),
  };
}

/** The traffic between two regions, drawn as a band when the map is zoomed out. */
export interface MapBand {
  /** "region:<source>→<target>" */
  key: string;
  sourceId: string;
  targetId: string;
  /** How many interactions it stands for. */
  count: number;
  protocols: Count[];
  /** The edges between components behind it, which it expands into. */
  members: GraphEdge[];
  /**
   * When the band stands for both directions: the interactions the other way, from the target
   * region to the source, which its count includes.
   */
  back?: number;
}

/** Groups the edges between components of different regions by the pair of regions. */
export function regionTraffic(
  edges: readonly GraphEdge[],
  regionOf: (componentId: string) => string | undefined,
): MapBand[] {
  const bands = new Map<string, MapBand & { totals: Map<string, number> }>();
  for (const edge of edges) {
    const sourceId = regionOf(edge.sourceId);
    const targetId = regionOf(edge.targetId);
    if (sourceId === undefined || targetId === undefined || sourceId === targetId) continue;
    const key = `region:${sourceId}→${targetId}`;
    let band = bands.get(key);
    if (!band) {
      band = { key, sourceId, targetId, count: 0, protocols: [], members: [], totals: new Map() };
      bands.set(key, band);
    }
    band.members.push(edge);
    band.count += edge.interactionIds.length;
    for (const item of edge.protocols)
      band.totals.set(item.value, (band.totals.get(item.value) ?? 0) + item.count);
  }
  return [...bands.values()].map(({ totals, ...band }) => ({
    ...band,
    protocols: [...totals]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)),
  }));
}

/**
 * One band for each pair of regions: the two directions joined, running the way most of the
 * interactions go and counting both, with the edges of both as its members.
 */
export function joinDirections(bands: readonly MapBand[]): MapBand[] {
  const pairs = new Map<string, MapBand[]>();
  for (const band of bands) {
    const [first, second] = [band.sourceId, band.targetId].sort();
    const key = `${first}|${second}`;
    pairs.set(key, [...(pairs.get(key) ?? []), band]);
  }
  return [...pairs.values()].map((pair) => {
    const [one, other] = pair;
    if (!one || !other) return one as MapBand;
    const [main, back] = other.count > one.count ? [other, one] : [one, other];
    const totals = new Map<string, number>();
    for (const item of [...main.protocols, ...back.protocols])
      totals.set(item.value, (totals.get(item.value) ?? 0) + item.count);
    return {
      key: `region:${main.sourceId}↔${main.targetId}`,
      sourceId: main.sourceId,
      targetId: main.targetId,
      count: main.count + back.count,
      back: back.count,
      protocols: [...totals]
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value)),
      members: [...main.members, ...back.members],
    };
  });
}

/**
 * The heaviest band of each region, each once: what a crowded map draws while nothing is pointed
 * at or selected, as an outline of how the regions hang together.
 */
export function outlineBands(bands: readonly MapBand[]): Set<string> {
  const heaviest = new Map<string, MapBand>();
  for (const band of bands)
    for (const region of [band.sourceId, band.targetId]) {
      const current = heaviest.get(region);
      if (!current || band.count > current.count) heaviest.set(region, band);
    }
  return new Set([...heaviest.values()].map((band) => band.key));
}

export interface Arc {
  path: string;
  start: Point;
  control: Point;
  /** The middle of the curve, for its label. */
  middle: Point;
  end: Point;
  /** Direction at the end, in degrees, for the arrowhead. */
  angle: number;
}

/**
 * A gentle curve between the borders of two boxes. The bend always turns the same way relative
 * to the direction, so the two directions between one pair never overlap.
 */
export function arc(from: Box, to: Box, bend = 0.16): Arc {
  const a = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const b = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const normal = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
  let control = {
    x: (a.x + b.x) / 2 + normal.x * length * bend,
    y: (a.y + b.y) / 2 + normal.y * length * bend,
  };
  let start = borderPoint(from, control);
  let end = borderPoint(to, control, 6);
  // Between boxes close beside each other, a large one puts that point inside itself and the
  // curve would hook back. The curve then joins the borders that face each other.
  if (inside(from, control) || inside(to, control)) {
    start = borderPoint(from, b);
    end = borderPoint(to, a, 6);
    const span = Math.hypot(end.x - start.x, end.y - start.y);
    control = {
      x: (start.x + end.x) / 2 + normal.x * span * bend,
      y: (start.y + end.y) / 2 + normal.y * span * bend,
    };
  }
  const middle = {
    x: 0.25 * start.x + 0.5 * control.x + 0.25 * end.x,
    y: 0.25 * start.y + 0.5 * control.y + 0.25 * end.y,
  };
  const angle = (Math.atan2(end.y - control.y, end.x - control.x) * 180) / Math.PI;
  return {
    path: `M${start.x},${start.y} Q${control.x},${control.y} ${end.x},${end.y}`,
    start,
    control,
    middle,
    end,
    angle,
  };
}

/** Bends an arc tries, in order, to pass under no other box; all turn the same way. */
const CLEAR_BENDS = [0.16, 0.3, 0.45, 0.6] as const;

/**
 * The bend at which an arc passes under the fewest boxes other than its two ends, the smallest of
 * them when several do as well. Turning always the same way, the two directions between one pair
 * still never overlap.
 */
export function clearBend(from: Box, to: Box, others: readonly Box[]): number {
  let best: number = CLEAR_BENDS[0];
  let fewest = Infinity;
  for (const bend of CLEAR_BENDS) {
    const curve = arc(from, to, bend);
    const reach = {
      left: Math.min(curve.start.x, curve.control.x, curve.end.x),
      right: Math.max(curve.start.x, curve.control.x, curve.end.x),
      top: Math.min(curve.start.y, curve.control.y, curve.end.y),
      bottom: Math.max(curve.start.y, curve.control.y, curve.end.y),
    };
    let hits = 0;
    for (const box of others) {
      if (box === from || box === to) continue;
      if (box.x > reach.right || box.x + box.width < reach.left) continue;
      if (box.y > reach.bottom || box.y + box.height < reach.top) continue;
      if (passesUnder(curve, box)) hits += 1;
    }
    if (hits < fewest) {
      best = bend;
      fewest = hits;
    }
    if (hits === 0) break;
  }
  return best;
}

function passesUnder(curve: Arc, box: Box): boolean {
  const inner = { x: box.x + 2, y: box.y + 2, width: box.width - 4, height: box.height - 4 };
  for (let step = 1; step < 24; step += 1)
    if (inside(inner, pointOn(curve, step / 24))) return true;
  return false;
}

function inside(box: Box, point: Point): boolean {
  return (
    point.x > box.x &&
    point.x < box.x + box.width &&
    point.y > box.y &&
    point.y < box.y + box.height
  );
}

/** Where the line from the box's center towards a point leaves the box, kept a gap away. */
function borderPoint(box: Box, towards: Point, gap = 2): Point {
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const dx = towards.x - center.x;
  const dy = towards.y - center.y;
  const scale = Math.min(
    dx === 0 ? Infinity : (box.width / 2 + gap) / Math.abs(dx),
    dy === 0 ? Infinity : (box.height / 2 + gap) / Math.abs(dy),
  );
  if (!Number.isFinite(scale)) return center;
  return { x: center.x + dx * scale, y: center.y + dy * scale };
}

/** Where the camera looks: a point of the map in the middle of the stage, and the zoom. */
export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface Size {
  width: number;
  height: number;
}

const MARGIN = 32;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * Shows an area whole when it fits within the zoom limits. Otherwise it starts at the lowest
 * zoom allowed, at the top left of the area along each side that does not fit.
 */
export function fitCamera(area: Box, pane: Size, limits: { min: number; max: number }): Camera {
  const fit = Math.min(
    (pane.width - MARGIN * 2) / Math.max(1, area.width),
    (pane.height - MARGIN * 2) / Math.max(1, area.height),
  );
  const zoom = clamp(fit, limits.min, limits.max);
  const axis = (low: number, size: number, room: number) =>
    size * zoom <= room - MARGIN * 2 ? low + size / 2 : low + (room / 2 - MARGIN) / zoom;
  return {
    x: axis(area.x, area.width, pane.width),
    y: axis(area.y, area.height, pane.height),
    zoom,
  };
}

/**
 * Centers one box and zooms so that the boxes around it fit, within the zoom limits.
 */
export function focusCamera(
  focus: Box,
  around: Iterable<Box>,
  pane: Size,
  limits: { min: number; max: number },
): Camera {
  const x = focus.x + focus.width / 2;
  const y = focus.y + focus.height / 2;
  let reachX = focus.width / 2;
  let reachY = focus.height / 2;
  for (const box of around) {
    reachX = Math.max(reachX, Math.abs(box.x - x), Math.abs(box.x + box.width - x));
    reachY = Math.max(reachY, Math.abs(box.y - y), Math.abs(box.y + box.height - y));
  }
  const fit = Math.min(
    (pane.width / 2 - MARGIN) / Math.max(1, reachX),
    (pane.height / 2 - MARGIN) / Math.max(1, reachY),
  );
  return { x, y, zoom: clamp(fit, limits.min, limits.max) };
}

/** The part of the map a camera shows on a stage. */
export function cameraView(camera: Camera, pane: Size): Box {
  const width = pane.width / camera.zoom;
  const height = pane.height / camera.zoom;
  return { x: camera.x - width / 2, y: camera.y - height / 2, width, height };
}

/**
 * Places the labels of arcs between cards so that they do not cover one another, nor a card when
 * that can be helped: each takes the first point along its curve where it is clear, the lit ones
 * first. A label is about 40 pixels high and hangs 16 above its point (see .map-arc-label).
 */
export function placeArcLabels(
  labels: readonly { key: string; curve: Arc; chars: number }[],
  cards: readonly Box[],
  zoom: number,
): Map<string, Point> {
  const boxAt = (point: Point, width: number): Box => ({
    x: point.x - width / 2 / zoom,
    y: point.y - 16 / zoom,
    width: width / zoom,
    height: 40 / zoom,
  });
  const taken: Box[] = [];
  const places = new Map<string, Point>();
  for (const label of labels) {
    const width = label.chars * 6.6 + 34;
    const points = LABEL_POSITIONS.map((t) => pointOn(label.curve, t));
    const clear = (point: Point, ofCards: boolean) => {
      const box = boxAt(point, width);
      return (
        !taken.some((other) => overlaps(other, box)) &&
        (!ofCards || !cards.some((card) => overlaps(card, box)))
      );
    };
    const point =
      points.find((item) => clear(item, true)) ??
      points.find((item) => clear(item, false)) ??
      label.curve.middle;
    places.set(label.key, point);
    taken.push(boxAt(point, width));
  }
  return places;
}

export function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** How far bands between regions bend. */
export const BAND_BEND = 0.12;

/** A point on an arc, from 0 at its start to 1 at its end. */
export function pointOn(curve: Pick<Arc, 'start' | 'control' | 'end'>, t: number): Point {
  const { start, control, end } = curve;
  return {
    x: (1 - t) ** 2 * start.x + 2 * t * (1 - t) * control.x + t ** 2 * end.x,
    y: (1 - t) ** 2 * start.y + 2 * t * (1 - t) * control.y + t ** 2 * end.y,
  };
}

/** Where a band's label goes, and whether only its short form fits there. */
export interface LabelPlace extends Point {
  compact: boolean;
}

/** Points along a band where its label may go, the middle first. */
const LABEL_POSITIONS = [0.5, 0.38, 0.62, 0.26, 0.74];
/** Points toward the end of a curve, nearest that end first but clear of its arrowhead. */
const FAR_END_POSITIONS = [0.78, 0.68, 0.86, 0.58, 0.5];

/**
 * Points for a label beside the middle of a short band, clear of the band: above or below a band
 * that runs across, left or right of one that runs down. A label hangs 16 pixels above its point
 * and is 42 high (see .map-arc-label).
 */
function besideBand(curve: Arc, width: number, zoom: number): Point[] {
  const { middle } = curve;
  const across = Math.abs(curve.end.x - curve.start.x) >= Math.abs(curve.end.y - curve.start.y);
  if (across)
    return [
      { x: middle.x, y: middle.y - 32 / zoom },
      { x: middle.x, y: middle.y + 22 / zoom },
    ];
  return [
    { x: middle.x + (width / 2 + 8) / zoom, y: middle.y },
    { x: middle.x - (width / 2 + 8) / zoom, y: middle.y },
  ];
}

/**
 * Places the labels of the bands between regions so that they keep clear of each other and of
 * the regions' own text, the band with the most traffic first. Each label tries points along its
 * curve, toward its other end when the band belongs to the region in `focus`; when none is free,
 * it takes its short form, beside a short band if there is room there, or else the middle. Label sizes are in pixels on screen, so the places depend
 * on the zoom.
 */
export function placeBandLabels(
  bands: readonly {
    key: string;
    sourceId: string;
    targetId: string;
    count: number;
    chars: number;
    /** How far the band bends, when not as usual, such as the other way. */
    bend?: number;
  }[],
  layout: MapLayout,
  zoom: number,
  regionText: (region: MapRegion) => { width: number; height: number },
  focus?: string,
): Map<string, LabelPlace> {
  const taken: Box[] = [];
  for (const region of layout.regions.values()) {
    const text = regionText(region);
    const width = Math.min(region.width, text.width / zoom);
    const height = Math.min(region.height, text.height / zoom);
    taken.push({
      x: region.x + (region.width - width) / 2,
      y: region.y + (region.height - height) / 2,
      width,
      height,
    });
  }
  // A label hangs 16 pixels above its point and is centred on it (see .map-arc-label).
  const boxAt = (point: Point, width: number, height: number): Box => ({
    x: point.x - width / 2 / zoom,
    y: point.y - 16 / zoom,
    width: width / zoom,
    height: height / zoom,
  });
  const places = new Map<string, LabelPlace>();
  for (const band of [...bands].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))) {
    const from = layout.regions.get(band.sourceId);
    const to = layout.regions.get(band.targetId);
    if (!from || !to) continue;
    const curve = arc(from, to, band.bend ?? BAND_BEND);
    const width = band.chars * 7 + 34;
    // A band shorter on screen than its label would vanish under it: the label goes beside it.
    const shown = Math.hypot(curve.end.x - curve.start.x, curve.end.y - curve.start.y) * zoom;
    // The bands of a region in focus all meet at it; their labels keep to their other ends.
    const positions =
      band.sourceId === focus
        ? FAR_END_POSITIONS
        : band.targetId === focus
          ? FAR_END_POSITIONS.map((t) => 1 - t)
          : LABEL_POSITIONS;
    const candidates = [
      ...(shown < width + 40 ? besideBand(curve, width, zoom) : []),
      ...positions.map((t) => pointOn(curve, t)),
    ];
    const free = candidates.find(
      (point) => !taken.some((box) => overlaps(box, boxAt(point, width, 42))),
    );
    if (free) {
      places.set(band.key, { ...free, compact: false });
      taken.push(boxAt(free, width, 42));
    } else {
      // The short form still keeps beside a band too short to show beyond it, clear of the
      // arrow, where there is room; only then does it take the middle.
      const short = (String(band.count).length + 2) * 8 + 30;
      const aside =
        shown < short + 40
          ? besideBand(curve, short, zoom).find(
              (point) => !taken.some((box) => overlaps(box, boxAt(point, short, 26))),
            )
          : undefined;
      const at = aside ?? curve.middle;
      places.set(band.key, { ...at, compact: true });
      taken.push(boxAt(at, short, 26));
    }
  }
  return places;
}
