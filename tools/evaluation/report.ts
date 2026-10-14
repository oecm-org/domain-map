#!/usr/bin/env node
// Drafts the iteration report from eval-results: the measurements written by "npm run eval"
// and the sessions exported from the evaluation panel (in eval-results/sessions). The draft
// goes to docs/evaluation/iteration-<n>.md, or to eval-results when that file exists and
// --force is not given. Scores and the decision are filled in by hand.
// Usage: npm run eval:report [-- --iteration <n>] [--force]
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { GRAPH_RENDERERS_UNDER_TEST } from '../../e2e/renderers.ts';
import { latestTasks, type EvaluationTask } from '../../packages/viewer/src/evaluation/tasks.ts';
import { BASELINE_ID, loadConfig } from './common.ts';
import { RESULT_VERSION, type EvaluationResult } from './result.ts';
import { readSessions, summarizeSessions, viewerOf, type ViewerSummary } from './sessions.ts';

const { values } = parseArgs({
  options: { iteration: { type: 'string' }, force: { type: 'boolean', default: false } },
});
const config = loadConfig();
const folder = join(config.repository, 'eval-results');
const docs = join(config.repository, 'docs', 'evaluation');

const taskFiles = Object.fromEntries(
  readdirSync(docs)
    .filter((name) => /^tasks-\d+\.md$/.test(name))
    .map((name) => [name, readFileSync(join(docs, name), 'utf8')]),
);
const latest = latestTasks(taskFiles);
const iteration = Number(values.iteration ?? latest.iteration);
const tasks =
  values.iteration === undefined
    ? latest.tasks
    : latestTasks(
        Object.fromEntries(
          Object.entries(taskFiles).filter(([name]) => name === `tasks-${iteration}.md`),
        ),
      ).tasks;

const order = [BASELINE_ID, ...config.candidates.map((candidate) => candidate.id)];
const results = readResults().sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
const candidates = results.filter((result) => result.id !== BASELINE_ID);
const baseline = results.find((result) => result.id === BASELINE_ID);
const sessions = summarizeSessions(readSessions(join(folder, 'sessions')), (session) =>
  viewerOf(session, config),
);

const report = [
  `# Iteration ${iteration} report`,
  '',
  `Draft generated on ${new Date().toISOString().slice(0, 10)} by \`npm run eval:report\`. The ` +
    'scores and the decision are filled in by hand; see the [evaluation process](README.md).',
  '',
  ...setup(),
  ...gates(),
  ...measurements(),
  ...usability(),
  ...scores(),
  '## Decision',
  '',
  'To be completed by the maintainer: which candidates continue, which are eliminated, and why.',
  '',
].join('\n');

const draft = join(docs, `iteration-${iteration}.md`);
const target =
  existsSync(draft) && !values.force ? join(folder, `iteration-${iteration}.md`) : draft;
writeFileSync(target, report);
console.log(`Wrote ${relative(process.cwd(), target)}`);
if (target !== draft)
  console.log(`(${relative(process.cwd(), draft)} exists; use --force to replace it)`);

function readResults(): EvaluationResult[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) => {
      try {
        const value = JSON.parse(readFileSync(join(folder, name), 'utf8')) as EvaluationResult;
        return value.resultVersion === RESULT_VERSION ? [value] : [];
      } catch {
        return [];
      }
    });
}

function setup(): string[] {
  const environment = (baseline ?? results[0])?.environment;
  if (!environment) return ['## Setup', '', 'No measurements yet: run `npm run eval:all`.', ''];
  return [
    '## Setup',
    '',
    table(
      ['', ''],
      [
        ['Machine', `${environment.os}; ${environment.cpu}; ${environment.memoryGb} GB`],
        ['Node.js', environment.node],
        ['Browser', `${environment.browser} (Playwright ${environment.playwright})`],
        ['Commits', results.map((result) => `${result.id} ${result.commit}`).join(', ')],
      ],
    ),
    '',
  ];
}

