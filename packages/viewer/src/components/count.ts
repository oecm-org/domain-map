/** A number with its noun, in the plural unless it is one: "1 flow", "3 flows". */
export function count(value: number, noun: string): string {
  return `${value.toLocaleString('en')} ${noun}${value === 1 ? '' : 's'}`;
}
