import { describe, expect, it } from 'vitest';
import { thirdPartyNotices } from '../../../packages/viewer/notices.ts';
import { judgeLicense, missingNotices, parseLicenseList } from '../licenses.ts';

describe('license allowlist', () => {
  it('accepts permissive licenses and flags weak copyleft', () => {
    expect(judgeLicense('MIT')).toBe('permissive');
    expect(judgeLicense('Apache-2.0 WITH LLVM-exception')).toBe('permissive');
    expect(judgeLicense('EPL-2.0')).toBe('weak-copyleft');
    expect(judgeLicense('GPL-3.0-only')).toBe('not-allowed');
    expect(judgeLicense('SEE LICENSE IN LICENSE.md')).toBe('not-allowed');
    expect(judgeLicense('')).toBe('not-allowed');
  });

  it('takes the best choice of OR and the worst part of AND', () => {
    expect(judgeLicense('(MIT OR GPL-3.0-only)')).toBe('permissive');
    expect(judgeLicense('MIT AND EPL-2.0')).toBe('weak-copyleft');
    expect(judgeLicense('MIT AND (GPL-2.0-only OR MPL-2.0)')).toBe('weak-copyleft');
    expect(judgeLicense('MIT AND GPL-2.0-only')).toBe('not-allowed');
  });

  it('reads the dependency list of a build', () => {
    const list = [
      '# Licenses',
      '',
      '## react - 19.3.0 (MIT)',
      '',
      'MIT License',
      '',
      '## elkjs - 0.11.0 (EPL-2.0)',
      '',
      '## @scope/name - 1.0.0-beta.1 (MIT OR Apache-2.0)',
    ].join('\n');
    expect(parseLicenseList(list)).toEqual([
      { name: 'react', version: '19.3.0', license: 'MIT' },
      { name: 'elkjs', version: '0.11.0', license: 'EPL-2.0' },
      { name: '@scope/name', version: '1.0.0-beta.1', license: 'MIT OR Apache-2.0' },
    ]);
  });
});

describe('third-party notices', () => {
  const list = [
    '# Licenses',
    '',
    '## react - 19.3.0 (MIT)',
    '',
    'MIT License',
    '',
    '## elkjs - 0.12.0 (EPL-2.0 OR GPL-3.0-or-later)',
    '',
    '# Eclipse Public License - v 2.0',
  ].join('\n');
  const judged = parseLicenseList(list).map((item) => ({
    ...item,
    verdict: judgeLicense(item.license),
  }));

  it('requires shipped notices for weak copyleft licenses', () => {
    expect(missingNotices(judged, '')).toEqual(['elkjs@0.12.0']);
    expect(missingNotices(judged, list)).toEqual(['elkjs@0.12.0']);
  });

  it('accepts notices with the license, the source and the license text', () => {
    const notices = thirdPartyNotices(list);
    expect(notices).toContain('License: EPL-2.0 (chosen from "EPL-2.0 OR GPL-3.0-or-later")');
    expect(notices).toContain('Source: https://github.com/kieler/elkjs (version 0.12.0)');
    expect(missingNotices(judged, notices)).toEqual([]);
  });

  it('ignores permissive packages', () => {
    expect(missingNotices(judged.slice(0, 1), '')).toEqual([]);
  });

  it('refuses a weak copyleft dependency without a known source', () => {
    expect(() => thirdPartyNotices('## other - 1.0.0 (MPL-2.0)\n')).toThrow(/No source location/);
  });
});
