#!/usr/bin/env node
// Checks a viewer build for what the tests do not see: what loads before the first view stays
// within its budget, the page allows no code from strings, every bundled package has an allowed
// license with its notices shipped, and React is bundled once. Run after "npm run viewer:build".
// Usage: node tools/bundle/check.ts
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { judgeLicense, missingNotices, parseLicenseList } from './licenses.ts';

/**
 * What loads before the first view, gzip-compressed: the baseline of iteration 1, 142.3 kB, with
 * 5 kB more at first and, since 0.14.0, 17.7 kB more, as the map pages took the first 5 kB.
 */
export const FIRST_LOAD_BUDGET_KB = 160;

const root = join(import.meta.dirname, '..', '..');
const dist = join(root, 'packages', 'viewer', 'dist');
if (!existsSync(join(dist, 'index.html'))) {
  process.stderr.write('No viewer build. Run "npm run viewer:build" first.\n');
  process.exit(2);
}

const problems: string[] = [];
const report = (line: string) => process.stdout.write(`${line}\n`);
const html = readFileSync(join(dist, 'index.html'), 'utf8');

// The page's policy: no code from strings.
const policy = (/http-equiv="Content-Security-Policy"\s+content="([^"]*)"/.exec(html)?.[1] ?? '')
  .replaceAll('&#39;', "'")
  .replaceAll('&quot;', '"');
if (!policy) problems.push('index.html has no Content Security Policy');
else if (/'(wasm-)?unsafe-eval'/.test(policy)) problems.push('the policy allows unsafe-eval');
else report('policy: no code from strings');

// The first load: the scripts and style sheets that index.html names.
const initial = [...html.matchAll(/(?:src|href)="\.\/([^"]+\.(?:m?js|css))"/g)].map(
  (match) => match[1] ?? '',
);
const bytes = initial.reduce(
  (sum, file) => sum + gzipSync(readFileSync(join(dist, file)), { level: 9 }).length,
  0,
);
const firstLoad = Math.round(bytes / 102.4) / 10;
if (firstLoad > FIRST_LOAD_BUDGET_KB)
  problems.push(`the first load is ${firstLoad} kB, over the budget of ${FIRST_LOAD_BUDGET_KB} kB`);
else report(`first load: ${firstLoad} kB of ${FIRST_LOAD_BUDGET_KB} kB`);

// Licenses, from the dependency list that Vite writes with build.license.
const list = join(dist, '.vite', 'license.md');
if (!existsSync(list)) problems.push('no .vite/license.md; keep build.license enabled');
else {
  const packages = parseLicenseList(readFileSync(list, 'utf8')).map((item) => ({
    ...item,
    verdict: judgeLicense(item.license),
  }));
  const label = (item: (typeof packages)[number]) =>
    `${item.name}@${item.version} (${item.license})`;
  const blocked = packages.filter((item) => item.verdict === 'not-allowed');
  const copyleft = packages.filter((item) => item.verdict === 'weak-copyleft');
  const noticesFile = join(dist, 'THIRD-PARTY-NOTICES.txt');
  const unnoticed = missingNotices(
    packages,
    existsSync(noticesFile) ? readFileSync(noticesFile, 'utf8') : '',
  );
  // File-level copyleft is acceptable only unmodified, with its notices shipped.
  const patched = copyleft.filter((item) => isModified(item.name));
  if (blocked.length > 0)
    problems.push(`licenses not on the allowlist: ${blocked.map(label).join(', ')}`);
  if (unnoticed.length > 0)
    problems.push(`weak copyleft without shipped notices: ${unnoticed.join(', ')}`);
  if (patched.length > 0)
    problems.push(`weak copyleft must stay unmodified: ${patched.map(label).join(', ')}`);
  if (blocked.length + unnoticed.length + patched.length === 0)
    report(
      `licenses: ${packages.length} bundled packages allowed` +
        (copyleft.length > 0 ? `; with notices: ${copyleft.map(label).join(', ')}` : ''),
    );

  // One React: one version of react and of react-dom in the bundle. The lockfile test checks
  // that each is installed once.
  for (const name of ['react', 'react-dom']) {
    const versions = packages.filter((item) => item.name === name).map((item) => item.version);
    if (versions.length !== 1)
      problems.push(`${name} is bundled ${versions.length} times: ${versions.join(', ')}`);
    else report(`${name}: ${versions[0]}, bundled once`);
  }
}

/** Whether a dependency is changed by an override or a patch in this checkout. */
function isModified(name: string): boolean {
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    overrides?: Record<string, unknown>;
  };
  const patches = join(root, 'patches');
  return (
    Object.keys(manifest.overrides ?? {}).some(
      (key) => key === name || key.startsWith(`${name}@`),
    ) ||
    (existsSync(patches) && readdirSync(patches).some((file) => file.startsWith(`${name}+`)))
  );
}

if (problems.length > 0) {
  for (const problem of problems) process.stderr.write(`bundle check: ${problem}\n`);
  process.exit(1);
}
