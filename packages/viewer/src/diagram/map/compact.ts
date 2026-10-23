import type { DatasetModel } from '@domain-map/core';
import { boundsOf } from '../paths.ts';
import {
  CARD,
  NO_DOMAIN,
  REGION_PADDING,
  type MapCard,
  type MapLayout,
  type MapRegion,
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
 * with its components in the same order. The domains of a row are as tall as the tallest. A flow
 * gives the order it reaches its components in, a component page its callers, itself and what it
 * calls.
 */
export function compactLayout(model: DatasetModel, order: readonly string[]): MapLayout {
  const members = new Map<string, string[]>();
  for (const id of order) {
    const regionId = model.components.get(id)?.domainId ?? NO_DOMAIN;
    members.set(regionId, [...(members.get(regionId) ?? []), id]);
  }
  const blocks = [...members].map(([id, ids]) => {
    const columns = ids.length <= 3 ? 1 : ids.length <= 8 ? 2 : 3;
    const rows = Math.ceil(ids.length / columns);
    return {
      id,
      ids,
      columns,
      width: columns * (CARD.width + GAP.x) - GAP.x + REGION_PADDING.side * 2,
      height: rows * (CARD.height + GAP.y) - GAP.y + REGION_PADDING.top + REGION_PADDING.bottom,
    };
  });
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
      const top = y + REGION_PADDING.top + (height - block.height) / 2;
      block.ids.forEach((id, index) => {
        cards.set(id, {
          id,
          regionId: block.id,
          x: x + REGION_PADDING.side + (index % block.columns) * (CARD.width + GAP.x),
          y: top + Math.floor(index / block.columns) * (CARD.height + GAP.y),
          ...CARD,
        });
      });
      x += block.width + REGION_GAP;
    }
    y += height + REGION_GAP;
  }
  return {
    mode: 'layered',
    arrangement: 'grid',
    regions,
    cards,
    // A route or a neighbourhood shows its components without the frames of their systems.
    systems: new Map(),
    bounds: boundsOf(regions.values()),
  };
}
