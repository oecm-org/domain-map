import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

/** Returns the paths given on the command line, or all tracked files when none are given. */
export function resolveTargets(args) {
  if (args.length > 0) return args;
  const output = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' });
  return output.split('\0').filter(Boolean);
}

/** Reads a file as UTF-8 text; returns null for missing, non-regular or binary files. */
export function readText(path) {
  let stats;
  try {
    stats = statSync(path);
  } catch {
    return null;
  }
  if (!stats.isFile()) return null;
  const buffer = readFileSync(path);
  if (buffer.includes(0)) return null;
  return buffer.toString('utf8');
}
