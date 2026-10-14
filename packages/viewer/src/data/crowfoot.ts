import type { LinkFacts } from '@domain-map/core';
import type { Point } from '../diagram/paths.ts';

function unit(a: Point, b: Point): Point {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
}

function bar(at: Point, direction: Point, distance: number): string {
  const center = { x: at.x + direction.x * distance, y: at.y + direction.y * distance };
  return `M${center.x - direction.y * 6},${center.y + direction.x * 6} L${center.x + direction.y * 6},${center.y - direction.x * 6}`;
}

/**
 * The ends of a link in crow's foot notation, as one path. The line runs from the referenced
 * table (`start`, always "exactly one") to the referencing one (`end`: a bar for one, a foot
 * for many). `afterStart` and `beforeEnd` give the direction at each end.
 */
export function crowFoot(
  start: Point,
  afterStart: Point,
  beforeEnd: Point,
  end: Point,
  cardinality: LinkFacts['cardinality'],
): string {
  const out = unit(start, afterStart);
  const into = unit(beforeEnd, end);
  const back = { x: -into.x, y: -into.y };
  const many = cardinality === 'many-to-one' || cardinality === 'many-to-many';
  const root = { x: end.x + back.x * 12, y: end.y + back.y * 12 };
  const foot = many
    ? `M${root.x},${root.y} L${end.x - into.y * 7},${end.y + into.x * 7} M${root.x},${root.y} L${end.x},${end.y} M${root.x},${root.y} L${end.x + into.y * 7},${end.y - into.x * 7} ${bar(end, back, 17)}`
    : bar(end, back, 8);
  return `${bar(start, out, 7)} ${bar(start, out, 12)} ${foot}`;
}
