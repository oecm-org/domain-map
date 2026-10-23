import type { DatasetModel } from '@domain-map/core';
import { boundsOf, type Point } from '../paths.ts';
import {
  CARD,
  NO_DOMAIN,
  REGION_PADDING,
  SYSTEM_PADDING,
  type MapCard,
  type MapLayout,
  type MapRegion,
  type MapSystem,
} from './layout.ts';

/**
 * Space between cards, and between domains: enough for the arrow between two cards side by side
 * to show beyond a numbered mark or a label on it, which keep their size on screen.
 */
const GAP = { x: 160, y: 120 };
const REGION_GAP = 220;

/**
 * A map of only some components, laid out at once in the order given: their domains in the order
 * their first component comes, from left to right in rows about as wide as the map is high, each
 * with its components in the same order. The components of a system stand together in its frame,
 * where the first of them comes. The domains of a row are as tall as the tallest. A flow gives the
 * order it reaches its components in, a component page its callers, itself and what it calls.
 */
export function compactLayout(model: DatasetModel, order: readonly string[]): MapLayout {
  const members = new Map<string, string[]>();
  for (const id of order) {
    const regionId = model.components.get(id)?.domainId ?? NO_DOMAIN;
    members.set(regionId, [...(members.get(regionId) ?? []), id]);
  }
  const blocks = [...members].map(([id, ids]) => arrange(model, id, ids));
  const area = blocks.reduce(
    (sum, block) => sum + (block.width + REGION_GAP) * (block.height + REGION_GAP),
    0,
  );
  const rowWidth = Math.max(...blocks.map((block) => block.width), Math.sqrt(area * 1.7));

  // The domains in rows, then each row as tall as its tallest domain.
  const rows: (typeof blocks)[] = [];
  let width = 0;
  for (const block of blocks) {
    const row = rows.at(-1);
    if (row && width + block.width <= rowWidth) {
      row.push(block);
      width += block.width + REGION_GAP;
    } else {
      rows.push([block]);
      width = block.width + REGION_GAP;
    }
  }

  const regions = new Map<string, MapRegion>();
  const cards = new Map<string, MapCard>();
  const systems = new Map<string, MapSystem>();
  let y = 0;
  for (const row of rows) {
    const height = Math.max(...row.map((block) => block.height));
    let x = 0;
    for (const block of row) {
      const domain = model.domains.get(block.id);
      regions.set(block.id, {
        id: block.id,
        name: domain?.name ?? 'No domain',
        ...(domain?.description !== undefined ? { description: domain.description } : {}),
        domain: domain !== undefined,
        members: block.ids,
        x,
        y,
        width: block.width,
        height,
      });
      // The cards stand in the middle of the room the taller domains of the row leave.
      const left = x + REGION_PADDING.side;
      const top = y + REGION_PADDING.top + (height - block.height) / 2;
      for (const id of block.ids) {
        const at = block.places.get(id) ?? { x: 0, y: 0 };
        cards.set(id, { id, regionId: block.id, x: left + at.x, y: top + at.y, ...CARD });
      }
      for (const frame of block.frames) {
        const key = `${block.id}|${frame.systemId}`;
        systems.set(key, {
          key,
          systemId: frame.systemId,
          name: model.systems.get(frame.systemId)?.name ?? frame.systemId,
          regionId: block.id,
          members: frame.ids,
          x: left + frame.x,
          y: top + frame.y,
          width: frame.width,
          height: frame.height,
        });
      }
      x += block.width + REGION_GAP;
    }
    y += height + REGION_GAP;
  }
  return {
    mode: 'layered',
    arrangement: 'grid',
    regions,
    cards,
    systems,
    bounds: boundsOf(regions.values()),
  };
}

/** Cards that stand together: one on its own, or the components of a system in its frame. */
interface Item {
  ids: string[];
  systemId?: string;
  columns: number;
  width: number;
  height: number;
}

/**
 * The cards of one domain in rows, in the order given, one, two or three abreast as there are
 * more of them; the components of a system stand together in its frame where the first comes.
 */
function arrange(model: DatasetModel, regionId: string, ids: readonly string[]) {
  const columns = ids.length <= 3 ? 1 : ids.length <= 8 ? 2 : 3;
  const systemOf = (id: string) => {
    const systemId = model.components.get(id)?.systemId;
    return systemId !== undefined && model.systems.has(systemId) ? systemId : undefined;
  };
  const items: Item[] = [];
  const placed = new Set<string>();
  for (const id of ids) {
    if (placed.has(id)) continue;
    const systemId = systemOf(id);
    if (systemId === undefined) {
      placed.add(id);
      items.push({ ids: [id], columns: 1, ...CARD });
      continue;
    }
    const own = ids.filter((other) => systemOf(other) === systemId);
    for (const other of own) placed.add(other);
    const across = Math.min(own.length, columns);
    const down = Math.ceil(own.length / across);
    items.push({
      ids: own,
      systemId,
      columns: across,
      width: across * (CARD.width + GAP.x) - GAP.x + SYSTEM_PADDING.side * 2,
      height: down * (CARD.height + GAP.y) - GAP.y + SYSTEM_PADDING.top + SYSTEM_PADDING.bottom,
    });
  }

  // In rows as wide as the cards abreast, or as the widest frame.
  const room = Math.max(columns * (CARD.width + GAP.x) - GAP.x, ...items.map((item) => item.width));
  const places = new Map<string, Point>();
  const frames: {
    systemId: string;
    ids: string[];
    x: number;
    y: number;
    width: number;
    height: number;
  }[] = [];
  let x = 0;
  let y = 0;
  let rowHeight = 0;
  let width = 0;
  for (const item of items) {
    if (x > 0 && x + item.width > room) {
      y += rowHeight + GAP.y;
      x = 0;
      rowHeight = 0;
    }
    const inset =
      item.systemId === undefined
        ? { x: 0, y: 0 }
        : { x: SYSTEM_PADDING.side, y: SYSTEM_PADDING.top };
    item.ids.forEach((id, index) =>
      places.set(id, {
        x: x + inset.x + (index % item.columns) * (CARD.width + GAP.x),
        y: y + inset.y + Math.floor(index / item.columns) * (CARD.height + GAP.y),
      }),
    );
    if (item.systemId !== undefined)
      frames.push({
        systemId: item.systemId,
        ids: item.ids,
        x,
        y,
        width: item.width,
        height: item.height,
      });
    width = Math.max(width, x + item.width);
    x += item.width + GAP.x;
    rowHeight = Math.max(rowHeight, item.height);
  }
  return {
    id: regionId,
    ids,
    places,
    frames,
    width: width + REGION_PADDING.side * 2,
    height: y + rowHeight + REGION_PADDING.top + REGION_PADDING.bottom,
  };
}
