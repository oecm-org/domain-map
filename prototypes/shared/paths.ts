export interface Point {
  x: number;
  y: number;
}

/** An orthogonal path with rounded corners through the points. */
export function roundedPath(points: readonly Point[], radius = 10): string {
  if (points.length < 2) return '';
  const first = points[0] as Point;
  let path = `M${first.x},${first.y}`;
  for (let index = 1; index < points.length - 1; index++) {
    const previous = points[index - 1] as Point;
    const corner = points[index] as Point;
    const next = points[index + 1] as Point;
    const into = Math.min(radius, distance(previous, corner) / 2);
    const out = Math.min(radius, distance(corner, next) / 2);
    const before = towards(corner, previous, into);
    const after = towards(corner, next, out);
    path += ` L${before.x},${before.y} Q${corner.x},${corner.y} ${after.x},${after.y}`;
  }
  const last = points.at(-1) as Point;
  return `${path} L${last.x},${last.y}`;
}

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function towards(from: Point, to: Point, length: number): Point {
  const total = distance(from, to) || 1;
  return {
    x: from.x + ((to.x - from.x) / total) * length,
    y: from.y + ((to.y - from.y) / total) * length,
  };
}
