import { spawnSync, type SpawnSyncOptions } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';

export type Area = 'graph' | 'contracts' | 'flows';

export interface Candidate {
  id: string;
  branch: string;
  area: Area;
  port: number;
}

export interface EvaluationConfig {
  /** The checkout this script runs in: main or a candidate worktree. */
  repository: string;
  worktreeRoot: string;
  launcherPort: number;
  baselinePort: number;
  candidates: Candidate[];
}

export const BASELINE_ID = 'baseline';

export function loadConfig(): EvaluationConfig {
  const repository = resolve(import.meta.dirname, '..', '..');
  const raw = JSON.parse(
    readFileSync(join(import.meta.dirname, 'candidates.json'), 'utf8'),
  ) as Omit<EvaluationConfig, 'repository'>;
  return { ...raw, repository, worktreeRoot: resolve(repository, raw.worktreeRoot) };
}

export function worktreePath(config: EvaluationConfig, candidate: Candidate): string {
  return join(config.worktreeRoot, candidate.id);
}

/** Runs a command without a shell and returns its exit status; output goes to the console. */
export function run(command: string, args: string[], options: SpawnSyncOptions = {}): number {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

/** Runs a command and returns its standard output, or undefined when it fails. */
export function output(command: string, args: string[], cwd: string): string | undefined {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return result.status === 0 ? result.stdout : undefined;
}

/**
 * Runs npm. Under "npm run", npm_execpath points to npm's own script, which avoids the shell
 * that Windows needs for npm.cmd.
 */
export function npm(args: string[], cwd: string, options: SpawnSyncOptions = {}): number {
  const cli = process.env['npm_execpath'];
  if (cli?.endsWith('.js')) return run(process.execPath, [cli, ...args], { cwd, ...options });
  const windows = process.platform === 'win32';
  return run(windows ? 'npm.cmd' : 'npm', args, { cwd, shell: windows, ...options });
}

export function npmOutput(args: string[], cwd: string): string | undefined {
  const cli = process.env['npm_execpath'];
  if (cli?.endsWith('.js')) return output(process.execPath, [cli, ...args], cwd);
  return output(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, cwd);
}

export function branchExists(repository: string, branch: string): boolean {
  return (
    output('git', ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], repository) !==
    undefined
  );
}

export function currentBranch(repository: string): string {
  return output('git', ['rev-parse', '--abbrev-ref', 'HEAD'], repository)?.trim() ?? 'unknown';
}

/** The candidate a checkout belongs to, by its branch; main and anything else is the baseline. */
export function identify(config: EvaluationConfig): { id: string; area?: Area; branch: string } {
  const branch = currentBranch(config.repository);
  const candidate = config.candidates.find((item) => item.branch === branch);
  return candidate
    ? { id: candidate.id, area: candidate.area, branch }
    : { id: branch === 'main' ? BASELINE_ID : branch.replaceAll('/', '-'), branch };
}

/** Asks the operating system for a free loopback port. */
export function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolvePort(port));
    });
  });
}
