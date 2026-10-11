#!/usr/bin/env node
// Builds the gallery pages that link the prototypes of each iteration. Thumbnails come from
// dist/screens/thumb-<name>.jpg (take them with the tour script) and the links from
// dist/links.json, which stays out of the repository: it holds private addresses.
// Usage: npm run gallery --workspace @domain-map/prototypes [-- --only <gallery name>]
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

// One round's gallery alone needs only that round's thumbnails.
const { values } = parseArgs({ options: { only: { type: 'string' } } });

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const linksFile = join(dist, 'links.json');
const links: Record<string, string> = existsSync(linksFile)
  ? (JSON.parse(readFileSync(linksFile, 'utf8')) as Record<string, string>)
  : {};

// One gallery per round: every template in gallery/ becomes gallery-<template name>, so a new
// round only adds its own template.
const templates = readdirSync(join(root, 'gallery')).filter((file) => file.endsWith('.html'));
for (const template of templates) {
  const name = `gallery-${template.slice(0, -'.html'.length)}`;
  if (!values.only || values.only === name) build(template, name);
}

function build(template: string, name: string) {
  const style = readFileSync(join(root, 'gallery', 'gallery.css'), 'utf8');
  const page = readFileSync(join(root, 'gallery', template), 'utf8')
    .replace('{{style}}', style)
    .replace(/\{\{thumb:([\w-]+)\}\}/g, (_, name: string) => {
      const file = join(dist, 'screens', `thumb-${name}.jpg`);
      if (!existsSync(file)) throw new Error(`Take the thumbnail first: ${file}`);
      return `data:image/jpeg;base64,${readFileSync(file).toString('base64')}`;
    })
    // Without a link yet, the button stays visibly unavailable.
    .replace(/href="\{\{url:([\w-]+)\}\}"/g, (_, name: string) =>
      links[name] ? `href="${links[name]}"` : 'href="#" aria-disabled="true"',
    );

  writeFileSync(join(dist, 'fragments', `${name}.html`), page);
  writeFileSync(
    join(dist, `${name}.html`),
    `<!doctype html>\n<html lang="en">\n<meta charset="utf-8" />\n<meta name="viewport" content="width=device-width, initial-scale=1" />\n${page}</html>\n`,
  );
  console.log(
    `Wrote dist/${name}.html with ${Object.keys(links).length} link(s) and its fragment for publishing.`,
  );
}
