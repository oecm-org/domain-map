import validateGenerated, { type ModelValidationError } from './generated/validate-model.js';

export type * from './oecm.ts';
export type { ModelValidationError } from './generated/validate-model.js';
export { SHAPES, type Shape } from './generated/shapes.ts';

/** The versions of OECM whose models DomainMap reads, the earliest first. */
export const OECM_VERSIONS = ['1.0', '1.1'] as const;

/**
 * Validates a parsed model against the local copy of the OECM 1.1 JSON Schemas, which describe the
 * models of 1.0 too; `SHAPES` names the members that a model of 1.0 cannot have. Uses
 * precompiled code, so it needs no runtime schema compilation and works under a strict Content
 * Security Policy.
 */
export function validateStructure(data: unknown): ModelValidationError[] {
  return validateGenerated(data) ? [] : [...(validateGenerated.errors ?? [])];
}
