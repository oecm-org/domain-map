import { describe, expect, it } from 'vitest';
import { findTraces, readme } from '../site.ts';

describe('the public site check', () => {
  it('finds traces of a private machine or secret', () => {
    const text = [
      'const ok = "nothing to see";',
      'at C:\\Users\\someone\\project\\file.ts',
      'from /home/someone/project/file.ts',
      'from /Users/someone/project/file.ts',
      '-----BEGIN OPENSSH PRIVATE KEY-----',
      '//registry.example.com/:_authToken=abc',
      'AKIAABCDEFGHIJKLMNOP',
      '//# sourceMappingURL=index.js.map',
    ].join('\n');
    expect(findTraces(text).map((finding) => finding.line)).toEqual([2, 3, 4, 5, 6, 7, 8]);
  });

  it('finds the terms of a private denylist, whatever their case', () => {
    expect(findTraces('Built for Example Corp', ['example corp'])).toEqual([
      { what: 'a term of the denylist', line: 1 },
    ]);
  });

  it('passes the README it writes', () => {
    expect(findTraces(readme('1.2.3'))).toEqual([]);
    expect(readme('1.2.3')).toContain('version 1.2.3');
  });
});
