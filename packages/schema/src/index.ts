import validateGenerated, { type DatasetValidationError } from './generated/validate-dataset.js';

export type * from './generated/dataset.ts';
export type { DatasetValidationError } from './generated/validate-dataset.js';

/** The dataset format version this package describes. */
export const SPEC_VERSION = '0.7';

/**
 * Validates a parsed dataset against the published JSON Schema. Uses precompiled code, so it
 * needs no runtime schema compilation and works under a strict Content Security Policy.
 */
export function validateStructure(data: unknown): DatasetValidationError[] {
  return validateGenerated(data) ? [] : [...(validateGenerated.errors ?? [])];
}
