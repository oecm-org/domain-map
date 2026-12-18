// Tests describe small models in the shape of the view model, which is shorter to write; they are
// validated as the OECM models the generator writes for them.
import { toOecm } from '../../generator/src/oecm.ts';
import {
  validateModel,
  type Dataset,
  type ValidationOptions,
  type ValidationResult,
} from '../src/index.ts';

/** Validates a model written in the shape of the view model, as its OECM model. */
export function validateView(dataset: unknown, options: ValidationOptions = {}): ValidationResult {
  const { specVersion: _version, ...rest } = dataset as Dataset & { specVersion?: string };
  return validateModel(JSON.parse(JSON.stringify(toOecm(rest as Dataset))), options);
}
