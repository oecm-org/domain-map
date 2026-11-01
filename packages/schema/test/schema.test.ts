import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { SPEC_VERSION, validateStructure } from '../src/index.ts';

const specDir = join(import.meta.dirname, '..', 'spec', SPEC_VERSION);

const minimal = {
  specVersion: '0.8',
  dataset: { id: 'example', name: 'Example' },
  components: [{ id: 'api', name: 'API', kind: 'service' }],
};

describe('dataset schema', () => {
  it('keeps the published JSON in sync with the YAML source', () => {
    const source = parse(readFileSync(join(specDir, 'dataset.schema.yaml'), 'utf8'));
    const published = JSON.parse(readFileSync(join(specDir, 'dataset.schema.json'), 'utf8'));
    expect(published).toEqual(source);
  });

  it('accepts a minimal dataset', () => {
    expect(validateStructure(minimal)).toEqual([]);
  });

  it('accepts extension properties and rejects unknown ones', () => {
    const extended = { ...minimal, 'x-team': 'platform' };
    expect(validateStructure(extended)).toEqual([]);

    const errors = validateStructure({ ...minimal, unknownSection: [] });
    expect(errors).toContainEqual(
      expect.objectContaining({ keyword: 'additionalProperties', instancePath: '' }),
    );
  });

  it('reports errors only for the branch selected by the step type', () => {
    const errors = validateStructure({
      ...minimal,
      flows: [{ id: 'checkout', name: 'Checkout', steps: [{ type: 'action', id: 'pay' }] }],
    });
    expect(errors.map((error) => error.instancePath)).toEqual([
      '/flows/0/steps/0',
      '/flows/0/steps/0',
    ]);
    expect(errors.map((error) => error.params['missingProperty'])).toEqual([
      'componentId',
      'description',
    ]);
  });

  it('rejects identifiers that are not lowercase kebab-case', () => {
    const errors = validateStructure({ ...minimal, dataset: { id: 'Example Set', name: 'X' } });
    expect(errors).toContainEqual(
      expect.objectContaining({ keyword: 'pattern', instancePath: '/dataset/id' }),
    );
  });
});
