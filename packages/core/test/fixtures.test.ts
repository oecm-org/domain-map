import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import {
  assembleSource,
  checkPart,
  DIAGNOSTIC_SEVERITY,
  isPart,
  parseText,
  validateText,
  type Diagnostic,
  type SourceHost,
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

/** The files of the fixture directory, as the CLI reads them. */
const host: SourceHost = {
  resolve: (from, target) => join(dirname(from), target),
  relative: (from, path) => relative(dirname(from), path).split(sep).join('/'),
  list: (path) => {
    try {
      if (!statSync(path).isDirectory()) return undefined;
    } catch {
      return undefined;
    }
    return readdirSync(path)
      .filter((file) => /\.(ya?ml|json)$/.test(file))
      .sort()
      .map((file) => join(path, file));
  },
  read: (path) => {
    try {
      return readFileSync(path, 'utf8');
    } catch {
      return undefined;
    }
  },
};

/** Runs a fixture the way the CLI would: sources are bundled, parts checked, revisions compared. */
function diagnose(file: string): Diagnostic[] {
  const path = join(fixtureDir, file);
  const text = readFileSync(path, 'utf8');
  if (file.endsWith('.source.yaml')) return assembleSource(path, text, host).diagnostics;
  const parsed = parseText(text);
  if (parsed.ok && isPart(parsed.parsed.value)) return checkPart(path, text, host).diagnostics;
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
