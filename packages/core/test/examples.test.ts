import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { bundleSource, parseText, validateText } from '../src/index.ts';

const examples = join(import.meta.dirname, '..', '..', '..', 'examples');

describe('examples', () => {
  it.each(['minimal/minimal.dataset.yaml', 'feature-tour/feature-tour.dataset.yaml'])(
    '%s is valid and has no warnings',
    (file) => {
      const result = validateText(readFileSync(join(examples, file), 'utf8'));
      expect(result.diagnostics.filter((item) => item.severity !== 'info')).toEqual([]);
    },
  );

  it('keeps the bundled feature tour in sync with its source', () => {
    const sourceDir = join(examples, 'feature-tour', 'src');
    const parsed = parseText(readFileSync(join(sourceDir, 'feature-tour.source.yaml'), 'utf8'));
    if (!parsed.ok) throw new Error('the feature tour source does not parse');
    const bundled = bundleSource(parsed.parsed.value, {
      readFile: (path) => readFileSync(join(sourceDir, path), 'utf8'),
    });
    const committed = readFileSync(
      join(examples, 'feature-tour', 'feature-tour.dataset.yaml'),
      'utf8',
    );
    expect(bundled.diagnostics).toEqual([]);
    expect(parse(committed)).toEqual(bundled.value);
  });
});
