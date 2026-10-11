/**
 * Returns the extension properties (names starting with "x-") of a dataset object. The
 * generated types leave them out, so code reads them through this helper.
 */
export function extensionsOf(value: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([key]) => key.startsWith('x-')));
}
