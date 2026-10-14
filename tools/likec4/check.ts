#!/usr/bin/env node
// Builds the viewer and the demo's LikeC4 page, then runs the LikeC4 journeys behind the same guard
// as every journey (ADR 0005): no outside request, no policy violation but LikeC4's eval probe, and
// links in both directions. Usage: node tools/likec4/check.ts
// Run "npm run likec4:install" once first.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { likec4Name } from '../../packages/core/src/index.ts';
import { installedKeywords, unescapedKeywords } from './keywords.ts';

const root = resolve(import.meta.dirname, '..', '..');

function step(command: string, args: string[], env: NodeJS.ProcessEnv = process.env): void {
  const result = spawnSync(command, args, {
    cwd: root,
    env,
    stdio: 'inherit',
    // npm and npx are scripts on Windows; the arguments contain no spaces that a shell would split.
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const dist = join(import.meta.dirname, 'node_modules', 'likec4', 'dist');
if (!existsSync(dist)) {
  process.stderr.write('LikeC4 is not installed. Run "npm run likec4:install" first.\n');
  process.exit(2);
}
// The export escapes the keywords of the LikeC4 it was written for; a newer LikeC4 may add some.
const keywords = installedKeywords(dist);
const unescaped = unescapedKeywords(keywords, likec4Name);
if (keywords.length === 0 || unescaped.length > 0) {
  process.stderr.write(
    keywords.length === 0
      ? 'Found no keywords in the installed LikeC4 grammar.\n'
      : `The export would keep these LikeC4 keywords as names: ${unescaped.join(', ')}. ` +
          'Add them to KEYWORDS in packages/core/src/export/likec4.ts.\n',
  );
  process.exit(1);
}

step('npm', ['run', 'viewer:build']);
step(process.execPath, [resolve(import.meta.dirname, 'build.ts')]);
step('npx', ['playwright', 'test', 'e2e/likec4.spec.ts'], {
  ...process.env,
  DOMAINMAP_LIKEC4: '1',
});
