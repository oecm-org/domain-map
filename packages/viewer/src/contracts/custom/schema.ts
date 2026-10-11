import { resolvePointer } from '@domain-map/core';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The pointer of an internal reference such as "#/components/schemas/Money". */
export function internalRef(value: unknown): string | undefined {
  if (!isRecord(value) || typeof value['$ref'] !== 'string') return undefined;
  const ref = value['$ref'];
  return ref.startsWith('#') ? ref.slice(1) : undefined;
}

/** A reference to another file, which datasets do not include. */
export function externalRef(value: unknown): string | undefined {
  if (!isRecord(value) || typeof value['$ref'] !== 'string') return undefined;
  return value['$ref'].startsWith('#') ? undefined : value['$ref'];
}

/** The last segment of a pointer: the name a reader knows a definition by. */
export function definitionName(pointer: string): string {
  const last = pointer.split('/').pop() ?? pointer;
  return last.replaceAll('~1', '/').replaceAll('~0', '~');
}

/** The pointer one level up. */
export function parentPointer(pointer: string): string {
  return pointer.slice(0, Math.max(0, pointer.lastIndexOf('/')));
}

export interface Resolved {
  value: unknown;
  /** The references followed, in order. */
  refs: string[];
  /** A reference that points nowhere. */
  missing?: string;
}

/** Follows internal references until a value without one, a missing or a circular reference. */
export function resolve(root: unknown, value: unknown): Resolved {
  const refs: string[] = [];
  let current = value;
  for (let step = 0; step < 32; step++) {
    const pointer = internalRef(current);
    if (pointer === undefined || refs.includes(pointer)) return { value: current, refs };
    refs.push(pointer);
    const found = resolvePointer(root, pointer);
    if (!found.found) return { value: current, refs, missing: pointer };
    current = found.value;
  }
  return { value: current, refs };
}

const text = (value: unknown) => (typeof value === 'string' ? value : undefined);

/** A short description of what a schema allows, such as "array of Posting". */
export function typeSummary(root: unknown, schema: unknown, depth = 0): string {
  if (depth > 6) return '...';
  const ref = internalRef(schema);
  if (ref !== undefined) return definitionName(ref);
  const external = externalRef(schema);
  if (external !== undefined) return `defined in ${external}`;
  if (schema === true) return 'any value';
  if (schema === false) return 'nothing';
  if (!isRecord(schema)) return 'unknown';

  for (const [keyword, joiner] of [
    ['oneOf', ' or '],
    ['anyOf', ' or '],
    ['allOf', ' and '],
  ] as const) {
    const options = schema[keyword];
    if (Array.isArray(options) && options.length > 0) {
      return options.map((option) => typeSummary(root, option, depth + 1)).join(joiner);
    }
  }

  const declared = Array.isArray(schema['type'])
    ? schema['type'].filter((item): item is string => typeof item === 'string')
    : typeof schema['type'] === 'string'
      ? [schema['type']]
      : [];
  const nullable = schema['nullable'] === true || declared.includes('null');
  const types = declared.filter((type) => type !== 'null');
  const format = text(schema['format']);

  let summary: string;
  if (types.includes('array') || (types.length === 0 && 'items' in schema)) {
    summary = `array of ${typeSummary(root, schema['items'], depth + 1)}`;
  } else if (
    (types.includes('object') || types.length === 0) &&
    !('properties' in schema) &&
    isRecord(schema['additionalProperties'])
  ) {
    summary = `map of ${typeSummary(root, schema['additionalProperties'], depth + 1)}`;
  } else if (types.length > 0) {
    summary = types
      .map((type) => (format && type !== 'object' ? `${type} (${format})` : type))
      .join(' or ');
  } else if ('properties' in schema) {
    summary = 'object';
  } else if ('const' in schema) {
    summary = `exactly ${JSON.stringify(schema['const'])}`;
  } else if (Array.isArray(schema['enum'])) {
    summary = 'one of the listed values';
  } else {
    summary = 'any value';
  }
  return nullable ? `${summary} or null` : summary;
}

/** Limits a schema sets, in words. Allowed values (enum) are shown separately. */
export function constraints(schema: unknown): string[] {
  if (!isRecord(schema)) return [];
  const result: string[] = [];
  const number = (key: string) => (typeof schema[key] === 'number' ? schema[key] : undefined);
  const add = (condition: unknown, phrase: string) => {
    if (condition !== undefined && condition !== false) result.push(phrase);
  };
  add(text(schema['pattern']), `matches ${String(schema['pattern'])}`);
  add(number('minLength'), `at least ${number('minLength')} characters`);
  add(number('maxLength'), `at most ${number('maxLength')} characters`);
  add(number('minimum'), `at least ${number('minimum')}`);
  add(number('maximum'), `at most ${number('maximum')}`);
  add(number('exclusiveMinimum'), `more than ${number('exclusiveMinimum')}`);
  add(number('exclusiveMaximum'), `less than ${number('exclusiveMaximum')}`);
  add(number('multipleOf'), `a multiple of ${number('multipleOf')}`);
  add(number('minItems'), `at least ${number('minItems')} items`);
  add(number('maxItems'), `at most ${number('maxItems')} items`);
  add(schema['uniqueItems'] === true || undefined, 'no duplicates');
  add(number('minProperties'), `at least ${number('minProperties')} entries`);
  add(number('maxProperties'), `at most ${number('maxProperties')} entries`);
  add(schema['readOnly'] === true || undefined, 'read only');
  add(schema['writeOnly'] === true || undefined, 'write only');
  add(schema['deprecated'] === true || undefined, 'deprecated');
  if ('default' in schema) result.push(`default ${JSON.stringify(schema['default'])}`);
  return result;
}

/** Whether a schema has inner structure worth expanding (fields, items with fields, options). */
export function hasStructure(root: unknown, schema: unknown, depth = 0): boolean {
  if (depth > 8) return false;
  const { value } = resolve(root, schema);
  if (!isRecord(value)) return false;
  if (isRecord(value['properties']) && Object.keys(value['properties']).length > 0) return true;
  if (['oneOf', 'anyOf', 'allOf'].some((key) => Array.isArray(value[key]))) return true;
  if (isRecord(value['additionalProperties']))
    return hasStructure(root, value['additionalProperties'], depth + 1);
  if ('items' in value) return hasStructure(root, value['items'], depth + 1);
  return false;
}

/** Whether a value looks like a JSON Schema rather than another part of a contract. */
export function looksLikeSchema(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return ['type', 'properties', 'items', 'allOf', 'oneOf', 'anyOf', 'enum', '$ref', 'format'].some(
    (key) => key in value,
  );
}

/** Every internal reference inside a value, in document order, each once. */
export function referencesIn(value: unknown): string[] {
  const found: string[] = [];
  const visit = (node: unknown) => {
    if (Array.isArray(node)) node.forEach(visit);
    else if (isRecord(node)) {
      const ref = internalRef(node);
      if (ref !== undefined && !found.includes(ref)) found.push(ref);
      for (const [key, child] of Object.entries(node)) if (key !== '$ref') visit(child);
    }
  };
  visit(value);
  return found;
}
