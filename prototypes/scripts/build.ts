#!/usr/bin/env node
// Builds every prototype as one self-contained HTML file in prototypes/dist, and the same
// page as a fragment in prototypes/dist/fragments for publishing on a host that adds the
// document skeleton itself.
// Usage: npm run proto:build [-- --only <name>]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import react from '@vitejs/plugin-react';
import { build } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fragment } from './fragment.ts';

const { values } = parseArgs({ options: { only: { type: 'string' } } });
const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
mkdirSync(join(dist, 'fragments'), { recursive: true });

const PAGES = [
  { name: 'c4', dir: 'components/c4' },
  { name: 'map', dir: 'components/map' },
  { name: 'radial', dir: 'components/radial' },
  { name: 'sequence', dir: 'flows/sequence' },
  { name: 'swimlane', dir: 'flows/swimlane' },
  { name: 'route', dir: 'flows/route' },
];

for (const page of PAGES) {
  if (values.only && values.only !== page.name) continue;
  const dir = join(root, page.dir);
  if (!existsSync(join(dir, 'index.html'))) continue;
  console.log(`- ${page.name}`);
  await build({
    configFile: false,
    root: dir,
    base: './',
    logLevel: 'warn',
    plugins: [react(), viteSingleFile()],
    build: { outDir: join(dist, page.name), emptyOutDir: true, target: 'es2022' },
  });
  const html = readFileSync(join(dist, page.name, 'index.html'), 'utf8');
  writeFileSync(join(dist, `${page.name}.html`), html);
  writeFileSync(join(dist, 'fragments', `${page.name}.html`), fragment(html));
}
