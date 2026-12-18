import { validateStructure, type ModelValidationError } from '@domain-map/schema';
import { createDiagnostic, type Diagnostic } from './diagnostics.ts';
import { joinPointer, resolvePointer } from './pointer.ts';

const ID = '[a-z0-9]+([._-][a-z0-9]+)*';

const PATTERN_MESSAGES: Record<string, string> = {
  [`^${ID}$`]:
    'is not a valid local ID (use lowercase letters and digits in groups separated by a single -, _ or .)',
  [`^(/?${ID}|${ID}/${ID})$`]:
    "is not a valid reference (write 'local-id', 'namespace/local-id' or '/local-id')",
  [`^(${ID}/)?${ID}$`]: "is not a valid ID (write 'local-id' or 'namespace/local-id')",
  '^[A-Za-z][A-Za-z0-9+.-]*:[^\\s]*$': 'must be an absolute URI',
  '^[^\\s@]+@[^\\s@]+$': 'must be an email address',
  '^(/([^/~]|~[01])*)*$': 'must be a JSON Pointer',
  '^[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*$': 'must be a language tag, such as en or de-CH',
  '^/': "must start with '/'",
};

/** Validates a parsed model against the OECM schemas and returns readable diagnostics. */
export function structuralDiagnostics(value: unknown): Diagnostic[] {
  const seen = new Set<string>();
  const diagnostics: Diagnostic[] = [];
  for (const error of validateStructure(value)) {
    const diagnostic = toDiagnostic(error, value);
    if (!diagnostic) continue;
    const key = `${diagnostic.path}\u0000${diagnostic.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    diagnostics.push(diagnostic);
  }
  return diagnostics;
}

function toDiagnostic(error: ModelValidationError, root: unknown): Diagnostic | undefined {
  const { instancePath: path, params } = error;
  const quote = (value: unknown) => `'${String(value)}'`;

  switch (error.keyword) {
    // What a conditional or a combination says is reported by the keywords inside it.
    case 'if':
    case 'not':
    case 'anyOf':
    case 'oneOf':
    case 'allOf':
      return undefined;
    case 'required':
      return violation(path, `missing required property ${quote(params['missingProperty'])}`);
    case 'additionalProperties':
    case 'unevaluatedProperties': {
      const property = String(params['additionalProperty'] ?? params['unevaluatedProperty']);
      return violation(
        joinPointer(path, property),
        `unknown property ${quote(property)} (extension properties must start with 'x-')`,
      );
    }
    case 'propertyNames':
      return violation(joinPointer(path, String(params['propertyName'])), 'is not a valid key');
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
      const found = resolvePointer(root, path);
      const message =
        PATTERN_MESSAGES[pattern] ??
        (pattern.startsWith('^\\d{4}')
          ? 'must be a date (YYYY-MM-DD) or an RFC 3339 date-time with a time zone'
          : `must match the pattern ${pattern}`);
      // A key that is not an identifier is reported at the key.
      const actual = found.found ? found.value : path.slice(path.lastIndexOf('/') + 1);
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
    case 'uniqueItems':
      return violation(path, 'must not list an item twice');
    case 'minimum':
      return violation(path, `must be at least ${params['limit']}`);
    case 'maximum':
      return violation(path, `must be at most ${params['limit']}`);
    case 'minProperties':
      return violation(path, 'must not be empty');
    case 'dependentRequired':
      return violation(
        path,
        `${quote(params['property'])} requires ${quote(params['missingProperty'])}`,
      );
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
