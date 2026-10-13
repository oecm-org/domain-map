export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

/**
 * Where a card goes next to the point it describes: on the side that covers the least of the
 * boxes it must not hide and stays inside the view, a short leader line away from the point.
 */
export function placeCard(
  anchor: { x: number; y: number },
  size: { width: number; height: number },
  avoid: readonly Rect[],
  bounds: Rect,
  gap = 36,
  /** Boxes better left visible too, though less than those in avoid. */
  spare: readonly Rect[] = [],
): Rect {
  const { width, height } = size;
  const candidates: Rect[] = [
    { x: anchor.x + gap, y: anchor.y - height / 2, width, height },
    { x: anchor.x - gap - width, y: anchor.y - height / 2, width, height },
    { x: anchor.x - width / 2, y: anchor.y + gap, width, height },
    { x: anchor.x - width / 2, y: anchor.y - gap - height, width, height },
    { x: anchor.x + gap, y: anchor.y + gap, width, height },
    { x: anchor.x - gap - width, y: anchor.y + gap, width, height },
    { x: anchor.x + gap, y: anchor.y - gap - height, width, height },
    { x: anchor.x - gap - width, y: anchor.y - gap - height, width, height },
  ];
  const clamp = (rect: Rect): Rect => ({
    ...rect,
    x: Math.min(Math.max(rect.x, bounds.x + 8), bounds.x + bounds.width - width - 8),
    y: Math.min(Math.max(rect.y, bounds.y + 8), bounds.y + bounds.height - height - 8),
  });
  let best = clamp(candidates[0] as Rect);
  let bestScore = Infinity;
  candidates.forEach((candidate, order) => {
    // Kept inside the view first, then judged by what it covers there.
    const kept = clamp(candidate);
    const hidden =
      avoid.reduce((sum, box) => sum + overlap(kept, box), 0) * 3 +
      spare.reduce((sum, box) => sum + overlap(kept, box), 0);
    const shift = Math.abs(kept.x - candidate.x) + Math.abs(kept.y - candidate.y);
    // Earlier candidates win ties, so the card keeps to the right where it can.
    const score = hidden + shift * 200 + order;
    if (score < bestScore) {
      best = kept;
      bestScore = score;
    }
  });
  return best;
}

/** The point of a rectangle's border nearest to a point, for the leader line. */
export function nearestPoint(rect: Rect, point: { x: number; y: number }) {
  return {
    x: Math.min(Math.max(point.x, rect.x), rect.x + rect.width),
    y: Math.min(Math.max(point.y, rect.y), rect.y + rect.height),
  };
}
