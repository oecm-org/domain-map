import { describe, expect, it } from 'vitest';
import { parseText, validateText } from '../src/index.ts';

const codes = (text: string) => {
  const result = parseText(text);
  return result.ok ? [] : result.diagnostics.map((item) => [item.code, item.line]);
};

describe('parseText', () => {
  it('reads JSON and YAML with positions', () => {
    const json = parseText('{\n  "oecm": "1.0",\n  "domains": { "a": {} }\n}');
    if (!json.ok) throw new Error('JSON should parse');
    expect(json.parsed.locate('/domains/a')).toEqual({ line: 3, column: 16 });

    const yaml = parseText("oecm: '1.0'\ndomains:\n  a: {}\n");
    if (!yaml.ok) throw new Error('YAML should parse');
    expect(yaml.parsed.locate('/domains/a')).toEqual({ line: 3, column: 3 });
    expect(yaml.parsed.locate('/domains/missing')).toEqual({ line: 2, column: 1 });
  });

  it('reports duplicate keys in YAML and JSON', () => {
    expect(codes('a: 1\na: 2\n')).toEqual([['duplicate-key', 2]]);
    expect(codes('{"a": 1, "a": 2}')).toEqual([['duplicate-key', 1]]);
  });

  it('rejects tags that could create custom objects', () => {
    expect(codes('value: !!js/function "function () {}"\n')).toEqual([['parse-error', 1]]);
    expect(codes('value: !custom thing\n')).toEqual([['parse-error', 1]]);
  });

  it('stops alias expansion attacks', () => {
    let text = 'a: &a [x, x, x, x, x, x, x, x, x, x]\n';
    let previous = 'a';
    for (const name of ['b', 'c', 'd', 'e', 'f', 'g']) {
      text += `${name}: &${name} [${Array(10).fill(`*${previous}`).join(', ')}]\n`;
      previous = name;
    }
    expect(codes(text).map(([code]) => code)).toEqual(['parse-error']);
  });

  it('treats __proto__ as an unknown property without touching prototypes', () => {
    const text = '{"oecm": "1.0", "name": "D", "__proto__": {"polluted": true}}';
    const result = validateText(text);
    expect(result.diagnostics.map((item) => [item.code, item.path])).toEqual([
      ['schema-violation', '/__proto__'],
    ]);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });
});
