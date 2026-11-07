import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const run = join(import.meta.dirname, '..', 'run.ts');
const fake = join(import.meta.dirname, 'fake-agent.mjs');
const failing = join(import.meta.dirname, 'failing-agent.mjs');
const output = mkdtempSync(join(tmpdir(), 'benchmark-run-'));
afterAll(() => rmSync(output, { recursive: true, force: true }));

describe('the benchmark command', () => {
  it('runs a task in both arms and writes the runs, the replies and the report', () => {
    const child = spawnSync(
      process.execPath,
      [
        run,
        '--model',
        'test-model',
        '--task',
        'postings-writers',
        '--repeat',
        '1',
        '--agent',
        fake,
        '--output',
        output,
      ],
      { encoding: 'utf8' },
    );
    expect(child.stderr).toBe('');
    expect(child.stdout).toContain(
      '[1/2] postings-writers · code · run 1 … wrong (success, 9 turns $0.040)',
    );
    expect(child.stdout).toContain(
      '[2/2] postings-writers · dataset · run 1 … correct (success, 3 turns $0.010)',
    );
    const runs = readFileSync(join(output, 'runs.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    expect(runs.map((r) => [r.arm, r.correct, r.answer])).toEqual([
      ['code', false, 'reconciliation-job'],
      ['dataset', true, 'ledger-service'],
    ]);
    expect(
      readFileSync(join(output, 'replies', 'postings-writers.dataset.1.md'), 'utf8'),
    ).toContain('ANSWER:');
    const report = readFileSync(join(output, 'report.md'), 'utf8');
    expect(report).toContain('Claude Code 0.0.0 (fake)');
    expect(report).toContain('Claude Code used its own login.');
    expect(report).toContain('| postings-writers | data | 0/1 · 9 · $0.040 | 1/1 · 3 · $0.010 |');
  });

  it('stops when the runs give no result, such as when Claude Code is not signed in', () => {
    const folder = join(output, 'failing');
    const child = spawnSync(
      process.execPath,
      [
        run,
        '--model',
        'test-model',
        '--task',
        'postings-writers',
        '--task',
        'quote-expired',
        '--repeat',
        '1',
        '--agent',
        failing,
        '--output',
        folder,
      ],
      { encoding: 'utf8' },
    );
    expect(child.status).toBe(1);
    expect(child.stdout).toContain('[3/4]');
    expect(child.stdout).not.toContain('[4/4]');
    expect(child.stderr).toContain(
      'Stopped: 3 runs in a row gave no result. The last error: Not logged in.',
    );
    expect(readFileSync(join(folder, 'report.md'), 'utf8')).toContain('ended with agent-error');
  });

  it('needs the model, so that every report names it', () => {
    const child = spawnSync(process.execPath, [run, '--agent', fake], { encoding: 'utf8' });
    expect(child.status).toBe(2);
    expect(child.stderr).toContain('--model is required');
  });

  it('shows the workspaces and the prompts in a dry run, without running the agent', () => {
    const child = spawnSync(
      process.execPath,
      [run, '--dry-run', '--task', 'quote-expired', '--agent', '/nonexistent'],
      {
        encoding: 'utf8',
      },
    );
    expect(child.status).toBe(0);
    expect(child.stdout).toContain('Dataset in the workspace: no');
    expect(child.stdout).toContain('Dataset in the workspace: yes');
    expect(child.stdout).toContain('QUOTE_EXPIRED');
    expect(child.stdout).toContain('1 task(s) × 2 arm(s) × 3 = 6 runs');
  });
});
