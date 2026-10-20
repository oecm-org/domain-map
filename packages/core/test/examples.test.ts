import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { marketplaceText } from '../../generator/src/marketplace.ts';
import { bundleSource, parseText, validateText } from '../src/index.ts';

const examples = join(import.meta.dirname, '..', '..', '..', 'examples');

/** Bundled examples: the committed dataset and the source it is generated from. */
const BUNDLED = [
  {
    dataset: 'feature-tour/feature-tour.dataset.yaml',
    source: 'feature-tour/src/feature-tour.source.yaml',
  },
  { dataset: 'demo/wallet.dataset.yaml', source: 'demo/src/wallet.source.yaml' },
];

describe('examples', () => {
  it.each([
    'minimal/minimal.dataset.yaml',
    'marketplace/marketplace.dataset.yaml',
    ...BUNDLED.map((item) => item.dataset),
  ])('%s is valid and has no warnings', (file) => {
    const result = validateText(readFileSync(join(examples, file), 'utf8'));
    expect(result.diagnostics.filter((item) => item.severity !== 'info')).toEqual([]);
  });

  it.each(BUNDLED)('keeps $dataset in sync with its source', ({ dataset, source }) => {
    const sourcePath = join(examples, source);
    const parsed = parseText(readFileSync(sourcePath, 'utf8'));
    if (!parsed.ok) throw new Error(`${source} does not parse`);
    const bundled = bundleSource(parsed.parsed.value, {
      readFile: (path) => readFileSync(join(sourcePath, '..', path), 'utf8'),
    });
    expect(bundled.diagnostics).toEqual([]);
    expect(parse(readFileSync(join(examples, dataset), 'utf8'))).toEqual(bundled.value);
  });

  it('keeps the marketplace demo as its generator writes it', () => {
    expect(readFileSync(join(examples, 'marketplace', 'marketplace.dataset.yaml'), 'utf8')).toBe(
      marketplaceText(),
    );
  });

  it('keeps every ledger example of the demo balanced per currency', () => {
    const dataset = parse(readFileSync(join(examples, 'demo', 'wallet.dataset.yaml'), 'utf8'));
    const document = dataset.documents.find(
      (item: { id: string }) => item.id === 'ledger-postings-asyncapi',
    );
    const asyncapi = parse(document.content);
    const entries = asyncapi.components.messages.postingRequested.examples;
    expect(entries.length).toBeGreaterThanOrEqual(3);
    for (const entry of entries) {
      const balance = new Map<string, number>();
      for (const posting of entry.payload.postings) {
        const [whole = '0', fraction = ''] = String(posting.amount).split('.');
        const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2));
        const signed = posting.side === 'debit' ? cents : -cents;
        balance.set(posting.currency, (balance.get(posting.currency) ?? 0) + signed);
      }
      expect(Object.fromEntries(balance), entry.name).toEqual(
        Object.fromEntries([...balance.keys()].map((currency) => [currency, 0])),
      );
    }
  });
});