function gates(): string[] {
  if (results.length === 0) return [];
  const names = ['offline', 'noUnsafeEval', 'licenses', 'singleReact', 'journeys'] as const;
  const failures = results.flatMap((result) =>
    names
      .filter((name) => !result.gates[name].passed)
      .map((name) => `- ${result.id}, ${name}: ${result.gates[name].detail}`),
  );
  // A policy that differs from the baseline's needs a decision even when no gate fails.
  const policies = results
    .filter(
      (result) =>
        baseline?.contentSecurityPolicy !== undefined &&
        result.contentSecurityPolicy !== undefined &&
        result.contentSecurityPolicy !== baseline.contentSecurityPolicy,
    )
    .map((result) => {
      const own = new Set(baseline?.contentSecurityPolicy?.split('; ') ?? []);
      const changed = (result.contentSecurityPolicy ?? '')
        .split('; ')
        .filter((directive) => !own.has(directive));
      return `- ${result.id} changes the Content Security Policy: ${changed.join('; ')}`;
    });
  return [
    '## Hard gates',
    '',
    table(
      ['Viewer', 'No outside requests', 'No unsafe-eval', 'Licenses', 'One React', 'Journeys'],
      results.map((result) => [
        result.id,
        ...names.map((name) => (result.gates[name].passed ? 'pass' : 'fail')),
      ]),
    ),
    '',
    ...(failures.length > 0 ? [...failures, ''] : []),
    ...(policies.length > 0 ? [...policies, ''] : []),
  ];
}

/** The scale figures of every view that a result measured on its own. */
function views(): string[] {
  const rows: string[][] = [];
  for (const result of results) {
    const byView = new Map<string, Record<string, string>>();
    for (const [key, measurement] of Object.entries(result.scale?.measurements ?? {})) {
      const [view, name] = key.includes(' ') ? key.split(' ', 2) : [undefined, key];
      if (view === undefined || name === undefined) continue;
      const figures = byView.get(view) ?? {};
      figures[name] = `${measurement.value} ${measurement.unit}`;
      byView.set(view, figures);
    }
    for (const [view, figures] of byView)
      rows.push([
        result.id,
        view,
        figures['overview-drawn'] ?? '-',
        figures['component-drawn'] ?? '-',
        figures['flow-drawn'] ?? '-',
        figures['overview-frame-rate'] ?? '-',
        figures['heap-after-overview'] ??
          figures['heap-after-component'] ??
          figures['heap-after-flow'] ??
          '-',
      ]);
  }
  if (rows.length === 0) return [];
  return [
    table(
      ['Viewer', 'View', 'Overview drawn', 'Component drawn', 'Flow drawn', 'Frame rate', 'Heap'],
      rows,
    ),
    '',
  ];
}

function measurements(): string[] {
  if (results.length === 0) return [];
  // Measurements are per view ("graph:c4 overview-drawn"); older results have one view. This
  // table shows the default view's.
  const view = `graph:${GRAPH_RENDERERS_UNDER_TEST[0]?.id ?? 'list'}`;
  const scale = (result: EvaluationResult, name: string) => {
    const measurements = result.scale?.measurements ?? {};
    const measurement = measurements[name] ?? measurements[`${view} ${name}`];
    return measurement ? `${measurement.value} ${measurement.unit}` : '-';
  };
  const incomplete = results.filter((result) => result.scale && result.scale.status !== 'passed');
  const untilDrawn = (result: EvaluationResult) => {
    const drawn = result.bundle?.untilDrawn;
    return drawn ? `${drawn.overviewGzipKb} kB, ${drawn.flowGzipKb} kB` : '-';
  };
  const delta = (result: EvaluationResult) => {
    if (!result.bundle || !baseline?.bundle || result === baseline) return '-';
    const difference = result.bundle.totalGzipKb - baseline.bundle.totalGzipKb;
    return `${difference >= 0 ? '+' : ''}${difference.toFixed(1)} kB`;
  };
  return [
    '## Measurements',
    '',
    'Bundle sizes are gzip-compressed. Scale figures come from the generated dataset with ' +
      `2,000 components and 20,000 interactions; this table shows the default view, ${view}.`,
    '',
    ...(incomplete.length > 0
      ? [
          `Scale runs not passed: ${incomplete.map((result) => `${result.id} (${result.scale?.status})`).join(', ')}.`,
          '',
        ]
      : []),
    table(
      [
        'Viewer',
        'Bundle',
        'Over baseline',
        'Before first view',
        'Until drawn (overview, with a flow)',
        'Overview drawn',
        'Component drawn',
        'Frame rate',
        'Heap',
      ],
      results.map((result) => [
        result.id,
        result.bundle ? `${result.bundle.totalGzipKb} kB` : '-',
        delta(result),
        result.bundle ? `${result.bundle.initialGzipKb} kB` : '-',
        untilDrawn(result),
        scale(result, 'overview-drawn'),
        scale(result, 'component-drawn'),
        scale(result, 'overview-frame-rate'),
        scale(result, 'heap-after-overview'),
      ]),
    ),
    '',
    ...views(),
    table(
      ['Viewer', 'Adapter lines', 'Lines changed elsewhere', 'Workarounds', 'Added dependencies'],
      results.map((result) => [
        result.id,
        String(result.integration.adapterLines),
        String(result.integration.changedLinesOutsideAdapter),
        String(
          result.integration.workarounds +
            result.integration.patches +
            result.integration.overrides,
        ),
        Object.keys(result.integration.addedDependencies).join(', ') || '-',
      ]),
    ),
    '',
    ...maintenance(),
  ];
}

