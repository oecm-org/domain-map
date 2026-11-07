import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { loadSystem } from '../system.ts';
import { ARMS, armById, prepareWorkspace, promptFor, removeWorkspace } from '../workspace.ts';

const system = loadSystem('wallet');
const parent = mkdtempSync(join(tmpdir(), 'benchmark-test-'));
afterAll(() => rmSync(parent, { recursive: true, force: true }));

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)],
  );

describe('a workspace', () => {
  it('holds the repositories with their contracts, and no dataset without the dataset arm', () => {
    const workspace = prepareWorkspace(system, armById('code'), parent);
    const all = files(workspace).map((file) => relative(workspace, file));
    expect(all).toContain('repos/wallet-platform/api/public-api.openapi.yaml');
    expect(all).toContain('repos/ledger/docs/provider/settlement-file.md');
    expect(all.filter((file) => !file.startsWith('repos/'))).toEqual([]);
    expect(all.some((file) => /dataset|domain-map/i.test(file))).toBe(false);
    expect(
      all.some((file) => readFileSync(join(workspace, file), 'utf8').includes('specVersion')),
    ).toBe(false);
    removeWorkspace(workspace);
    expect(existsSync(workspace)).toBe(false);
  });

  it('adds the dataset beside the repositories in the dataset arm', () => {
    const workspace = prepareWorkspace(system, armById('dataset'), parent);
    expect(readFileSync(join(workspace, 'domain-map', 'wallet.dataset.yaml'), 'utf8')).toBe(
      readFileSync(system.dataset, 'utf8'),
    );
    removeWorkspace(workspace);
  });

  it('asks every arm the same question, and only the dataset arm mentions the dataset', () => {
    const task = system.tasks[0]!;
    const [code, dataset] = ARMS.map((arm) => promptFor(system, task, arm));
    expect(code).toContain(task.question.trim());
    expect(code).toContain('repositories of a fictional multi-currency wallet and payments system');
    expect(code).not.toContain('domain-map/');
    expect(dataset).toContain('domain-map/wallet.dataset.yaml');
    expect(dataset!.replace(/ The file domain-map\/.*?connected by IDs\./, '')).toBe(code);
  });

  it('refuses an unknown arm', () => {
    expect(() => armById('digest')).toThrow('unknown arm digest; known: code, dataset');
  });
});
