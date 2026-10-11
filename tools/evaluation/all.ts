#!/usr/bin/env node
// Runs "npm run eval" in this checkout and in every prepared candidate worktree, and
// collects the results in this checkout's eval-results folder.
// Usage: npm run eval:all [-- --skip-scale] [--offline]
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { BASELINE_ID, loadConfig, npm, worktreePath } from './common.ts';

const config = loadConfig();
const options = process.argv.slice(2);
const checkouts = [
  { id: BASELINE_ID, path: config.repository },
  ...config.candidates
    .map((candidate) => ({ id: candidate.id, path: worktreePath(config, candidate) }))
    .filter((checkout) => existsSync(join(checkout.path, 'node_modules'))),
];

const failed: string[] = [];
for (const checkout of checkouts) {
  const output = join(config.repository, 'eval-results', `${checkout.id}.json`);
  if (npm(['run', 'eval', '--', '--output', output, ...options], checkout.path) !== 0) {
    failed.push(checkout.id);
  }
}
console.log(
  failed.length === 0
    ? `\nAll ${checkouts.length} checkouts passed the hard gates.`
    : `\nFailed a hard gate: ${failed.join(', ')}. See eval-results/<id>.json.`,
);