function maintenance(): string[] {
  const rows = candidates.flatMap((result) =>
    (result.maintenance ?? []).map((item) => [
      result.id,
      item.name,
      item.latest ?? '-',
      item.released ?? '-',
      item.license ?? '-',
      item.maintainers === undefined ? '-' : String(item.maintainers),
      item.deprecated ? `deprecated: ${item.deprecated}` : (item.error ?? ''),
    ]),
  );
  if (rows.length === 0) return [];
  return [
    table(
      ['Candidate', 'Dependency', 'Latest', 'Released', 'License', 'Maintainers', 'Notes'],
      rows,
    ),
    '',
  ];
}

function usability(): string[] {
  if (sessions.size === 0) {
    return [
      '## Usability sessions',
      '',
      'No sessions yet. Export them from the evaluation panel into `eval-results/sessions/`.',
      '',
    ];
  }
  const viewers = order.filter((id) => sessions.has(id));
  const cell = (summary: ViewerSummary | undefined, task: EvaluationTask) => {
    const item = summary?.tasks.get(task.id);
    if (!item) return '-';
    const parts = [`${item.done}/${item.attempts} done`, clock(item.medianSeconds)];
    if (item.averageRating !== undefined) parts.push(`rated ${item.averageRating.toFixed(1)}`);
    if (item.averageBackNavigations !== undefined) {
      parts.push(`${item.averageBackNavigations.toFixed(1)} back`);
    }
    return parts.join(', ');
  };
  const comments = viewers.flatMap((id) =>
    [...(sessions.get(id)?.tasks ?? [])].flatMap(([taskId, item]) =>
      item.comments.map((comment) => `- ${id}, ${taskId}: ${comment.replaceAll('\n', ' ')}`),
    ),
  );
  return [
    '## Usability sessions',
    '',
    'Per task: attempts finished, median time, average ease rating (1 very hard, 5 very ' +
      'easy) and average back navigations.',
    '',
    table(
      ['Task', ...viewers],
      tasks.map((task) => [
        `${task.id}. ${task.title}`,
        ...viewers.map((id) => cell(sessions.get(id), task)),
      ]),
    ),
    '',
    table(
      ['Viewer', 'Sessions', 'System Usability Scale'],
      viewers.map((id) => {
        const summary = sessions.get(id);
        return [
          id,
          String(summary?.sessions ?? 0),
          summary?.sus === undefined ? '-' : summary.sus.toFixed(1),
        ];
      }),
    ),
    '',
    ...(comments.length > 0 ? ['Comments:', '', ...comments, ''] : []),
  ];
}

function scores(): string[] {
  const passed = (result: EvaluationResult) =>
    Object.values(result.gates).every((gate) => gate.passed);
  const ids = candidates.filter(passed).map((result) => result.id);
  const failed = candidates.filter((result) => !passed(result)).map((result) => result.id);
  const note =
    failed.length > 0
      ? [`Not scored, because they failed a hard gate: ${failed.join(', ')}.`, '']
      : [];
  if (ids.length === 0) return ['## Scores', '', ...note];
  const criteria = [
    ['Requirement fit and usability', '35%'],
    ['Scale', '20%'],
    ['Integration cost', '15%'],
    ['Bundle size', '10%'],
    ['Maintenance health', '10%'],
    ['Accessibility', '10%'],
    ['Weighted total', ''],
  ];
  return [
    '## Scores',
    '',
    'From 1 to 5 per criterion, filled in after the sessions.',
    '',
    ...note,
    table(
      ['Criterion', 'Weight', ...ids],
      criteria.map(([name, weight]) => [name ?? '', weight ?? '', ...ids.map(() => '')]),
    ),
    '',
  ];
}

function clock(seconds: number): string {
  const rounded = Math.round(seconds);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`;
}

/** A Markdown table with aligned columns. */
function table(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const clean = (text: string) => text.replaceAll('|', '\\|');
  const all = [headers, ...rows].map((row) => row.map(clean));
  const widths = headers.map((_, column) =>
    Math.max(3, ...all.map((row) => (row[column] ?? '').length)),
  );
  const line = (row: readonly string[]) =>
    `| ${widths.map((width, column) => (row[column] ?? '').padEnd(width)).join(' | ')} |`;
  return [
    line(all[0] ?? []),
    `| ${widths.map((width) => '-'.repeat(width)).join(' | ')} |`,
    ...all.slice(1).map(line),
  ].join('\n');
}
