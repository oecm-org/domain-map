#!/usr/bin/env node
// Builds every prototype as one self-contained HTML file in prototypes/dist, and the same
// page as a fragment in prototypes/dist/fragments for publishing on a host that adds the
// document skeleton itself.
// Usage: npm run proto:build [-- --only <name>]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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

/** Folders that never hold a prototype page. */
const SKIP = new Set(['dist', 'node_modules', 'shared', 'scripts', 'test', 'gallery']);

/**
 * Every folder with an index.html is a prototype, named after its folder, so a new round
 * only adds folders and parallel rounds don't edit a shared list.
 */
function discover(dir: string, found: { name: string; dir: string }[] = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || SKIP.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (existsSync(join(path, 'index.html'))) {
      const clash = found.find((page) => page.name === entry.name);
      if (clash) throw new Error(`Two prototypes are named "${entry.name}"; rename one folder.`);
      found.push({ name: entry.name, dir: path });
    } else {
      discover(path, found);
    }
  }
  return found;
}

for (const page of discover(root)) {
  if (values.only && values.only !== page.name) continue;
  const dir = page.dir;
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
