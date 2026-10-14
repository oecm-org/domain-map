import type { StepKey, Walk, WalkEntry } from '@domain-map/core';
import { arc, type Arc, type Camera, type MapLayout, type Size } from '../../diagram/map/layout.ts';
import { boundsOf, type Point } from '../../diagram/paths.ts';

/** Where a step of the walk is drawn: on an arc between two cards, or as a mark on a card. */
export interface Place {
  key: StepKey;
  /** Its number on the walk, from 1. */
  number: number;
  entry: WalkEntry;
  /** The cards of the components the step involves, which the camera frames. */
  cards: readonly string[];
  /** The arc of a step from one component to another. */
  curve?: Arc;
  /** The card a step without an arc is marked on. */
  cardId?: string;
}

/** How much more a repeated arc between the same two components bends, so that they part. */
const REPEAT_BEND = 0.12;

/**
 * Places the steps of a walk on the map. A message or request is an arc from the sender to the
 * receiver; repeated ones between the same two components bend further out. Work and waits are
 * marked on the component doing them; decisions, subflows and ends where the flow is, at the
 * component the last step reached, as the swimlane puts them in that lane. A step before any
 * component is reached has no place.
 */
export function placesOf(layout: MapLayout, value: Walk): Place[] {
  const places: Place[] = [];
  const repeats = new Map<string, number>();
  let here: string | undefined;
  value.entries.forEach((entry, index) => {
    const { from, to, actor } = entry.facts;
    const source = from === undefined ? undefined : layout.cards.get(from);
    const target = to === undefined ? undefined : layout.cards.get(to);
    if (from !== undefined && to !== undefined && source && target && from !== to) {
      const pair = `${from}>${to}`;
      const repeat = repeats.get(pair) ?? 0;
      repeats.set(pair, repeat + 1);
      places.push({
        key: entry.key,
        number: index + 1,
        entry,
        cards: [from, to],
        curve: arc(source, target, 0.2 + repeat * REPEAT_BEND),
      });
      here = to;
      return;
    }
    const at = [actor, to, from, here].find((id) => id !== undefined && layout.cards.has(id));
    if (at === undefined) return;
    places.push({ key: entry.key, number: index + 1, entry, cards: [at], cardId: at });
    here = at;
  });
  return places;
}

/** Where a card's marks are: right of its top edge, so that its name stays readable. */
export function marksAnchor(layout: MapLayout, cardId: string): Point | undefined {
  const card = layout.cards.get(cardId);
  return card ? { x: card.x + card.width - 10, y: card.y } : undefined;
}

/** Where a step's mark is, to bring it into view. */
export function markPoint(layout: MapLayout, place: Place): Point | undefined {
  if (place.curve) return place.curve.middle;
  return place.cardId === undefined ? undefined : marksAnchor(layout, place.cardId);
}

/** The room kept around framed cards, on screen. */
const MARGIN = 40;

/**
 * A camera on the middle of some cards, as close as they fit, in the part of the map above the
 * caption, which covers the bottom of it. Cards that do not fit at the smallest zoom keep their
 * middle in the middle.
 */
export function frameCards(
  layout: MapLayout,
  ids: Iterable<string>,
  pane: Size,
  caption: number,
  limits: { min: number; max: number },
): Camera | undefined {
  const boxes = [...ids].flatMap((id) => layout.cards.get(id) ?? []);
  if (boxes.length === 0) return undefined;
  const area = boundsOf(boxes);
  const room = { width: pane.width, height: Math.max(160, pane.height - caption) };
  const fit = Math.min(
    (room.width - MARGIN * 2) / area.width,
    (room.height - MARGIN * 2) / area.height,
  );
  const zoom = Math.min(limits.max, Math.max(limits.min, fit));
  return {
    x: area.x + area.width / 2,
    y: area.y + area.height / 2 + (pane.height - room.height) / 2 / zoom,
    zoom,
  };
}
