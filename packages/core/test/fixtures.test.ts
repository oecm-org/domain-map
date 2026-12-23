import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { DIAGNOSTIC_SEVERITY, parseText, validateText, type Diagnostic } from '../src/index.ts';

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

/** Runs a fixture the way the CLI would, with the previous revision when there is one. */
function diagnose(file: string): Diagnostic[] {
  const text = readFileSync(join(fixtureDir, file), 'utf8');
  const previousFile = join(fixtureDir, file.replace(/\.yaml$/, '.previous.yaml'));
  const previous = existsSync(previousFile)
    ? parseText(readFileSync(previousFile, 'utf8'))
    : undefined;
  return validateText(text, previous?.ok ? { previous: previous.parsed.value } : {}).diagnostics;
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
