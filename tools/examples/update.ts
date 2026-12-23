#!/usr/bin/env node
// Copies the demos from their own repository (ADR 0024), at its latest commit or a given one:
//   npm run examples:update [-- <commit>]
// examples/upstream.json records the commit and what the files must be; a test checks the copies.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const examples = join(import.meta.dirname, '..', '..', 'examples');
const record = join(examples, 'upstream.json');

interface Upstream {
  repository: string;
  revision: string;
  /** Each copy under examples/, with the file it comes from. */
  files: Record<string, { from: string; sha256: string }>;
}

const upstream = JSON.parse(readFileSync(record, 'utf8')) as Upstream;
const name = new URL(upstream.repository).pathname.slice(1);

const get = async (url: string, accept = '*/*'): Promise<string> => {
  const response = await fetch(url, { headers: { accept } });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.text();
};

const commit = process.argv[2] ?? 'main';
const revision = await get(
  `https://api.github.com/repos/${name}/commits/${encodeURIComponent(commit)}`,
  'application/vnd.github.sha',
);
if (!/^[0-9a-f]{40}$/.test(revision)) throw new Error(`"${commit}" names no commit of ${name}`);

// All of them first, so that a failed download changes nothing.
const copies = await Promise.all(
  Object.entries(upstream.files).map(async ([file, { from }]) => ({
    file,
    from,
    text: await get(`https://raw.githubusercontent.com/${name}/${revision}/${from}`),
  })),
);
for (const { file, text } of copies) writeFileSync(join(examples, file), text);
const updated: Upstream = {
  ...upstream,
  revision,
  files: Object.fromEntries(
    copies.map(({ file, from, text }) => [
      file,
      { from, sha256: createHash('sha256').update(text).digest('hex') },
    ]),
  ),
};
writeFileSync(record, `${JSON.stringify(updated, undefined, 2)}\n`);
console.log(`Copied ${copies.length} demos of ${name} at ${revision.slice(0, 7)}`);
