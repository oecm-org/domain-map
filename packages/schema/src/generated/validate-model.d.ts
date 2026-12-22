// Generated from spec/oecm-1.1 by scripts/build.ts. Do not edit.
export interface ModelValidationError {
  instancePath: string;
  schemaPath: string;
  keyword: string;
  params: Record<string, unknown>;
  message?: string;
}

export interface ModelValidateFunction {
  (data: unknown): boolean;
  errors?: ModelValidationError[] | null;
}

declare const validate: ModelValidateFunction;
export default validate;
