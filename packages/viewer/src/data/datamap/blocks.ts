import type { Box } from '../../diagram/paths.ts';
import type { MapVariant } from '../../diagram/map/cache.ts';
import type { MapLayout } from '../../diagram/map/layout.ts';
import type { DataScope } from '../scope.ts';

export const BLOCK = { width: 248, header: 30, row: 18, bottom: 8 };
const CARD_PADDING = { top: 58, side: 14, bottom: 14 };
const GAP = 12;

/** Where each table sits inside its store's card, relative to the card. */
export interface StoreBlocks {
  storeId: string;
  width: number;
  height: number;
  blocks: Map<string, Box>;
}

/** The tables of a store in one column, so a line can reach each from either side. */
export function storeBlocks(scope: DataScope, storeId: string): StoreBlocks | undefined {
  const store = scope.store(storeId);
  if (!store) return undefined;
  const blocks = new Map<string, Box>();
  let y = CARD_PADDING.top;
  for (const id of store.entities) {
    const height = BLOCK.header + (scope.entity(id)?.fields.length ?? 0) * BLOCK.row + BLOCK.bottom;
    blocks.set(id, { x: CARD_PADDING.side, y, width: BLOCK.width, height });
    y += height + GAP;
  }
  return {
    storeId,
    width: CARD_PADDING.side * 2 + BLOCK.width,
    height: Math.max(y - GAP + CARD_PADDING.bottom, CARD_PADDING.top + CARD_PADDING.bottom),
    blocks,
  };
}

/** The tables of every store, by the component that holds the store. */
export function blocksByComponent(scope: DataScope): Map<string, StoreBlocks> {
  const result = new Map<string, StoreBlocks>();
  for (const store of scope.stores) {
    if (result.has(store.componentId)) continue;
    const blocks = storeBlocks(scope, store.id);
    if (blocks) result.set(store.componentId, blocks);
  }
  return result;
}

/** The map of iteration A with each data store's card big enough to show its tables. */
export function dataMapVariant(blocks: ReadonlyMap<string, StoreBlocks>): MapVariant {
  return {
    key: 'data',
    size: (componentId) => {
      const found = blocks.get(componentId);
      return found ? { width: found.width, height: found.height } : undefined;
    },
  };
}

/** A table's place on the map. */
export function tableRect(
  scope: DataScope,
  layout: MapLayout,
  blocks: ReadonlyMap<string, StoreBlocks>,
  entityId: string,
): Box | undefined {
  const facts = scope.entity(entityId);
  if (!facts) return undefined;
  const card = layout.cards.get(facts.storeComponentId);
  const block = blocks.get(facts.storeComponentId)?.blocks.get(entityId);
  if (!card || !block) return undefined;
  return { x: card.x + block.x, y: card.y + block.y, width: block.width, height: block.height };
}

/**
 * Where a line from a component meets a table: on the side of the store's card that faces
 * the component, level with the table's name, a little lower for each further component.
 */
export function tablePort(
  scope: DataScope,
  layout: MapLayout,
  blocks: ReadonlyMap<string, StoreBlocks>,
  componentId: string,
  entityId: string,
  index: number,
): Box | undefined {
  const facts = scope.entity(entityId);
  const from = layout.cards.get(componentId);
  const card = facts ? layout.cards.get(facts.storeComponentId) : undefined;
  const table = tableRect(scope, layout, blocks, entityId);
  if (!from || !card || !table) return undefined;
  const left = from.x + from.width / 2 < card.x + card.width / 2;
  const y = table.y + BLOCK.header / 2 + Math.min(index, 3) * 6;
  return { x: left ? card.x - 3 : card.x + card.width + 1, y: y - 1, width: 2, height: 2 };
}
