// Builds what DomainMap needs to read OECM models from the local copy of the OECM JSON Schemas in
// spec: the standalone validator, and the map of where entities and references are. Both come from
// the latest minor version, which only adds to the earlier one and so describes its models too; the
// map also names the members that it adds. The TypeScript types are written by hand in src/oecm.ts.
// Run with `npm run build:schema`; the outputs are committed.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import standaloneModule from 'ajv/dist/standalone/index.js';

const OECM_VERSION = '1.1';
/** The version before, whose models are read as well. */
const EARLIER_VERSION = '1.0';
const root = join(import.meta.dirname, '..');
const specDir = join(root, 'spec', `oecm-${OECM_VERSION}`);
const generatedDir = join(root, 'src', 'generated');
const banner = `// Generated from spec/oecm-${OECM_VERSION} by scripts/build.ts. Do not edit.`;
const BASE = `https://apostx.github.io/open-enterprise-context-model/schemas/${OECM_VERSION}/`;

/** Every schema file, relative to the version directory; the model schema comes last. */
const FILES = [
  'core.schema.json',
  ...[
    'asyncapi',
    'avro',
    'backstage',
    'calm',
    'dbml',
    'graphql',
    'json-schema',
    'openapi',
    'protobuf',
    'prov',
    'skos',
    'structurizr',
  ].map((name) => `formats/${name}.schema.json`),
  ...[
    'business',
    'architecture',
    'deployment',
    'operations',
    'source',
    'data',
    'contracts',
    'knowledge',
    'ai',
    'glossary',
    'documents',
    'flows',
    'views',
  ].map((name) => `modules/${name}.schema.json`),
  'model.schema.json',
];

type Json = Record<string, unknown>;

// String length in Unicode code points, as JSON Schema defines it (same as Ajv's runtime helper).
const UCS2LENGTH = `function ucs2length(value) {
  let length = 0;
  let position = 0;
  while (position < value.length) {
    length++;
    const code = value.charCodeAt(position++);
    if (code >= 0xd800 && code <= 0xdbff && position < value.length) {
      if ((value.charCodeAt(position) & 0xfc00) === 0xdc00) position++;
    }
  }
  return length;
}`;

// Structural equality of JSON values, for uniqueItems and const (as Ajv's runtime helper).
const DEEP_EQUAL = `function deepEqual(a, b) {
  if (a === b) return true;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) if (!deepEqual(a[i], b[i])) return false;
      return true;
    }
    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length) return false;
    for (const key of keys) {
      if (!Object.prototype.hasOwnProperty.call(b, key) || !deepEqual(a[key], b[key])) return false;
    }
    return true;
  }
  return a !== a && b !== b;
}`;

const schemas = new Map<string, Json>(
  FILES.map((file) => [file, forReading(JSON.parse(readFileSync(join(specDir, file), 'utf8')))]),
);

/**
 * Adapts the normative schemas to what DomainMap reads: one resolved document, either as written
 * (local identifiers) or in the normalized form that OECM tools export (qualified identifiers as
 * the keys of collections, and `nestedModels`).
 */
function forReading(schema: Json): Json {
  const id = String(schema['$id']);
  if (id.endsWith('/core.schema.json')) {
    const defs = schema['$defs'] as Json;
    defs['qualifiedId'] = {
      description:
        "The key of an entity: its local identifier, or 'namespace/local-id' in the normalized form.",
      type: 'string',
      pattern: '^([a-z0-9]+([._-][a-z0-9]+)*/)?[a-z0-9]+([._-][a-z0-9]+)*$',
      maxLength: 164,
    };
  }
  if (id.endsWith('/model.schema.json')) {
    const model = (schema['$defs'] as Record<string, Json>)['model'] as Json;
    (model['properties'] as Json)['nestedModels'] = {
      description: 'What the nested models say about themselves, in the normalized form.',
      type: 'array',
      items: { type: 'object' },
    };
  }
  const depth = id.includes('/modules/') || id.includes('/formats/') ? '../' : '';
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(visit);
    if (value === null || typeof value !== 'object') return;
    const node = value as Json;
    if ('x-oecm-collection' in node && node['propertyNames'])
      node['propertyNames'] = { $ref: `${depth}core.schema.json#/$defs/qualifiedId` };
    for (const child of Object.values(node)) visit(child);
  };
  visit(schema);
  return schema;
}

