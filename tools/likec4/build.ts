#!/usr/bin/env node
// Builds an offline LikeC4 page from a dataset (ADR 0005): exports the dataset as a LikeC4 model,
// builds LikeC4's own single-file site from it, and pins the page's scripts in its own policy.
// Usage: node tools/likec4/build.ts [<dataset>] [--output generated/likec4] [--viewer-url <url>]
// The default dataset is the demo, linked to the viewer at ../#/?dataset=demo. Run
// "npm run likec4:install" once first; only that step needs the network.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { run as cli } from '../../packages/cli/src/cli.ts';
import { validateText } from '../../packages/core/src/index.ts';
import { hardenPage, machinePaths, withModelFolder } from './page.ts';

const root = resolve(import.meta.dirname, '..', '..');
/** What the page names the folder of the model, instead of the build's temporary folder. */
const MODEL_FOLDER = 'file:///likec4';
/** The Node.js that runs LikeC4 when this one is older than LikeC4 needs (22.22.3). */
const NODE_FOR_LIKEC4 = 'node@24.21.0';
const demo = join(root, 'examples', 'demo', 'wallet.oecm.yaml');
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { output: { type: 'string' }, 'viewer-url': { type: 'string' } },
});
const dataset = resolve(positionals[0] ?? demo);
const output = resolve(values.output ?? join(root, 'generated', 'likec4'));
const viewerUrl = values['viewer-url'] ?? (dataset === demo ? '../#/?dataset=demo' : '../');

const bin = join(import.meta.dirname, 'node_modules', 'likec4', 'bin', 'likec4.mjs');
if (!existsSync(bin)) {
  process.stderr.write('LikeC4 is not installed. Run "npm run likec4:install" first.\n');
  process.exit(2);
}

const work = mkdtempSync(join(tmpdir(), 'domain-map-likec4-'));
try {
  const source = join(work, 'source');
  const code = cli(['export', 'likec4', dataset, '--output', source, '--viewer-url', viewerUrl], {
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
  });
  if (code !== 0) process.exit(code);
  const views = JSON.parse(readFileSync(join(source, 'views.json'), 'utf8')) as {
    datasetId: string;
  };

  const site = join(work, 'site');
  likec4(['validate', source]);
  likec4([
    'build',
    source,
    '--output-single-file',
    '--use-hash-history',
    '--build-webcomponent',
    'false',
    // In a container LikeC4 would look for an installed Graphviz instead of using its own.
    '--no-use-dot',
    '--title',
    'DomainMap',
    '-o',
    site,
  ]);

  mkdirSync(join(output, 'source'), { recursive: true });
  const name = validateText(readFileSync(dataset, 'utf8')).dataset?.dataset.name ?? 'Dataset';
  const title = `${name} in LikeC4`;
  // LikeC4 records where each relative link points from the model's folder, which is a random
  // temporary one; a fixed name keeps that path out of the page and the page the same per build.
  const built = withModelFolder(readFileSync(join(site, 'index.html'), 'utf8'), MODEL_FOLDER);
  const leaks = machinePaths(built, MODEL_FOLDER);
  if (built.includes(work) || leaks.length > 0)
    throw new Error(`The LikeC4 page still names a folder of this machine: ${leaks[0] ?? work}`);
  writeFileSync(join(output, 'index.html'), hardenPage(built, { title }));
  writeFileSync(join(output, 'views.json'), readFileSync(join(source, 'views.json')));
  writeFileSync(
    join(output, 'source', `${views.datasetId}.c4`),
    readFileSync(join(source, `${views.datasetId}.c4`)),
  );
  // The page is LikeC4's own site, which is MIT-licensed; its license travels with the page.
  writeFileSync(
    join(output, 'LICENSE.txt'),
    readFileSync(join(import.meta.dirname, 'node_modules', 'likec4', 'LICENSE')),
  );
  process.stdout.write(`Wrote the LikeC4 page to ${output}\n`);
} finally {
  rmSync(work, { recursive: true, force: true });
}

/**
 * Runs the LikeC4 command line. It needs Node.js 22.22.3 or newer; with an older Node.js it runs
 * on Node.js 24 fetched by npx.
 */
function likec4(args: string[]): void {
  const [major = 0, minor = 0, patch = 0] = process.versions.node.split('.').map(Number);
  const recent = major > 22 || (major === 22 && (minor > 22 || (minor === 22 && patch >= 3)));
  const result = recent
    ? spawnSync(process.execPath, [bin, ...args], { stdio: 'inherit' })
    : spawnSync('npx', ['-y', '-p', NODE_FOR_LIKEC4, '--', 'node', bin, ...args], {
        stdio: 'inherit',
        // npx is a script on Windows; the arguments contain no spaces that a shell would split.
        shell: process.platform === 'win32',
      });
  if (result.status !== 0) throw new Error(`likec4 ${args[0]} failed`);
}
