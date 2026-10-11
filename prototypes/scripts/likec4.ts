#!/usr/bin/env node
// Exports the demo dataset as a LikeC4 model and builds LikeC4's own viewer from it as one
// self-contained HTML file, next to the other prototypes in prototypes/dist.
// The LikeC4 CLI needs a newer Node than the project's minimum, so npx brings its own.
// Usage: npm run likec4 --workspace @domain-map/prototypes
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fragment } from './fragment.ts';

const LIKEC4 = 'likec4@1.59.4';
const NODE = 'node@24';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const sources = join(dist, 'likec4-src');
const site = join(dist, 'likec4');

run('node', [join(root, 'components', 'likec4', 'export.ts'), join(sources, 'wallet.c4')]);
const cli = ['-y', '-p', NODE, '-p', LIKEC4, '--', 'likec4'];
run('npx', [...cli, 'validate', sources]);
run('npx', [
  ...cli,
  'build',
  sources,
  '--output-single-file',
  '--use-hash-history',
  '--title',
  'DomainMap LikeC4',
  '-o',
  site,
]);

// Opens on the landscape rather than on the list of views.
const START = `<script>if(!location.hash||location.hash==='#/')history.replaceState(null,'','#/view/index/')</script>`;
// The page's own name, and no icon file: the page is published alone.
const built = readFileSync(join(site, 'index.html'), 'utf8')
  .replace(/<title>[^<]*<\/title>/, '<title>DomainMap LikeC4</title>')
  .replace(/<link rel="icon"[^>]*>/g, '')
  // The bundle has a few literal replacement characters in template strings; some hosts refuse
  // them in a page, and the escape means the same.
  .replace(/�/g, '\\uFFFD');
const first = built.indexOf('<script');
const html = first < 0 ? built : `${built.slice(0, first)}${START}${built.slice(first)}`;
writeFileSync(join(dist, 'likec4.html'), html);
writeFileSync(join(dist, 'fragments', 'likec4.html'), fragment(html));
console.log('Wrote dist/likec4.html');

function run(command: string, args: string[]) {
  // npx is a script on Windows and needs a shell, which splits unquoted arguments at spaces.
  const shell = process.platform === 'win32';
  const quoted = shell ? args.map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg)) : args;
  const result = spawnSync(command, quoted, { cwd: root, stdio: 'inherit', shell });
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed`);
}