/**
 * Schema files of what DomainMap does not read: the format blocks, which only exporters use, and
 * the views and styles, which other viewers draw. The validator only checks that they are
 * objects, which keeps it small enough for the viewer's first load.
 */
const LOOSE = ['formats/', 'modules/views.schema.json'];

/**
 * Marks the members that a schema has and that of the earlier version does not, as
 * `x-oecm-added`. What is new as a whole, such as a module, is marked where it is used.
 */
function markAdded(schema: unknown, earlier: unknown): void {
  if (schema === null || typeof schema !== 'object') return;
  if (earlier === null || typeof earlier !== 'object') return;
  const [node, before] = [schema as Json, earlier as Json];
  if (isObject(node['properties']) && isObject(before['properties'])) {
    const known = before['properties'];
    const added = Object.keys(node['properties']).filter((name) => !Object.hasOwn(known, name));
    if (added.length > 0) node['x-oecm-added'] = added;
  }
  for (const [name, child] of Object.entries(node)) markAdded(child, before[name]);
}

function isObject(value: unknown): value is Json {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

for (const [file, schema] of schemas) {
  const path = join(root, 'spec', `oecm-${EARLIER_VERSION}`, file);
  if (!existsSync(path) || LOOSE.some((prefix) => file.startsWith(prefix))) continue;
  markAdded(schema, forReading(JSON.parse(readFileSync(path, 'utf8'))));
}

// ---------------------------------------------------------------------------------------------
// The shape map: where entities, references and added members are, for the checks after the schema.

interface Shape {
  r?: string[];
  c?: true;
  k?: string;
  n?: string[];
  p?: Record<string, number[]>;
  a?: number[];
  i?: number[];
}

function writeShapes(): void {
  const shapes: Shape[] = [];
  const indexOf = new Map<object, number>();

  const resolve = (reference: string, base: string): { node: Json; base: string } => {
    const url = new URL(reference, base);
    const file = url.href.replace(/#.*$/, '');
    let node: unknown = schemas.get(file.slice(BASE.length));
    if (!node) throw new Error(`unknown schema ${file}`);
    const pointer = decodeURIComponent(url.hash.slice(1));
    for (const token of pointer === '' ? [] : pointer.slice(1).split('/'))
      node = (node as Json)[token.replaceAll('~1', '/').replaceAll('~0', '~')];
    if (!node || typeof node !== 'object') throw new Error(`unresolved ${reference} in ${base}`);
    return { node: node as Json, base: file };
  };

  const shapeOf = (node: Json, base: string): number => {
    const known = indexOf.get(node);
    if (known !== undefined) return known;
    const index = shapes.length;
    const shape: Shape = {};
    shapes.push(shape);
    indexOf.set(node, index);
    collect(node, base, shape, new Set());
    return index;
  };

  const add = (list: number[] | undefined, index: number): number[] =>
    list?.includes(index) ? list : [...(list ?? []), index];

  // Merges what a schema node says about the instance into one shape, through "$ref" and every
  // applicator: a member that one branch describes and another does not keeps both, so that the
  // walk never misses a reference; the walk removes duplicates.
  const collect = (node: Json, base: string, shape: Shape, seen: Set<object>): void => {
    if (seen.has(node)) return;
    seen.add(node);
    const annotation = node['x-oecm-ref'] as { types: string[]; containment?: boolean } | undefined;
    if (annotation) {
      shape.r = annotation.types;
      if (annotation.containment) shape.c = true;
    }
    if (typeof node['x-oecm-collection'] === 'string') shape.k = node['x-oecm-collection'];
    for (const name of (node['x-oecm-added'] as string[] | undefined) ?? [])
      if (!shape.n?.includes(name)) shape.n = [...(shape.n ?? []), name];
    if (typeof node['$ref'] === 'string') {
      const target = resolve(node['$ref'], base);
      collect(target.node, target.base, shape, seen);
    }
    const properties = node['properties'] as Record<string, Json> | undefined;
    for (const [name, child] of Object.entries(properties ?? {})) {
      shape.p ??= {};
      shape.p[name] = add(shape.p[name], shapeOf(child, base));
    }
    const additional = node['additionalProperties'];
    if (additional && typeof additional === 'object')
      shape.a = add(shape.a, shapeOf(additional as Json, base));
    const items = node['items'];
    if (items && typeof items === 'object') shape.i = add(shape.i, shapeOf(items as Json, base));
    for (const prefix of (node['prefixItems'] as Json[] | undefined) ?? [])
      shape.i = add(shape.i, shapeOf(prefix, base));
    for (const keyword of ['allOf', 'anyOf', 'oneOf'])
      for (const branch of (node[keyword] as Json[] | undefined) ?? [])
        collect(branch, base, shape, seen);
    for (const keyword of ['then', 'else']) {
      const branch = node[keyword];
      if (branch && typeof branch === 'object') collect(branch as Json, base, shape, seen);
    }
  };

  shapeOf(schemas.get('model.schema.json')!, `${BASE}model.schema.json`);

  // Only shapes that lead to an entity, a reference or an added member are kept, renumbered, the
  // model first.
  const keep = shapes.map(
    (shape) => shape.r !== undefined || shape.k !== undefined || shape.n !== undefined,
  );
  for (let changed = true; changed;) {
    changed = false;
    shapes.forEach((shape, index) => {
      if (keep[index]) return;
      const children = [
        ...Object.values(shape.p ?? {}).flat(),
        ...(shape.a ?? []),
        ...(shape.i ?? []),
      ];
      if (children.some((child) => keep[child])) {
        keep[index] = true;
        changed = true;
      }
    });
  }
  const number = new Map<number, number>();
  shapes.forEach((_, index) => {
    if (keep[index]) number.set(index, number.size);
  });
  const renumber = (list: number[] | undefined): number[] | undefined => {
    const kept = list?.filter((index) => keep[index]).map((index) => number.get(index)!);
    return kept && kept.length > 0 ? kept : undefined;
  };
  const kept: Shape[] = [];
  shapes.forEach((shape, index) => {
    if (!keep[index]) return;
    const result: Shape = {};
    if (shape.r) result.r = shape.r;
    if (shape.c) result.c = true;
    if (shape.k) result.k = shape.k;
    if (shape.n) result.n = shape.n;
    const members = Object.entries(shape.p ?? {}).flatMap(([name, list]) => {
      const renumbered = renumber(list);
      return renumbered ? [[name, renumbered] as const] : [];
    });
    if (members.length > 0) result.p = Object.fromEntries(members);
    const additional = renumber(shape.a);
    if (additional) result.a = additional;
    const items = renumber(shape.i);
    if (items) result.i = items;
    kept.push(result);
  });

  writeFileSync(
    join(generatedDir, 'shapes.ts'),
    `${banner}
// Where the entities and references of a model are, as the x-oecm-collection and x-oecm-ref
// annotations of the schemas say, and the members that OECM ${OECM_VERSION} adds to ${EARLIER_VERSION}: one entry per
// schema node that leads to one, the model first.

export interface Shape {
  /** The entity types a reference here may point to; an empty list means any. */
  readonly r?: readonly string[];
  /** A step of a containment hierarchy. */
  readonly c?: true;
  /** A collection of entities of this type. */
  readonly k?: string;
  /** Members that OECM ${OECM_VERSION} adds, which a model of ${EARLIER_VERSION} cannot have. */
  readonly n?: readonly string[];
  /** Members, by name: the shapes that apply to each. */
  readonly p?: Readonly<Record<string, readonly number[]>>;
  /** The shapes of the members not named in p. */
  readonly a?: readonly number[];
  /** The shapes of the items of a list. */
  readonly i?: readonly number[];
}

export const SHAPES: readonly Shape[] = ${JSON.stringify(kept)};
`,
  );
}

// ---------------------------------------------------------------------------------------------
// The validator.

function writeValidator(): void {
  const ajv = new Ajv2020({
    allErrors: true,
    strict: true,
    strictRequired: false,
    allowUnionTypes: true,
    inlineRefs: false,
    code: { source: true, esm: true },
  });
  for (const file of FILES.slice(0, -1)) {
    if (!LOOSE.some((prefix) => file.startsWith(prefix)))
      ajv.addSchema(forValidation(schemas.get(file)) as Json);
  }
  const validate = ajv.compile(forValidation(schemas.get('model.schema.json')) as Json);
  // The CommonJS module's default export is the function itself; its typings expose it as .default.
  const standaloneCode = standaloneModule.default;
  writeFileSync(
    join(generatedDir, 'validate-model.js'),
    `${banner}\n${selfContained(standaloneCode(ajv, validate))}\n`,
  );
  writeFileSync(
    join(generatedDir, 'validate-model.d.ts'),
    `${banner}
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
`,
  );
}

// Ajv's ESM output still requires its string-length helper; inline it so the validator has no
// runtime dependencies and works in browsers.
function selfContained(code: string): string {
  const inlined = code
    .replaceAll('require("ajv/dist/runtime/ucs2length").default', 'ucs2length')
    .replaceAll('require("ajv/dist/runtime/equal").default', 'deepEqual');
  if (inlined.includes('require('))
    throw new Error(
      `Unexpected require() in the generated validator: ${[...new Set(inlined.match(/require\([^)]*\)/g))].join(', ')}`,
    );
  return `${inlined}\n${UCS2LENGTH}\n${DEEP_EQUAL}`;
}

/** Patterns that stand for the formats of the schemas, so that the validator needs no library. */
const FORMAT_PATTERNS: Record<string, string | undefined> = {
  uri: '^[A-Za-z][A-Za-z0-9+.-]*:[^\\s]*$',
  email: '^[^\\s@]+@[^\\s@]+$',
  'json-pointer': '^(/([^/~]|~[01])*)*$',
};

// A copy of a schema for the validator: without the annotations that only readers, editors and
// the shape map use, which keeps them out of the viewer's first load, and with each format that
// matters written as a pattern.
function forValidation(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(forValidation);
  if (value === null || typeof value !== 'object') return value;
  const node = value as Json;
  // What DomainMap does not read is only checked to be an object.
  const reference = typeof node['$ref'] === 'string' ? node['$ref'] : '';
  if (LOOSE.some((prefix) => reference.replace(/^(\.\.\/)+/, '').startsWith(prefix)))
    return { type: 'object' };
  const result: Json = {};
  for (const [name, child] of Object.entries(node)) {
    if (name === 'description' || name === 'examples' || name === 'format') continue;
    if (name.startsWith('x-oecm-')) continue;
    result[name] =
      name === 'properties' || name === '$defs' ? keepNames(child) : forValidation(child);
  }
  const pattern = typeof node['format'] === 'string' ? FORMAT_PATTERNS[node['format']] : undefined;
  if (pattern) {
    if (typeof result['pattern'] === 'string')
      result['allOf'] = [...((result['allOf'] as unknown[]) ?? []), { pattern }];
    else result['pattern'] = pattern;
  }
  return result;
}

// Member and definition names are kept even when one is called "description".
function keepNames(properties: unknown): unknown {
  if (properties === null || typeof properties !== 'object') return properties;
  return Object.fromEntries(
    Object.entries(properties).map(([name, child]) => [name, forValidation(child)]),
  );
}

writeShapes();
writeValidator();
