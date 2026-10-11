#!/usr/bin/env node
// Prepares the viewers for a usability session: an evaluation build of this checkout (the
// baseline) and, for every candidate branch that exists, a worktree with its own
// dependencies and evaluation build.
// Usage: npm run eval:prepare [-- --only <candidate id>] [--skip-install]
import { existsSync, mkdirSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { branchExists, loadConfig, npm, run, worktreePath } from './common.ts';

const { values } = parseArgs({
  options: {
    only: { type: 'string' },
    'skip-install': { type: 'boolean', default: false },
  },
});
const config = loadConfig();
let failures = 0;

if (!values.only) {
  console.log('- baseline: building the evaluation viewer');
  if (npm(['run', 'eval:build'], config.repository) !== 0) failures++;
}

for (const candidate of config.candidates) {
  if (values.only && values.only !== candidate.id) continue;
  if (!branchExists(config.repository, candidate.branch)) {
    console.log(`- ${candidate.id}: there is no branch ${candidate.branch} yet`);
    continue;
  }
  const path = worktreePath(config, candidate);
  if (!existsSync(path)) {
    mkdirSync(config.worktreeRoot, { recursive: true });
    // Paths below node_modules can get long on Windows.
    const status = run(
      'git',
      ['-c', 'core.longpaths=true', 'worktree', 'add', path, candidate.branch],
      {
        cwd: config.repository,
      },
    );
    if (status !== 0) {
      failures++;
      continue;
    }
  }
  console.log(`- ${candidate.id}: installing and building in ${path}`);
  if (!values['skip-install'] && npm(['install', '--no-audit', '--no-fund'], path) !== 0) {
    failures++;
    continue;
  }
  if (npm(['run', 'eval:build'], path) !== 0) failures++;
}

process.exitCode = failures > 0 ? 1 : 0;
