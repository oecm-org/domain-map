import { describe, expect, it } from 'vitest';
import { median, summarize, type RunRecord } from '../report.ts';

const run = (
  arm: string,
  task: string,
  correct: boolean,
  turns: number,
  cost: number,
): RunRecord => ({
  system: 'wallet',
  task,
  kind: 'data',
  arm,
  repeat: 1,
  model: 'test-model',
  startedAt: '2026-11-07T10:00:00Z',
  status: 'success',
  turns,
  durationMs: turns * 1000,
  costUsd: cost,
  inputTokens: 10,
  cacheCreationTokens: 100,
  cacheReadTokens: 1000,
  outputTokens: 50,
  servedModels: ['served-test-model'],
  correct,
  answer: correct ? 'ledger-service' : 'reconciliation-job',
  missing: correct ? [] : [['ledger service']],
  forbidden: correct ? [] : ['reconciliation'],
});

describe('the report', () => {
  it('takes medians of the known values', () => {
    expect(median([3, null, 1, 2])).toBe(2);
    expect(median([4, 1])).toBe(2.5);
    expect(median([null])).toBeNull();
  });

  it('compares the arms, per task too, and lists the wrong answers', () => {
    const report = summarize(
      [
        run('code', 'a', false, 9, 0.04),
        run('dataset', 'a', true, 3, 0.01),
        run('code', 'b', true, 7, 0.03),
      ],
      {
        systemName: 'Wallet',
        model: 'test-model',
        repeat: 1,
        agentVersion: '0.0.0',
        startedAt: '2026-11-07',
      },
    );
    expect(report).toContain('3 runs in all, estimated at $0.080');
    expect(report).toContain('Claude Code used its own login.');
    expect(report).toContain('| code | 1/2 | 8 | 8 s | $0.035 | 1,110 | 50 |');
    expect(report).toContain('| dataset | 1/1 | 3 | 3 s | $0.010 | 1,110 | 50 |');
    expect(report).toContain('| a | data | 0/1 · 9 · $0.040 | 1/1 · 3 · $0.010 |');
    expect(report).toContain('| b | data | 1/1 · 7 · $0.030 | – |');
    expect(report).toContain(
      '- a, code, run 1: answered "reconciliation-job"; missing ledger service; should not name reconciliation.',
    );
  });
});
