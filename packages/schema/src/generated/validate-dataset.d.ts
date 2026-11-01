// Generated from spec/0.8/dataset.schema.yaml by scripts/build.ts. Do not edit.
export interface DatasetValidationError {
  instancePath: string;
  schemaPath: string;
  keyword: string;
  params: Record<string, unknown>;
  message?: string;
}

export interface DatasetValidateFunction {
  (data: unknown): boolean;
  errors?: DatasetValidationError[] | null;
}

declare const validate: DatasetValidateFunction;
export default validate;
