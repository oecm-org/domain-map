/** A box on the home page's board, in board coordinates. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** How far from a corner a line may meet a side, so that it never meets a rounded corner. */
const INSET = 6;

/**
 * The line from one box to another, as an SVG path that leaves and enters them at the sides that
 * face each other, where it is closest to the other box: the left and right sides when the boxes
 * stand side by side, otherwise the top and the bottom. Undefined when the boxes overlap, such
 * as a component inside its domain: a line inside a box would only cross it.
 */
export function connector(from: Box, to: Box): string | undefined {
  const across = to.left >= from.right || to.right <= from.left;
  const above = to.bottom <= from.top || to.top >= from.bottom;
  if (!across && !above) return undefined;
  const middle = (box: Box) => ({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 });
  const clamp = (value: number, low: number, high: number) =>
    low > high ? (low + high) / 2 : Math.min(Math.max(value, low), high);
  const toward = middle(to);
  const back = middle(from);
  // Boxes side by side meet at their left and right sides, even when one is also higher: the
  // components of the architecture are stacked, so their tops and bottoms face each other.
  if (across) {
    const rightward = to.left >= from.right;
    const start = {
      x: rightward ? from.right : from.left,
      y: clamp(toward.y, from.top + INSET, from.bottom - INSET),
    };
    const end = {
      x: rightward ? to.left : to.right,
      y: clamp(back.y, to.top + INSET, to.bottom - INSET),
    };
    const bend = (start.x + end.x) / 2;
    return `M${start.x},${start.y} C${bend},${start.y} ${bend},${end.y} ${end.x},${end.y}`;
  }
  const downward = to.top >= from.bottom;
  const start = {
    x: clamp(toward.x, from.left + INSET, from.right - INSET),
    y: downward ? from.bottom : from.top,
  };
  const end = {
    x: clamp(back.x, to.left + INSET, to.right - INSET),
    y: downward ? to.top : to.bottom,
  };
  const bend = (start.y + end.y) / 2;
  return `M${start.x},${start.y} C${start.x},${bend} ${end.x},${bend} ${end.x},${end.y}`;
}
