// JSON Schema helpers for the contract prototypes. resolve, typeSummary and constraints come
// from the structured contract view on archive/candidate/contract-custom; the field tree is new.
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

/** The last segment of a pointer: the name a reader knows a definition by. */
export function definitionName(pointer: string): string {
  const last = pointer.split('/').pop() ?? pointer;
  return last.replaceAll('~1', '/').replaceAll('~0', '~');
}

export interface Resolved {
  value: unknown;
  /** The references followed, in order. */
  refs: string[];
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
    if (!found.found) return { value: current, refs };
    current = found.value;
  }
  return { value: current, refs };
}

const text = (value: unknown) => (typeof value === 'string' ? value : undefined);

/** A short description of what a schema allows, such as "array of Posting". */
export function typeSummary(root: unknown, schema: unknown, depth = 0): string {
  if (depth > 6) return '…';
  const ref = internalRef(schema);
  if (ref !== undefined) return definitionName(ref);
  if (schema === true) return 'any value';
  if (!isRecord(schema)) return 'unknown';

  const declared = Array.isArray(schema['type'])
    ? schema['type'].filter((item): item is string => typeof item === 'string')
    : typeof schema['type'] === 'string'
      ? [schema['type']]
      : [];
  // OpenAPI 3.0 marks a nullable value with nullable: true, JSON Schema with type null.
  const nullable = schema['nullable'] === true || declared.includes('null');
  const orNull = (summary: string) => (nullable ? `${summary} or null` : summary);

  for (const [keyword, joiner] of [
    ['oneOf', ' or '],
    ['anyOf', ' or '],
    ['allOf', ' and '],
  ] as const) {
    const options = schema[keyword];
    if (Array.isArray(options) && options.length > 0) {
      return orNull(options.map((option) => typeSummary(root, option, depth + 1)).join(joiner));
    }
  }

  const types = declared.filter((type) => type !== 'null');
  const format = text(schema['format']);

  let summary: string;
  if (declared.length > 0 && types.length === 0) {
    return 'null';
  } else if ('const' in schema) {
    summary = `exactly ${JSON.stringify(schema['const'])}`;
  } else if (types.includes('array') || (types.length === 0 && 'items' in schema)) {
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
  } else if (Array.isArray(schema['enum'])) {
    summary = 'one of the listed values';
  } else {
    summary = 'any value';
  }
  return orNull(summary);
}

/** Limits a schema sets, in words. Allowed values (enum) are kept apart. */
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
  add(number('minItems'), `at least ${number('minItems')} items`);
  add(number('maxItems'), `at most ${number('maxItems')} items`);
  add(schema['uniqueItems'] === true || undefined, 'no duplicates');
  add(schema['readOnly'] === true || undefined, 'read only');
  add(schema['writeOnly'] === true || undefined, 'write only');
  add(schema['deprecated'] === true || undefined, 'deprecated');
  if ('default' in schema) result.push(`default ${JSON.stringify(schema['default'])}`);
  return result;
}

/** One field of a payload, with the fields inside it. The same shape for every format. */
export interface Field {
  name: string;
  /** What the field holds, such as "string (date-time)", "Money" or "array of Posting". */
  type: string;
  /** Undefined when the format does not say, as in protobuf 3. */
  required?: boolean;
  description?: string;
  constraints: string[];
  /** Allowed values. */
  values?: string[];
  /** The named definition the field's type comes from, such as "Money". */
  definition?: string;
  /** Where a parameter goes: path, query, header or cookie. */
  location?: string;
  children: Field[];
  /** The definition contains itself here; the tree stops. */
  recursive?: boolean;
}

/** The fields of an object schema, or of the items of an array schema, references followed. */
export function schemaFields(root: unknown, schema: unknown, seen: string[] = []): Field[] {
  const { value, refs } = resolve(root, schema);
  // A definition that contains itself, for example through allOf, stops here.
  if (!isRecord(value) || refs.some((ref) => seen.includes(ref))) return [];
  const trail = [...seen, ...refs];
  if (isRecord(value['items']) || internalRef(value['items']) !== undefined)
    return schemaFields(root, value['items'], trail);
  const fields: Field[] = [];
  for (const part of ['allOf', 'oneOf', 'anyOf']) {
    const options = value[part];
    if (!Array.isArray(options)) continue;
    for (const option of options) {
      const found = schemaFields(root, option, trail);
      // Only one of several alternatives is sent, so none of their fields is required as such.
      fields.push(
        ...(part === 'allOf'
          ? found
          : found.map((field) => (field.required ? { ...field, required: false } : field))),
      );
    }
  }
  const properties = isRecord(value['properties']) ? value['properties'] : {};
  const required = Array.isArray(value['required']) ? value['required'] : [];
  for (const [name, property] of Object.entries(properties)) {
    fields.push(schemaField(root, name, property, required.includes(name), trail));
  }
  return fields;
}

export function schemaField(
  root: unknown,
  name: string,
  schema: unknown,
  required: boolean | undefined,
  seen: string[] = [],
): Field {
  const { value, refs } = resolve(root, schema);
  const item = isRecord(value) ? value : {};
  const items = isRecord(item['items']) ? resolve(root, item['items']) : undefined;
  const named = refs.at(-1) ?? items?.refs.at(-1);
  const recursive = [...refs, ...(items?.refs ?? [])].some((ref) => seen.includes(ref));
  const description =
    text(isRecord(schema) ? schema['description'] : undefined) ?? text(item['description']);
  const enumSource = isRecord(items?.value) ? items.value : item;
  const field: Field = {
    name,
    type: typeSummary(root, schema),
    ...(required === undefined ? {} : { required }),
    constraints: constraints(item),
    // The definitions followed to get here go along, so one that contains itself stops.
    children: recursive ? [] : schemaFields(root, value, [...seen, ...refs]),
  };
  if (description) field.description = description;
  if (Array.isArray(enumSource['enum'])) field.values = enumSource['enum'].map(String);
  if (named) field.definition = definitionName(named);
  if (recursive) field.recursive = true;
  return field;
}

/** Every field in a tree with its path, depth first. Array items add "[]" to the path. */
export function walkFields(
  fields: readonly Field[],
  visit: (field: Field, path: string[]) => void,
  path: string[] = [],
) {
  for (const field of fields) {
    const here = [...path, field.name];
    visit(field, here);
    walkFields(field.children, visit, field.type.startsWith('array of') ? [...here, '[]'] : here);
  }
}

/** A field path as a reader writes it, such as "postings[].account". */
export function pathText(path: readonly string[]): string {
  return path.reduce(
    (result, segment) =>
      segment === '[]' ? `${result}[]` : result === '' ? segment : `${result}.${segment}`,
    '',
  );
}
