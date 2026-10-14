#!/usr/bin/env node
// Serves the evaluation viewers prepared by "npm run eval:prepare" side by side on
// 127.0.0.1, with a launcher page that links to them and suggests, per task, the order in
// which to try them. With --blind, candidates appear as "Graph candidate A" and so on, and
// the mapping is written to eval-results/blind-mapping.json, to be opened after scoring.
// Candidates whose last "npm run eval" failed a hard gate are left out, since failing a
// gate eliminates them; --include-failed serves them anyway.
// Usage: npm run eval:serve [-- --blind] [--include-failed]
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { HOST, startServer } from '../../packages/viewer/serve.ts';
import { latestTasks } from '../../packages/viewer/src/evaluation/tasks.ts';
import { BASELINE_ID, loadConfig, worktreePath, type Area } from './common.ts';
import { rotate, shuffle, todaySeed } from './order.ts';
import type { EvaluationResult } from './result.ts';

const { values } = parseArgs({
  options: {
    blind: { type: 'boolean', default: false },
    'include-failed': { type: 'boolean', default: false },
  },
});
const config = loadConfig();
const results = join(config.repository, 'eval-results');

interface Viewer {
  id: string;
  label: string;
  areas: Area[];
  origin: string;
}

const viewers: Viewer[] = [];
const baseline = join(config.repository, 'packages', 'viewer', 'dist-eval');
if (existsSync(join(baseline, 'index.html'))) {
  await serve(config.baselinePort, baseline);
  viewers.push({
    id: BASELINE_ID,
    label: 'Baseline',
    areas: ['graph', 'contracts', 'flows'],
    origin: `http://${HOST}:${config.baselinePort}`,
  });
}

const counters = new Map<Area, number>();
const candidates = values.blind ? shuffle(config.candidates, todaySeed()) : config.candidates;
for (const candidate of candidates) {
  const build = join(worktreePath(config, candidate), 'packages', 'viewer', 'dist-eval');
  if (!existsSync(join(build, 'index.html'))) continue;
  const failed = failedGates(candidate.id);
  if (failed.length > 0 && !values['include-failed']) {
    console.log(
      `  ${candidate.id} is left out: it failed ${failed.join(', ')} in its last evaluation.`,
    );
    continue;
  }
  await serve(candidate.port, build);
  const index = counters.get(candidate.area) ?? 0;
  counters.set(candidate.area, index + 1);
  const area = { graph: 'Graph', contracts: 'Contract', flows: 'Flow' }[candidate.area];
  viewers.push({
    id: candidate.id,
    label: values.blind ? `${area} candidate ${String.fromCharCode(65 + index)}` : candidate.id,
    areas: [candidate.area],
    origin: `http://${HOST}:${candidate.port}`,
  });
}

if (viewers.length === 0) {
  console.error('There is nothing to serve yet. Run "npm run eval:prepare" first.');
  process.exit(1);
}

mkdirSync(results, { recursive: true });
if (values.blind) {
  const mapping = Object.fromEntries(viewers.map((viewer) => [viewer.label, viewer.id]));
  writeFileSync(join(results, 'blind-mapping.json'), `${JSON.stringify(mapping, null, 2)}\n`);
}

const launcher = join(results, 'launcher');
mkdirSync(launcher, { recursive: true });
copyFileSync(join(import.meta.dirname, 'launcher.css'), join(launcher, 'launcher.css'));
writeFileSync(join(launcher, 'index.html'), page());
await serve(config.launcherPort, launcher);

console.log(`Evaluation launcher: http://${HOST}:${config.launcherPort}/ (press Ctrl+C to stop)`);
for (const viewer of viewers) console.log(`  ${viewer.label}: ${viewer.origin}/`);
process.on('SIGINT', () => process.exit(0));

/** The hard gates a candidate failed in its last evaluation, if it has one. */
function failedGates(id: string): string[] {
  const file = join(results, `${id}.json`);
  if (!existsSync(file)) return [];
  try {
    const result = JSON.parse(readFileSync(file, 'utf8')) as EvaluationResult;
    return Object.entries(result.gates)
      .filter(([, gate]) => !gate.passed)
      .map(([name]) => name);
  } catch {
    return [];
  }
}

async function serve(port: number, root: string) {
  try {
    await startServer({ port, root });
  } catch (error) {
    const reason = (error as NodeJS.ErrnoException).code === 'EADDRINUSE' ? 'is in use' : 'failed';
    console.error(`Port ${port} ${reason}. Is another evaluation server still running?`);
    process.exit(1);
  }
}

function page(): string {
  const folder = join(config.repository, 'docs', 'evaluation');
  const files = Object.fromEntries(
    readdirSync(folder)
      .filter((name) => /^tasks-\d+\.md$/.test(name))
      .map((name) => [name, readFileSync(join(folder, name), 'utf8')]),
  );
  const { iteration, tasks } = latestTasks(files);
  const columns = Math.max(...tasks.map((task) => forArea(task.area).length), 0);
  const positions = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'];
  const perArea = new Map<Area, number>();
  const rows = tasks.map((task) => {
    const index = perArea.get(task.area) ?? 0;
    perArea.set(task.area, index + 1);
    const cells = rotate(forArea(task.area), index).map(
      (viewer) => `<td>${escape(viewer.label)}</td>`,
    );
    return `<tr><th scope="row">${escape(`${task.id}. ${task.title}`)}</th>${cells.join('')}</tr>`;
  });
  const list = viewers
    .map(
      (viewer) =>
        `<li><a href="${escape(`${viewer.origin}/#/?dataset=demo`)}" target="_blank" rel="noopener noreferrer">${escape(viewer.label)}</a> (${viewer.areas.join(', ')})</li>`,
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DomainMap evaluation</title>
<link rel="stylesheet" href="launcher.css">
</head>
<body>
<main>
<h1>DomainMap evaluation, iteration ${iteration}</h1>
<ol>
<li>Open each viewer once; each opens in a new tab, which you keep for the whole session.</li>
<li>Work through the tasks from top to bottom, trying the viewers in the order shown. In each
viewer, open the <strong>Evaluation</strong> panel in the bottom right corner, pick the task
and press <strong>Start task</strong>; the viewer jumps to the starting point of the task.</li>
<li>After the last task in a viewer, answer its questionnaire, export the session and move
the file to <code>eval-results/sessions/</code>. Then run <code>npm run eval:report</code>.</li>
</ol>
<p>The full instructions are in <code>docs/evaluation/tasks-${iteration}.md</code>.</p>
<h2>Viewers</h2>
<ul>${list}</ul>
<h2>Tasks and the order of viewers</h2>
<table>
<thead><tr><th scope="col">Task</th>${positions
    .slice(0, columns)
    .map((position) => `<th scope="col">${position}</th>`)
    .join('')}</tr></thead>
<tbody>${rows.join('\n')}</tbody>
</table>
</main>
</body>
</html>
`;
}

function forArea(area: Area): Viewer[] {
  return viewers.filter((viewer) => viewer.areas.includes(area));
}

function escape(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
