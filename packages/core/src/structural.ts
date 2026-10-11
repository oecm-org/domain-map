import { validateStructure, type DatasetValidationError } from '@domain-map/schema';
import { createDiagnostic, type Diagnostic } from './diagnostics.ts';
import { joinPointer, resolvePointer } from './pointer.ts';

const STEP_TYPES = ['interaction', 'action', 'choice', 'parallel', 'wait', 'subflow', 'end'];

const PATTERN_MESSAGES: Record<string, string> = {
  '^[a-z0-9]+(-[a-z0-9]+)*$':
    'is not a valid ID (use lowercase letters and digits separated by single hyphens)',
  '^(https?://|mailto:)': 'must be an absolute http(s) or mailto URL',
  '^/': "must start with '/'",
};

/** Validates a parsed dataset against the schema and returns readable diagnostics. */
export function structuralDiagnostics(value: unknown): Diagnostic[] {
  const seen = new Set<string>();
  const diagnostics: Diagnostic[] = [];
  for (const error of validateStructure(value)) {
    const diagnostic = toDiagnostic(error, value);
    const key = `${diagnostic.path}\u0000${diagnostic.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    diagnostics.push(diagnostic);
  }
  return diagnostics;
}

function toDiagnostic(error: DatasetValidationError, root: unknown): Diagnostic {
  const { instancePath: path, params } = error;
  const quote = (value: unknown) => `'${String(value)}'`;

  switch (error.keyword) {
    case 'required':
      return violation(path, `missing required property ${quote(params['missingProperty'])}`);
    case 'additionalProperties': {
      const property = String(params['additionalProperty']);
      return violation(
        joinPointer(path, property),
        `unknown property ${quote(property)} (extension properties must start with 'x-')`,
      );
    }
    case 'enum':
      return violation(
        path,
        `must be one of: ${(params['allowedValues'] as unknown[]).join(', ')}`,
      );
    case 'const':
      return violation(path, `must be ${quote(params['allowedValue'])}`);
    case 'type':
      return violation(path, `must be ${article(String(params['type']))}`);
    case 'pattern': {
      const pattern = String(params['pattern']);
      const actual = resolvePointer(root, path).value;
      const message =
        PATTERN_MESSAGES[pattern] ??
        (pattern.startsWith('^\\d{4}')
          ? 'must be a date (YYYY-MM-DD) or an RFC 3339 date-time with a time zone'
          : `must match the pattern ${pattern}`);
      return violation(path, `${quote(actual)} ${message}`);
    }
    case 'minLength':
      return violation(
        path,
        params['limit'] === 1
          ? 'must not be empty'
          : `must be at least ${params['limit']} characters`,
      );
    case 'maxLength':
      return violation(path, `must be at most ${params['limit']} characters`);
    case 'minItems':
      return violation(path, `must contain at least ${params['limit']} item(s)`);
    case 'minimum':
      return violation(path, `must be at least ${params['limit']}`);
    case 'dependentRequired':
      return violation(
        path,
        `${quote(params['property'])} requires ${quote(params['missingProperty'])}`,
      );
    case 'discriminator':
      return params['error'] === 'mapping'
        ? violation(
            joinPointer(path, 'type'),
            `unknown step type ${quote(params['tagValue'])} (expected one of: ${STEP_TYPES.join(', ')})`,
          )
        : violation(path, `must have a 'type' (one of: ${STEP_TYPES.join(', ')})`);
    default:
      return violation(path, error.message ?? `is invalid (${error.keyword})`);
  }
}

function violation(path: string, message: string): Diagnostic {
  return createDiagnostic('schema-violation', path, message);
}

function article(type: string): string {
  return /^[aeiou]/.test(type) ? `an ${type}` : `a ${type}`;
}
