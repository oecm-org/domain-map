#!/usr/bin/env node
// Builds the gallery page that links the prototypes of an iteration. Thumbnails come from
// dist/screens/thumb-<name>.jpg (take them with the tour script) and the links from
// dist/links.json, which stays out of the repository: it holds private addresses.
// Usage: npm run gallery --workspace @domain-map/prototypes
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const linksFile = join(dist, 'links.json');
const links: Record<string, string> = existsSync(linksFile)
  ? (JSON.parse(readFileSync(linksFile, 'utf8')) as Record<string, string>)
  : {};

const page = readFileSync(join(root, 'gallery', 'template.html'), 'utf8')
  .replace(/\{\{thumb:([\w-]+)\}\}/g, (_, name: string) => {
    const file = join(dist, 'screens', `thumb-${name}.jpg`);
    if (!existsSync(file)) throw new Error(`Take the thumbnail first: ${file}`);
    return `data:image/jpeg;base64,${readFileSync(file).toString('base64')}`;
  })
  // Without a link yet, the button stays visibly unavailable.
  .replace(/href="\{\{url:([\w-]+)\}\}"/g, (_, name: string) =>
    links[name] ? `href="${links[name]}"` : 'href="#" aria-disabled="true"',
  );

writeFileSync(join(dist, 'fragments', 'gallery.html'), page);
writeFileSync(
  join(dist, 'gallery.html'),
  `<!doctype html>\n<html lang="en">\n<meta charset="utf-8" />\n<meta name="viewport" content="width=device-width, initial-scale=1" />\n${page}</html>\n`,
);
console.log(
  `Wrote dist/gallery.html with ${Object.keys(links).length} link(s) and its fragment for publishing.`,
);
