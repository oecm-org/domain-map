import { describe, expect, it } from 'vitest';
import { bundleSource } from '../src/index.ts';

const files: Record<string, string> = { 'contracts/api.yaml': 'openapi: 3.1.0\n' };
const readFile = (path: string) => files[path];

const source = (document: Record<string, unknown>) => ({
  specVersion: '0.7',
  dataset: { id: 'bundle', name: 'Bundle' },
  documents: [{ id: 'api', name: 'API', format: 'openapi', ...document }],
});

describe('bundleSource', () => {
  it('replaces contentFile with the file content, keeping the property order', () => {
    const result = bundleSource(source({ contentFile: 'contracts/api.yaml', sourceId: 's' }), {
      readFile,
    });
    expect(result.diagnostics).toEqual([]);
    const [bundled] = (result.value as { documents: Record<string, unknown>[] }).documents;
    expect(Object.keys(bundled ?? {})).toEqual(['id', 'name', 'format', 'content', 'sourceId']);
    expect(bundled?.['content']).toBe('openapi: 3.1.0\n');
  });

  it.each([
    '/etc/hosts',
    '\\\\server\\share\\api.yaml',
    'C:/contracts/api.yaml',
    'https://example.com/api.yaml',
    '../contracts/api.yaml',
    'contracts/../../api.yaml',
    '',
  ])('rejects the unsafe path %j', (path) => {
    const result = bundleSource(source({ contentFile: path }), { readFile });
    expect(result.diagnostics.map((item) => item.code)).toEqual(['invalid-content-file']);
  });

  it('rejects documents that have both content and contentFile, or a missing file', () => {
    const both = bundleSource(source({ content: 'x', contentFile: 'contracts/api.yaml' }), {
      readFile,
    });
    const missing = bundleSource(source({ contentFile: 'contracts/other.yaml' }), { readFile });
    expect(both.diagnostics.map((item) => item.message)).toEqual([
      'use either content or contentFile, not both',
    ]);
    expect(missing.diagnostics.map((item) => item.message)).toEqual([
      "cannot read 'contracts/other.yaml'",
    ]);
  });

  it('leaves datasets without contentFile unchanged', () => {
    const value = source({ content: 'openapi: 3.1.0\n' });
    expect(bundleSource(value, { readFile })).toEqual({ value: { ...value }, diagnostics: [] });
  });
});
