import { describe, expect, it } from 'vitest';
import type { EvaluationSession } from '../../../packages/viewer/src/evaluation/session.ts';
import { thirdPartyNotices } from '../../../packages/viewer/notices.ts';
import { judgeLicense, missingNotices, parseLicenseList } from '../licenses.ts';
import { rotate, shuffle, todaySeed } from '../order.ts';
import { summarizeSessions, viewerOf } from '../sessions.ts';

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

describe('viewer order', () => {
  it('rotates so that each viewer comes first in turn', () => {
    expect(rotate(['a', 'b', 'c'], 0)).toEqual(['a', 'b', 'c']);
    expect(rotate(['a', 'b', 'c'], 1)).toEqual(['b', 'c', 'a']);
    expect(rotate(['a', 'b', 'c'], 4)).toEqual(['b', 'c', 'a']);
    expect(rotate([], 2)).toEqual([]);
  });

  it('shuffles the same way for the same seed', () => {
    const items = ['a', 'b', 'c', 'd', 'e'];
    const seed = todaySeed(new Date('2026-10-11T12:00:00Z'));
    expect(seed).toBe(20261011);
    expect(shuffle(items, seed)).toEqual(shuffle(items, seed));
    expect([...shuffle(items, seed)].sort()).toEqual(items);
  });
});

describe('session summaries', () => {
  const config = {
    baselinePort: 4109,
    candidates: [
      { id: 'graph-one', branch: 'candidate/graph-one', area: 'graph' as const, port: 4101 },
    ],
  };
  const session = (port: number, results: EvaluationSession['results'], answers?: number[]) => ({
    sessionVersion: 1 as const,
    viewer: {
      origin: `http://127.0.0.1:${port}`,
      graphRenderer: 'list',
      contractRenderer: 'raw',
      userAgent: 'test',
    },
    startedAt: '2026-10-11T10:00:00.000Z',
    results,
    ...(answers ? { questionnaire: { answers, answeredAt: '2026-10-11T11:00:00.000Z' } } : {}),
  });
  const result = (
    taskId: string,
    seconds: number,
    outcome: 'done' | 'gave-up',
    rating?: number,
  ) => ({
    taskId,
    startedAt: '2026-10-11T10:00:00.000Z',
    durationMs: seconds * 1000,
    outcome,
    ...(rating === undefined ? {} : { rating }),
    addresses: ['#/?dataset=demo', '#/component/ledger-service?dataset=demo'],
    backNavigations: 1,
    clicks: 3,
    keyPresses: 0,
  });

  it('finds the viewer of a session by its port', () => {
    expect(viewerOf(session(4109, []), config)).toBe('baseline');
    expect(viewerOf(session(4101, []), config)).toBe('graph-one');
    expect(viewerOf(session(4999, []), config)).toBeUndefined();
  });

  it('counts the first attempt per task and averages the questionnaire', () => {
    const sessions = [
      session(
        4101,
        [result('T1', 60, 'done', 4), result('T1', 10, 'done', 5)],
        [4, 2, 4, 2, 4, 2, 4, 2, 4, 2],
      ),
      session(4101, [result('T1', 120, 'gave-up', 2)], [3, 3, 3, 3, 3, 3, 3, 3, 3, 3]),
    ];
    const summary = summarizeSessions(sessions, (item) => viewerOf(item, config)).get('graph-one');
    expect(summary?.sessions).toBe(2);
    expect(summary?.sus).toBe(62.5);
    expect(summary?.tasks.get('T1')).toEqual({
      attempts: 2,
      done: 1,
      medianSeconds: 90,
      averageRating: 3,
      averageBackNavigations: 1,
      averageAddresses: 1,
      comments: [],
    });
  });
});
