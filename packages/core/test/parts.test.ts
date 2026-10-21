import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { describe, expect, test } from 'vitest';
import { stringify } from 'yaml';
import { assembleSource, checkPart, validateText, type SourceHost } from '../src/index.ts';
import { COLLECTIONS } from '../src/registry.ts';

/** A file system in memory, with forward slashes. */
function host(files: Record<string, string>): SourceHost {
  return {
    resolve: (from, target) => posix.join(posix.dirname(from), target),
    relative: (from, path) => posix.relative(posix.dirname(from), path),
    list: (path) => {
      const inside = Object.keys(files)
        .filter(
          (file) =>
            posix.dirname(file) === path.replace(/\/+$/, '') && /\.(ya?ml|json)$/.test(file),
        )
        .sort();
      return inside.length > 0 ? inside : undefined;
    },
    read: (path) => files[path],
  };
}

const yaml = (value: unknown) => stringify(value, { lineWidth: 0 });

const demoText = readFileSync(
  join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.dataset.yaml'),
  'utf8',
);
const demo = validateText(demoText).dataset as unknown as Record<string, unknown>;

describe('a dataset in parts', () => {
  test('assembles into the same dataset as one file', () => {
    // Every collection split into three runs, in order: the main source, then two parts.
    const main: Record<string, unknown> = {
      specVersion: demo['specVersion'],
      dataset: demo['dataset'],
      parts: ['parts/'],
    };
    const first: Record<string, unknown> = { specVersion: '0.4', part: { name: 'First' } };
    const second: Record<string, unknown> = {
      specVersion: '0.4',
      part: { name: 'Second', revision: 'abc123' },
    };
    for (const key of Object.keys(COLLECTIONS)) {
      const items = demo[key];
      if (!Array.isArray(items)) continue;
      const third = Math.ceil(items.length / 3);
      main[key] = items.slice(0, third);
      first[key] = items.slice(third, 2 * third);
      second[key] = items.slice(2 * third);
    }
    const result = assembleSource(
      'wallet.source.yaml',
      yaml(main),
      host({ 'parts/a.yaml': yaml(first), 'parts/b.yaml': yaml(second) }),
    );
    expect(result.diagnostics.filter((item) => item.severity === 'error')).toEqual([]);
    const { dataset: header, ...rest } = result.value as Record<string, unknown>;
    const { dataset: expectedHeader, ...expectedRest } = demo;
    expect(rest).toEqual(expectedRest);
    expect(header).toEqual({
      ...(expectedHeader as object),
      'x-parts': [
        { path: 'parts/a.yaml', name: 'First' },
        { path: 'parts/b.yaml', name: 'Second', revision: 'abc123' },
      ],
    });
  });

  const files = {
    'main.yaml': yaml({
      specVersion: '0.4',
      dataset: { id: 'shop', name: 'Shop' },
      domains: [{ id: 'sales', name: 'Sales' }],
      parts: ['../orders/domainmap.yaml', '../stock/domainmap.yaml'],
    }),
    '../orders/domainmap.yaml': yaml({
      specVersion: '0.4',
      part: { name: 'Orders' },
      components: [{ id: 'orders-api', name: 'Orders API', kind: 'service', domainId: 'sales' }],
      documents: [
        {
          id: 'orders-openapi',
          name: 'Orders API',
          format: 'openapi',
          contentFile: 'openapi.yaml',
        },
      ],
      interactions: [
        {
          id: 'orders-reserve-stock',
          sourceId: 'orders-api',
          targetId: 'stock-api',
          protocol: 'http',
          pattern: 'request-response',
        },
      ],
    }),
    '../orders/openapi.yaml':
      'openapi: 3.1.0\ninfo: { title: Orders, version: 1.0.0 }\npaths: {}\n',
    '../stock/domainmap.yaml': yaml({
      specVersion: '0.4',
      part: { name: 'Stock' },
      components: [{ id: 'stock-api', name: 'Stock API', kind: 'service', domainId: 'sales' }],
    }),
  };

  test('reads parts from other directories and their content files from beside them', () => {
    const result = assembleSource('main.yaml', files['main.yaml'], host(files));
    expect(result.diagnostics).toEqual([]);
    expect(result.dataset?.components?.map((item) => item.id)).toEqual(['orders-api', 'stock-api']);
    expect(result.dataset?.documents?.[0]?.content).toContain('openapi: 3.1.0');
    expect(result.parts.map((part) => part.path)).toEqual([
      '../orders/domainmap.yaml',
      '../stock/domainmap.yaml',
    ]);
  });

  test('points diagnostics at the part and line they come from', () => {
    const broken = {
      ...files,
      '../stock/domainmap.yaml': [
        "specVersion: '0.4'",
        'part: { name: Stock }',
        'components:',
        '  - { id: stock-api, name: Stock API, kind: service, domainId: sales }',
        '  - { id: orders-api, name: Copy, kind: service, domainId: nowhere }',
        '',
      ].join('\n'),
    };
    const result = assembleSource('main.yaml', broken['main.yaml'], host(broken));
    const summary = result.diagnostics.map(({ code, file, line, path, related }) => ({
      code,
      file,
      line,
      path,
      related: related && { file: related.file, line: related.line },
    }));
    expect(summary).toEqual([
      {
        code: 'duplicate-id',
        file: '../stock/domainmap.yaml',
        line: 5,
        path: '/components/1/id',
        related: { file: '../orders/domainmap.yaml', line: expect.any(Number) },
      },
      {
        code: 'unknown-reference',
        file: '../stock/domainmap.yaml',
        line: 5,
        path: '/components/1/domainId',
        related: undefined,
      },
    ]);
  });

  test('reports parts it cannot use', () => {
    const main = yaml({
      specVersion: '0.4',
      dataset: { id: 'shop', name: 'Shop' },
      parts: [
        'missing.yaml',
        '/abs/part.yaml',
        'https://example.com/part.yaml',
        'bad.yaml',
        'bad.yaml',
      ],
    });
    const result = assembleSource(
      'main.yaml',
      main,
      host({
        'bad.yaml': yaml({
          specVersion: '0.1',
          dataset: { id: 'x', name: 'X' },
          components: { id: 'not-a-list' },
        }),
      }),
    );
    expect(result.value).toBeUndefined();
    expect(result.diagnostics.map(({ code, file, path }) => `${code} ${file} ${path}`)).toEqual([
      'invalid-part main.yaml /parts/0',
      'invalid-part main.yaml /parts/1',
      'invalid-part main.yaml /parts/2',
      'invalid-part main.yaml /parts/4',
      'invalid-part bad.yaml ',
      'invalid-part bad.yaml /specVersion',
      'invalid-part bad.yaml /dataset',
      'invalid-part bad.yaml /components',
    ]);
  });

  test('checks one part on its own, with references elsewhere as warnings', () => {
    const result = checkPart(
      '../orders/domainmap.yaml',
      files['../orders/domainmap.yaml'],
      host(files),
    );
    expect(
      result.diagnostics.map(({ code, severity, path }) => `${code} ${severity} ${path}`),
    ).toEqual([
      'reference-in-other-part warning /components/0/domainId',
      'reference-in-other-part warning /interactions/0/targetId',
    ]);
  });

  test('keeps content files inside the directory of their part', () => {
    const outside = {
      ...files,
      '../stock/domainmap.yaml': yaml({
        specVersion: '0.4',
        part: { name: 'Stock' },
        documents: [
          {
            id: 'stock-api',
            name: 'Stock',
            format: 'openapi',
            contentFile: '../orders/openapi.yaml',
          },
        ],
      }),
    };
    const result = assembleSource('main.yaml', outside['main.yaml'], host(outside));
    expect(result.diagnostics.map(({ code, file }) => `${code} ${file}`)).toEqual([
      'invalid-content-file ../stock/domainmap.yaml',
    ]);
  });
});
