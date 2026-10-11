import {
  entity,
  type AccessFacts,
  type FieldFacts,
  type LinkFacts,
} from '../../shared/entities.ts';
import type { Box } from '../../shared/usePanZoom.ts';

export const CENTER = { width: 380, header: 56, row: 27, bottom: 14 };
export const CARD = { width: 236, header: 34, row: 23, bottom: 26 };
export const USER = { width: 214, height: 70 };
const SIDE_GAP = 150;
const STACK_GAP = 22;
const ABOVE_GAP = 120;

export interface Placed extends Box {
  key: string;
}

/** A table next to the focus, with the fields that link the two. */
export interface Neighbor extends Placed {
  entityId: string;
  side: 'left' | 'right';
  rows: string[];
  links: LinkFacts[];
}

export interface User extends Placed {
  access: AccessFacts;
  zone: 'write' | 'read-write' | 'read';
}

export interface FocusLayout {
  entityId: string;
  center: Placed & { rows: FieldFacts[] };
  neighbors: Neighbor[];
  users: User[];
  bounds: Box;
}

export function centerRowY(layout: FocusLayout, field: string): number {
  const index = Math.max(
    layout.center.rows.findIndex((row) => row.name === field),
    0,
  );
  return layout.center.y + CENTER.header + (index + 0.5) * CENTER.row;
}

export function cardRowY(card: Neighbor, field: string): number {
  const index = Math.max(card.rows.indexOf(field), 0);
  return card.y + CARD.header + (index + 0.5) * CARD.row;
}

/**
 * One table in the middle with every field; the tables it points to on the left and the
 * tables that point to it on the right, each next to the fields that link them; and above
 * it, the components that write it (left), read and write it (middle) and read it (right).
 */
export function layoutFocus(entityId: string): FocusLayout | undefined {
  const facts = entity(entityId);
  if (!facts) return undefined;
  const height = CENTER.header + facts.fields.length * CENTER.row + CENTER.bottom;
  const center = {
    key: `table:${entityId}`,
    x: -CENTER.width / 2,
    y: -height / 2,
    width: CENTER.width,
    height,
    rows: facts.fields,
  };
  const rowOf = (field: string) =>
    center.y +
    CENTER.header +
    (Math.max(
      facts.fields.findIndex((row) => row.name === field),
      0,
    ) +
      0.5) *
      CENTER.row;

  const group = (side: 'left' | 'right', list: LinkFacts[]) => {
    const byEntity = new Map<string, { links: LinkFacts[]; rows: string[]; anchor: number }>();
    for (const link of list) {
      const other = side === 'left' ? link.toEntityId : link.fromEntityId;
      if (other === entityId) continue;
      const entry = byEntity.get(other) ?? { links: [], rows: [], anchor: Infinity };
      entry.links.push(link);
      const otherFields = side === 'left' ? link.toFields : link.fromFields;
      const ownFields = side === 'left' ? link.fromFields : link.toFields;
      for (const field of otherFields) if (!entry.rows.includes(field)) entry.rows.push(field);
      entry.anchor = Math.min(entry.anchor, ...ownFields.map(rowOf));
      byEntity.set(other, entry);
    }
    // Stacked in the order of the fields they link to, then centered on those fields.
    const items = [...byEntity].sort((a, b) => a[1].anchor - b[1].anchor);
    const heights = items.map(
      ([, entry]) => CARD.header + entry.rows.length * CARD.row + CARD.bottom,
    );
    const total =
      heights.reduce((sum, value) => sum + value, 0) + STACK_GAP * Math.max(items.length - 1, 0);
    const anchors = items.map(([, entry]) => entry.anchor);
    const middle = anchors.length ? (Math.min(...anchors) + Math.max(...anchors)) / 2 : 0;
    let y = Math.max(center.y - 20, middle - total / 2);
    const x =
      side === 'left' ? center.x - SIDE_GAP - CARD.width : center.x + CENTER.width + SIDE_GAP;
    return items.map(([other, entry], index) => {
      const neighbor: Neighbor = {
        key: `table:${other}`,
        entityId: other,
        side,
        rows: entry.rows,
        links: entry.links,
        x,
        y,
        width: CARD.width,
        height: heights[index] ?? 0,
      };
      y += (heights[index] ?? 0) + STACK_GAP;
      return neighbor;
    });
  };
  const neighbors = [...group('left', facts.links), ...group('right', facts.linkedFrom)];

  const zones: User['zone'][] = ['write', 'read-write', 'read'];
  const byZone = zones.map((zone) =>
    facts.access.filter((item) =>
      zone === 'read-write'
        ? item.mode === 'read-write'
        : zone === 'write'
          ? item.mode === 'write'
          : item.mode === 'read',
    ),
  );
  const users: User[] = [];
  const top = center.y - ABOVE_GAP - USER.height;
  const ordered = zones.flatMap((zone, index) =>
    (byZone[index] ?? []).map((access) => ({ zone, access })),
  );
  const span = ordered.length * USER.width + Math.max(ordered.length - 1, 0) * 26;
  let x = -span / 2;
  for (const { zone, access } of ordered) {
    users.push({
      key: `user:${access.componentId}`,
      access,
      zone,
      x,
      y: top,
      width: USER.width,
      height: USER.height,
    });
    x += USER.width + 26;
  }
  const boxes: Box[] = [center, ...neighbors, ...users];
  const left = Math.min(...boxes.map((box) => box.x));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const upper = Math.min(...boxes.map((box) => box.y)) - 34;
  // Room below the table for what other snapshots say about its keys and indexes.
  const notes = facts.differences.reduce((sum, item) => {
    const lines = item.items.filter((text) => !text.includes(' field ')).length;
    return sum + (lines ? (lines + 1) * 17 : 0);
  }, 0);
  const lower = Math.max(
    ...boxes.map((box) => box.y + box.height),
    center.y + center.height + notes + 16,
  );
  return {
    entityId,
    center,
    neighbors,
    users,
    bounds: { x: left, y: upper, width: right - left, height: lower - upper },
  };
}
