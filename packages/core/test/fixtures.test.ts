import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  bundleSource,
  DIAGNOSTIC_SEVERITY,
  locateDiagnostics,
  parseText,
  validateDataset,
  validateText,
  type Diagnostic,
} from '../src/index.ts';

interface Expectation {
  code: string;
  line: number;
  path: string;
}

const examples = join(import.meta.dirname, '..', '..', '..', 'examples');
const fixtureDir = join(examples, 'diagnostics');
const expected = parse(readFileSync(join(fixtureDir, 'expected.yaml'), 'utf8')) as Record<
  string,
  Expectation[]
>;
const fixtures = readdirSync(fixtureDir)
  .filter((file) => file.endsWith('.yaml') && file !== 'expected.yaml')
  .filter((file) => !file.endsWith('.previous.yaml'))
  .sort();

/** Runs a fixture the way the CLI would: sources are bundled, revisions compared. */
function diagnose(file: string): Diagnostic[] {
  const text = readFileSync(join(fixtureDir, file), 'utf8');
  if (file.endsWith('.source.yaml')) {
    const parsed = parseText(text);
    if (!parsed.ok) return parsed.diagnostics;
    const bundled = bundleSource(parsed.parsed.value, { readFile: () => undefined });
    const diagnostics = bundled.diagnostics.length
      ? bundled.diagnostics
      : validateDataset(bundled.value).diagnostics;
    return locateDiagnostics(diagnostics, parsed.parsed);
  }
  const previousFile = join(fixtureDir, file.replace(/\.yaml$/, '.previous.yaml'));
  const previous = existsSync(previousFile)
    ? validateText(readFileSync(previousFile, 'utf8')).dataset
    : undefined;
  return validateText(text, previous ? { previous } : {}).diagnostics;
}

describe('diagnostic fixtures', () => {
  it('lists an expectation for every fixture', () => {
    expect(Object.keys(expected).sort()).toEqual(fixtures);
  });

  it.each(fixtures)('%s produces exactly the expected diagnostics', (file) => {
    const actual = diagnose(file).map(({ code, line, path }) => ({ code, line, path }));
    expect(actual).toEqual(expected[file]);
  });

  it('covers every diagnostic code', () => {
    const covered = new Set(
      Object.values(expected).flatMap((list) => list.map((item) => item.code)),
    );
    expect([...covered].sort()).toEqual(Object.keys(DIAGNOSTIC_SEVERITY).sort());
  });

  it('names each fixture after the code it demonstrates', () => {
    for (const file of fixtures)
      expect(file.startsWith(expected[file]?.[0]?.code ?? '?')).toBe(true);
  });
});
