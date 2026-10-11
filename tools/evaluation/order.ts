/** Moves the first items to the end, so that over several tasks each viewer comes first. */
export function rotate<T>(items: readonly T[], by: number): T[] {
  if (items.length === 0) return [];
  const shift = ((by % items.length) + items.length) % items.length;
  return [...items.slice(shift), ...items.slice(0, shift)];
}

/**
 * Shuffles deterministically for a seed, for example the date, so that a session keeps its
 * order while different days see different orders.
 */
export function shuffle<T>(items: readonly T[], seed: number): T[] {
  let state = seed % 2147483648;
  const random = () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other] as T, copy[index] as T];
  }
  return copy;
}

/** Today as a number such as 20261011, used as the seed for blind sessions. */
export function todaySeed(date = new Date()): number {
  return Number(date.toISOString().slice(0, 10).replaceAll('-', ''));
}
