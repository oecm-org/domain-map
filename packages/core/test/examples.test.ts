import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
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
  it.each(['minimal/minimal.dataset.yaml', ...BUNDLED.map((item) => item.dataset)])(
    '%s is valid and has no warnings',
    (file) => {
      const result = validateText(readFileSync(join(examples, file), 'utf8'));
      expect(result.diagnostics.filter((item) => item.severity !== 'info')).toEqual([]);
    },
  );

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
});
