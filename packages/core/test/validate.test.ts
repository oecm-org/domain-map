import { describe, expect, it } from 'vitest';
import { extensionsOf, validateDataset, validateText, type Dataset } from '../src/index.ts';

const base: Dataset = {
  specVersion: '0.2',
  dataset: { id: 'test', name: 'Test' },
  components: [
    { id: 'web', name: 'Web', kind: 'web-client' },
    { id: 'api', name: 'API', kind: 'service' },
  ],
};

describe('validateDataset', () => {
  it('explains an unquoted YAML version number', () => {
    const result = validateText('specVersion: 0.2\ndataset: { id: a, name: A }\n');
    expect(result.diagnostics.map((item) => item.message)).toEqual([
      "specVersion must be a string; write specVersion: '0.2'",
    ]);
  });

  it('runs semantic rules only on structurally valid data', () => {
    const invalid = {
      ...base,
      components: [...(base.components ?? []), { id: 'api', name: '' }],
    };
    expect(validateDataset(invalid).diagnostics.map((item) => item.code)).toEqual([
      'schema-violation',
      'schema-violation',
    ]);
  });

  it('returns the dataset when only semantic errors are found', () => {
    const result = validateDataset({
      ...base,
      interactions: [
        { id: 'call', sourceId: 'web', targetId: 'nowhere', protocol: 'http', pattern: 'unknown' },
      ],
    });
    expect(result.summary).toEqual({ errors: 1, warnings: 0, infos: 0 });
    expect(result.dataset?.dataset.id).toBe('test');
  });

  it('accepts renamed IDs from the previous revision', () => {
    const previous: Dataset = {
      ...base,
      components: [{ id: 'old-api', name: 'API', kind: 'service' }],
    };
    const current: Dataset = {
      ...base,
      components: [{ id: 'api', name: 'API', kind: 'service', formerIds: ['old-api'] }],
    };
    expect(validateDataset(current, { previous }).diagnostics).toEqual([]);
  });

  it('allows any kind of object where references are untyped', () => {
    const result = validateDataset({
      ...base,
      relationships: [{ id: 'link', kind: 'related-to', sourceId: 'api', targetId: 'test-term' }],
      glossary: [{ id: 'test-term', term: 'Term', definition: 'A term.', relatedIds: ['link'] }],
    });
    expect(result.diagnostics).toEqual([]);
  });

  it('reads extension properties', () => {
    expect(extensionsOf({ id: 'a', 'x-team': 'core', 'x-tier': 1 })).toEqual({
      'x-team': 'core',
      'x-tier': 1,
    });
  });
});
