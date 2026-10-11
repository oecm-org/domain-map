import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildModel, validateText } from '@domain-map/core';
import { describe, expect, it } from 'vitest';
import { mergeOverlays, missingReferences, parseOverlay } from '../src/saved/overlay.ts';

const demoPath = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'examples',
  'demo',
  'wallet.dataset.yaml',
);
const dataset = validateText(readFileSync(demoPath, 'utf8')).dataset;
if (!dataset) throw new Error('the demo dataset must be valid');
const model = buildModel(dataset);

const view = (id: string, hash: string) => ({
  id,
  name: id,
  hash,
  createdAt: '2026-10-11T10:00:00Z',
});

describe('saved views overlay', () => {
  it('accepts well-formed files and skips entries with addresses outside the viewer', () => {
    const text = JSON.stringify({
      overlayVersion: 1,
      datasetId: 'wallet-demo',
      views: [view('a', '#/component/ledger-service'), view('b', 'https://example.invalid/')],
    });
    const parsed = parseOverlay(text, 'wallet-demo');
    expect(parsed.overlay?.views.map((item) => item.id)).toEqual(['a']);
    expect(parsed.warning).toContain('skipped');
  });

  it('rejects other files and warns about another dataset', () => {
    expect(parseOverlay('not json', 'x').error).toBeDefined();
    expect(parseOverlay('{"views": []}', 'x').error).toBeDefined();
    const other = parseOverlay(
      JSON.stringify({ overlayVersion: 1, datasetId: 'other', views: [] }),
      'x',
    );
    expect(other.warning).toContain("'other'");
  });

  it('merges by ID', () => {
    const current = {
      overlayVersion: 1 as const,
      datasetId: 'x',
      views: [view('a', '#/'), view('b', '#/flows')],
    };
    const imported = {
      overlayVersion: 1 as const,
      datasetId: 'x',
      views: [view('b', '#/glossary'), view('c', '#/data')],
    };
    expect(mergeOverlays(current, imported).views.map((item) => `${item.id}:${item.hash}`)).toEqual(
      ['a:#/', 'b:#/glossary', 'c:#/data'],
    );
  });

  it('reports references the dataset no longer contains', () => {
    expect(missingReferences(view('a', '#/component/ledger-service'), model)).toEqual([]);
    expect(missingReferences(view('b', '#/pair/ledger-service/old-ledger'), model)).toEqual([
      'old-ledger',
    ]);
    expect(missingReferences(view('c', '#/data/wallet-store/gone-table'), model)).toEqual([
      'gone-table',
    ]);
  });
});
