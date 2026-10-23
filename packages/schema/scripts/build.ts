// Builds the published JSON Schema, the TypeScript types and the standalone validator from
// the YAML source. Run with `npm run build:schema`; the outputs are committed.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import standaloneModule from 'ajv/dist/standalone/index.js';
import { compile, type JSONSchema } from 'json-schema-to-typescript';
import { format, resolveConfig } from 'prettier';
import { parse } from 'yaml';
import { renderReference } from './reference.ts';

const SPEC_VERSION = '0.6';
const root = join(import.meta.dirname, '..');
const specDir = join(root, 'spec', SPEC_VERSION);
const generatedDir = join(root, 'src', 'generated');
const banner = `// Generated from spec/${SPEC_VERSION}/dataset.schema.yaml by scripts/build.ts. Do not edit.`;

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

const schema = parse(readFileSync(join(specDir, 'dataset.schema.yaml'), 'utf8')) as JSONSchema;
writeFileSync(join(specDir, 'dataset.schema.json'), `${JSON.stringify(schema, null, 2)}\n`);

const forTypes = prepareForTypes(schema) as JSONSchema;
delete forTypes.$id;
delete forTypes.title;
const types = await compile(forTypes, 'Dataset', {
  bannerComment: banner,
  additionalProperties: false,
  unreachableDefinitions: true,
  style: { singleQuote: true, printWidth: 100 },
});
writeFileSync(join(generatedDir, 'dataset.ts'), types);

// The reference page in the documentation, formatted like every other page.
const referencePath = join(root, '..', '..', 'docs', 'dataset-reference.md');
writeFileSync(
  referencePath,
  await format(renderReference(schema as Record<string, unknown>, SPEC_VERSION), {
    ...(await resolveConfig(referencePath)),
    parser: 'markdown',
  }),
);

const ajv = new Ajv2020({
  allErrors: true,
  strict: true,
  discriminator: true,
  inlineRefs: false,
  code: { source: true, esm: true },
});
// The validator embeds the schema it was compiled from. Descriptions and examples do not take
// part in validation, so they stay out of it, which keeps them out of the viewer's first load.
const validate = ajv.compile(withoutAnnotations(schema) as JSONSchema);
// The CommonJS module's default export is the function itself; its typings expose it as .default.
const standaloneCode = standaloneModule.default;
writeFileSync(
  join(generatedDir, 'validate-dataset.js'),
  `${banner}\n${selfContained(standaloneCode(ajv, validate))}\n`,
);
writeFileSync(
  join(generatedDir, 'validate-dataset.d.ts'),
  `${banner}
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
`,
);

// Ajv's ESM output still requires its string-length helper; inline it so the validator has no
// runtime dependencies and works in browsers.
function selfContained(code: string): string {
  const helper = 'require("ajv/dist/runtime/ucs2length").default';
  const inlined = code.replaceAll(helper, 'ucs2length');
  if (inlined.includes('require('))
    throw new Error('Unexpected require() in the generated validator');
  return `${inlined}\n${UCS2LENGTH}`;
}

// Prepares a copy of the schema for type generation: extension patterns are dropped so the
// interfaces stay closed, and keywords next to $ref are dropped so references reuse the named
// type instead of producing numbered duplicates.
function prepareForTypes(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(prepareForTypes);
  if (value === null || typeof value !== 'object') return value;
  if ('$ref' in value) return { $ref: value.$ref };
  return Object.fromEntries(
    Object.entries(value)
      .filter(([name]) => name !== 'patternProperties')
      .map(([name, child]) => [name, prepareForTypes(child)]),
  );
}

// A copy of the schema without the annotations that only readers and editors use.
function withoutAnnotations(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutAnnotations);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([name]) => name !== 'description' && name !== 'examples')
      .map(([name, child]) => [
        name,
        name === 'properties' ? keepNames(child) : withoutAnnotations(child),
      ]),
  );
}

// Property names are kept even when a property is called "description".
function keepNames(properties: unknown): unknown {
  if (properties === null || typeof properties !== 'object') return properties;
  return Object.fromEntries(
    Object.entries(properties).map(([name, child]) => [name, withoutAnnotations(child)]),
  );
}
