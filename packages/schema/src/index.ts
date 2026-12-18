import validateGenerated, { type ModelValidationError } from './generated/validate-model.js';

export type * from './oecm.ts';
export type { ModelValidationError } from './generated/validate-model.js';
export { SHAPES, type Shape } from './generated/shapes.ts';

/** The version of OECM whose models DomainMap reads. */
export const OECM_VERSION = '1.0';

/**
 * Validates a parsed model against the local copy of the OECM 1.0 JSON Schemas. Uses
 * precompiled code, so it needs no runtime schema compilation and works under a strict Content
 * Security Policy.
 */
export function validateStructure(data: unknown): ModelValidationError[] {
  return validateGenerated(data) ? [] : [...(validateGenerated.errors ?? [])];
}
