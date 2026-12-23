import {
  OECM_VERSIONS,
  SHAPES,
  validateStructure,
  type ModelValidationError,
  type Shape,
} from '@domain-map/schema';
import { createDiagnostic, type Diagnostic } from './diagnostics.ts';
import { isRecord } from './guards.ts';
import { joinPointer, resolvePointer } from './pointer.ts';

const ID = '[a-z0-9]+([._-][a-z0-9]+)*';

/** An endpoint of a deployment: it has a `url` or, from 1.1 on, a `command`. */
const ENDPOINT = /^\/deployments\/[^/]+\/endpoints\/\d+$/;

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

/**
 * Validates a parsed model against the OECM schemas and returns readable diagnostics. The schemas
 * are those of the latest version; what they add is no part of a model of an earlier one.
 */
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
  if (isRecord(value) && value['oecm'] !== LATEST_VERSION) diagnostics.push(...laterMembers(value));
  return diagnostics;
}

/** The shapes of a named member; not those of a name such as `__proto__`, which every object has. */
function ownShapes(shape: Shape, name: string): readonly number[] | undefined {
  return shape.p && Object.hasOwn(shape.p, name) ? shape.p[name] : undefined;
}

const LATEST_VERSION = OECM_VERSIONS[OECM_VERSIONS.length - 1];

/** Reports the members that the latest version of OECM adds, in a model of an earlier one. */
function laterMembers(model: Record<string, unknown>): Diagnostic[] {
  const found = new Map<string, Diagnostic>();
  const walk = (value: unknown, shapes: readonly number[], path: string) => {
    for (const shapeIndex of shapes) {
      const shape = SHAPES[shapeIndex];
      if (!shape) continue;
      if (Array.isArray(value)) {
        value.forEach((item, at) => walk(item, shape.i ?? [], joinPointer(path, at)));
        continue;
      }
      if (!isRecord(value)) continue;
      for (const [name, member] of Object.entries(value)) {
        const memberPath = joinPointer(path, name);
        if (shape.n?.includes(name))
          found.set(
            memberPath,
            violation(
              memberPath,
              `'${name}' came with OECM ${LATEST_VERSION}, and the model states ${String(model['oecm'])}; write oecm: '${LATEST_VERSION}' to use it`,
            ),
          );
        else walk(member, ownShapes(shape, name) ?? shape.a ?? [], memberPath);
      }
    }
  };
  walk(model, [0], '');
  return [...found.values()];
}

function toDiagnostic(error: ModelValidationError, root: unknown): Diagnostic | undefined {
  const { instancePath: path, params } = error;
  const quote = (value: unknown) => `'${String(value)}'`;

  switch (error.keyword) {
    // What a conditional or a combination says is reported by the keywords inside it.
    case 'if':
    case 'not':
    case 'anyOf':
    case 'allOf':
      return undefined;
    case 'oneOf':
      // Nothing inside it fails when an endpoint has both of what it has one of.
      return ENDPOINT.test(path) && params['passingSchemas']
        ? violation(path, "cannot have both 'url' and 'command'")
        : undefined;
    case 'required':
      if (ENDPOINT.test(path) && error.schemaPath.startsWith('#/oneOf/')) {
        if (params['missingProperty'] !== 'url') return undefined;
        const either = isRecord(root) && root['oecm'] === LATEST_VERSION ? " or 'command'" : '';
        return violation(path, `missing required property 'url'${either}`);
      }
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
