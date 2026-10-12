import { layoutMap, type MapLayout, type Rect } from '../../components/map/layout.ts';
import { entity, stores } from '../../shared/entities.ts';

export const BLOCK = { width: 248, header: 30, row: 18, bottom: 8 };
const CARD_PADDING = { top: 58, side: 14, bottom: 14 };
const GAP = 12;

/** Where each table sits inside its store's card, relative to the card. */
export interface StoreBlocks {
  storeId: string;
  width: number;
  height: number;
  blocks: Map<string, Rect>;
}

/** The tables of a store in one column, so a line can reach each from either side. */
export function storeBlocks(storeId: string): StoreBlocks | undefined {
  const store = stores.find((item) => item.id === storeId);
  if (!store) return undefined;
  const blocks = new Map<string, Rect>();
  let y = CARD_PADDING.top;
  for (const id of store.entities) {
    const height = BLOCK.header + (entity(id)?.fields.length ?? 0) * BLOCK.row + BLOCK.bottom;
    blocks.set(id, { x: CARD_PADDING.side, y, width: BLOCK.width, height });
    y += height + GAP;
  }
  return {
    storeId,
    width: CARD_PADDING.side * 2 + BLOCK.width,
    height: y - GAP + CARD_PADDING.bottom,
    blocks,
  };
}

export interface DataMapLayout extends MapLayout {
  stores: Map<string, StoreBlocks>;
}

/** The map of iteration A, with each data store's card big enough to show its tables. */
export async function layoutDataMap(): Promise<DataMapLayout> {
  const byComponent = new Map<string, StoreBlocks>();
  for (const store of stores) {
    const blocks = storeBlocks(store.id);
    if (blocks) byComponent.set(store.componentId, blocks);
  }
  const laid = await layoutMap({
    size: (componentId) => {
      const blocks = byComponent.get(componentId);
      return blocks ? { width: blocks.width, height: blocks.height } : undefined;
    },
  });
  return { ...laid, stores: byComponent };
}

/** A table's place on the map. */
export function tableRect(laid: DataMapLayout, entityId: string): Rect | undefined {
  const facts = entity(entityId);
  if (!facts) return undefined;
  const card = laid.cards.get(facts.storeComponentId);
  const block = laid.stores.get(facts.storeComponentId)?.blocks.get(entityId);
  if (!card || !block) return undefined;
  return { x: card.x + block.x, y: card.y + block.y, width: block.width, height: block.height };
}

/**
 * Where a line from a component meets a table: on the side of the store's card that faces
 * the component, level with the table's name, a little lower for each further component.
 */
export function tablePort(
  laid: DataMapLayout,
  componentId: string,
  entityId: string,
  index: number,
): Rect | undefined {
  const facts = entity(entityId);
  const from = laid.cards.get(componentId);
  const card = facts ? laid.cards.get(facts.storeComponentId) : undefined;
  const table = tableRect(laid, entityId);
  if (!from || !card || !table) return undefined;
  const left = from.x + from.width / 2 < card.x + card.width / 2;
  const y = table.y + BLOCK.header / 2 + index * 12;
  return { x: left ? card.x - 3 : card.x + card.width + 1, y: y - 1, width: 2, height: 2 };
}
