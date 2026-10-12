#!/usr/bin/env node
// Exports the demo dataset as a LikeC4 model and builds LikeC4's own viewer from it as one
// self-contained HTML file, next to the other prototypes in prototypes/dist. The same build
// is written twice: one page opens on the landscape, the other on the first flow.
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
const model = join(sources, 'wallet.c4');
const site = join(dist, 'likec4');

run('node', [join(root, 'components', 'likec4', 'export.ts'), model]);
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

// The bundle has a few literal replacement characters (U+FFFD) in template strings; some
// hosts refuse them in a page, and the escape sequence means the same in JavaScript.
const REPLACEMENT = String.fromCharCode(0xfffd);
const ESCAPED = `${String.fromCharCode(92)}uFFFD`;
// No icon file: each page is published alone.
const built = readFileSync(join(site, 'index.html'), 'utf8')
  .replace(/<link rel="icon"[^>]*>/g, '')
  .split(REPLACEMENT)
  .join(ESCAPED);
const firstFlow = /dynamic view (\w+)/.exec(readFileSync(model, 'utf8'))?.[1] ?? 'index';

for (const page of [
  { name: 'likec4', title: 'DomainMap LikeC4', view: 'index' },
  { name: 'likec4-flows', title: 'DomainMap LikeC4 Flows', view: firstFlow },
]) {
  // Opens on its own view rather than on the list of views.
  const start = `<script>if(!location.hash||location.hash==='#/')history.replaceState(null,'','#/view/${page.view}/')</script>`;
  const titled = built.replace(/<title>[^<]*<[/]title>/, `<title>${page.title}</title>`);
  const first = titled.indexOf('<script');
  const html = first < 0 ? titled : `${titled.slice(0, first)}${start}${titled.slice(first)}`;
  writeFileSync(join(dist, `${page.name}.html`), html);
  writeFileSync(join(dist, 'fragments', `${page.name}.html`), fragment(html));
  console.log(`Wrote dist/${page.name}.html`);
}

function run(command: string, args: string[]) {
  // npx is a script on Windows and needs a shell, which splits unquoted arguments at spaces.
  const shell = process.platform === 'win32';
  const quoted = shell ? args.map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg)) : args;
  const result = spawnSync(command, quoted, { cwd: root, stdio: 'inherit', shell });
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed`);
}
