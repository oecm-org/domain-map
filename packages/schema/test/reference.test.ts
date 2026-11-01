import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { format, resolveConfig } from 'prettier';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { renderReference } from '../scripts/reference.ts';

const root = join(import.meta.dirname, '..', '..', '..');
const page = join(root, 'docs', 'dataset-reference.md');

describe('the dataset reference', () => {
  it('is generated from the current schema (npm run build:schema)', async () => {
    const schema = parse(
      readFileSync(join(root, 'packages', 'schema', 'spec', '0.8', 'dataset.schema.yaml'), 'utf8'),
    ) as Record<string, unknown>;
    const expected = await format(renderReference(schema, '0.8'), {
      ...(await resolveConfig(page)),
      parser: 'markdown',
    });
    expect(readFileSync(page, 'utf8')).toBe(expected);
  });

  it('describes every object of the format', () => {
    const text = readFileSync(page, 'utf8');
    for (const heading of ['Component', 'Interaction', 'Flow', 'Data store', 'Coverage', 'Source'])
      expect(text).toContain(`## ${heading}\n`);
  });
});
