import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { marketplaceText } from '../../generator/src/marketplace.ts';
import { validateText } from '../src/index.ts';

const examples = join(import.meta.dirname, '..', '..', '..', 'examples');

describe('examples', () => {
  it.each([
    'minimal/minimal.oecm.yaml',
    'library/library.oecm.yaml',
    'grocery/grocery.oecm.yaml',
    'feature-tour/feature-tour.oecm.yaml',
    'demo/wallet.oecm.yaml',
    'marketplace/marketplace.oecm.yaml',
  ])('%s is valid and has no warnings', (file) => {
    const result = validateText(readFileSync(join(examples, file), 'utf8'));
    expect(result.diagnostics.filter((item) => item.severity !== 'info')).toEqual([]);
  });

  it('keeps the marketplace demo as its generator writes it', () => {
    expect(readFileSync(join(examples, 'marketplace', 'marketplace.oecm.yaml'), 'utf8')).toBe(
      marketplaceText(),
    );
  });

  it('keeps every ledger example of the demo balanced per currency', () => {
    const model = parse(readFileSync(join(examples, 'demo', 'wallet.oecm.yaml'), 'utf8'));
    const document = model.documents['ledger-postings-asyncapi'];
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
