#!/usr/bin/env node
// The automated part of an evaluation for the checkout it runs in (main or a candidate
// worktree): the hard gates and the measurements. Writes eval-results/<id>.json and exits
// with 1 when a gate fails.
// Usage: npm run eval [-- --skip-scale] [--offline] [--output <file>]
//   --skip-scale  leaves out the measurements on the large generated dataset
//   --offline     does not look up added dependencies in the npm registry
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, release, totalmem, type as osType } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import {
  CONTRACT_RENDERERS_UNDER_TEST,
  DATA_RENDERERS_UNDER_TEST,
  DEPLOYMENT_RENDERERS_UNDER_TEST,
  FLOW_RENDERERS_UNDER_TEST,
  GRAPH_RENDERERS_UNDER_TEST,
} from '../../e2e/renderers.ts';
import { freePort, identify, loadConfig, npm, npmOutput, output, run } from './common.ts';
import { judgeLicense, missingNotices, parseLicenseList } from './licenses.ts';
import { RESULT_VERSION, type EvaluationResult, type Gate, type Measurement } from './result.ts';

const { values } = parseArgs({
  options: {
    output: { type: 'string' },
    'skip-scale': { type: 'boolean', default: false },
    offline: { type: 'boolean', default: false },
  },
});

const config = loadConfig();
const root = config.repository;
const who = identify(config);
const viewer = join(root, 'packages', 'viewer');
const dist = join(viewer, 'dist');
const work = join(root, 'eval-results', 'work');
const target = values.output ?? join(root, 'eval-results', `${who.id}.json`);
mkdirSync(work, { recursive: true });

const pass = (detail: string): Gate => ({ passed: true, detail });
const fail = (detail: string): Gate => ({ passed: false, detail });

console.log(`Evaluating ${who.id} (branch ${who.branch}) in ${root}`);
const result: EvaluationResult = {
  resultVersion: RESULT_VERSION,
  id: who.id,
  ...(who.area ? { area: who.area } : {}),
  branch: who.branch,
  commit: output('git', ['rev-parse', '--short', 'HEAD'], root)?.trim() ?? 'unknown',
  measuredAt: new Date().toISOString(),
  environment: environment(),
  gates: {
    offline: fail('not checked'),
    noUnsafeEval: fail('not checked'),
    licenses: fail('not checked'),
    singleReact: fail('not checked'),
    journeys: fail('not checked'),
  },
  integration: integration(),
};

if (npm(['run', 'viewer:build'], root) === 0) {
  checkBuild();
  checkReact();
  await runJourneys();
  if (values['skip-scale']) result.scale = { status: 'not-run', measurements: {} };
  else await runScale();
} else {
  result.gates.journeys = fail('the viewer does not build');
}
if (!values.offline)
  result.maintenance = maintenance(Object.keys(result.integration.addedDependencies));

mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${JSON.stringify(result, null, 2)}\n`);
summarize();
process.exitCode = Object.values(result.gates).every((gate) => gate.passed) ? 0 : 1;

function environment(): EvaluationResult['environment'] {
  const playwright = (
    JSON.parse(
      readFileSync(join(root, 'node_modules', '@playwright', 'test', 'package.json'), 'utf8'),
    ) as { version: string }
  ).version;
  const script =
    "import { chromium } from '@playwright/test'; const browser = await chromium.launch(); " +
    'console.log(browser.version()); await browser.close();';
  const browser = output(process.execPath, ['--input-type=module', '-e', script], root)?.trim();
  const cpu = cpus();
  return {
    node: process.version,
    os: `${osType()} ${release()}`,
    cpu: `${cpu[0]?.model.trim() ?? 'unknown'}, ${cpu.length} threads`,
    memoryGb: Math.round(totalmem() / 1024 ** 3),
    playwright,
    browser: browser ? `Chromium ${browser}` : 'unknown',
  };
}

/** Bundle size, the Content Security Policy and the licenses of bundled dependencies. */
function checkBuild() {
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  const policy = (/http-equiv="Content-Security-Policy"\s+content="([^"]*)"/.exec(html)?.[1] ?? '')
    .replaceAll('&#39;', "'")
    .replaceAll('&quot;', '"');
  result.contentSecurityPolicy = policy;
  if (!policy) result.gates.noUnsafeEval = fail('index.html has no Content Security Policy');
  else if (policy.includes("'unsafe-eval'"))
    result.gates.noUnsafeEval = fail("allows 'unsafe-eval'");
  else if (policy.includes("'wasm-unsafe-eval'")) {
    result.gates.noUnsafeEval = pass(
      "allows only 'wasm-unsafe-eval', which needs a decision record",
    );
  } else result.gates.noUnsafeEval = pass('code cannot be evaluated at run time');

  const referenced = new Set([...html.matchAll(/(?:src|href)="\.\/([^"]+)"/g)].map((m) => m[1]));
  const files = listFiles(join(dist, 'assets')).filter((file) =>
    /\.(m?js|css|wasm|woff2?)$/.test(file),
  );
  let total = 0;
  let totalGzip = 0;
  let initial = 0;
  let initialGzip = 0;
  let evalLike = 0;
  for (const file of files) {
    const body = readFileSync(file);
    const gzip = gzipSync(body, { level: 9 }).length;
    total += body.length;
    totalGzip += gzip;
    if (referenced.has(relative(dist, file).split(sep).join('/'))) {
      initial += body.length;
      initialGzip += gzip;
    }
    if (/\.m?js$/.test(file)) {
      evalLike += body.toString('utf8').match(/\beval\(|\bnew Function\(/g)?.length ?? 0;
    }
  }
  const kb = (bytes: number) => Math.round(bytes / 102.4) / 10;
  result.bundle = {
    files: files.length,
    totalKb: kb(total),
    totalGzipKb: kb(totalGzip),
    initialKb: kb(initial),
    initialGzipKb: kb(initialGzip),
    evalLikeConstructs: evalLike,
  };

  const list = join(dist, '.vite', 'license.md');
  if (!existsSync(list)) {
    result.gates.licenses = fail('no .vite/license.md; keep build.license enabled');
    return;
  }
  const licenses = parseLicenseList(readFileSync(list, 'utf8')).map((item) => ({
    ...item,
    verdict: judgeLicense(item.license),
  }));
  result.licenses = licenses;
  const label = (item: (typeof licenses)[number]) =>
    `${item.name}@${item.version} (${item.license})`;
  const blocked = licenses.filter((item) => item.verdict === 'not-allowed');
  const copyleft = licenses.filter((item) => item.verdict === 'weak-copyleft');
  // File-level copyleft is acceptable only unmodified and with its notices shipped.
  const noticesFile = join(dist, 'THIRD-PARTY-NOTICES.txt');
  const unnoticed = missingNotices(
    licenses,
    existsSync(noticesFile) ? readFileSync(noticesFile, 'utf8') : '',
  );
  const patched = copyleft.filter((item) => isModified(item.name));
  result.gates.licenses =
    blocked.length > 0
      ? fail(`not on the allowlist: ${blocked.map(label).join(', ')}`)
      : unnoticed.length > 0
        ? fail(`weak copyleft without shipped notices: ${unnoticed.join(', ')}`)
        : patched.length > 0
          ? fail(`weak copyleft must stay unmodified: ${patched.map(label).join(', ')}`)
          : pass(
              `${licenses.length} bundled packages` +
                (copyleft.length > 0
                  ? `; weak copyleft, unmodified, notices shipped: ${copyleft.map(label).join(', ')}`
                  : ''),
            );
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

/** One React: one installed copy of react and react-dom, and one bundled version of each. */
function checkReact() {
  const bundled: Record<string, string[]> = {};
  for (const item of result.licenses ?? []) {
    if (item.name === 'react' || item.name === 'react-dom') {
      (bundled[item.name] ??= []).push(item.version);
    }
  }
  const query = npmOutput(['query', '#react, #react-dom'], root);
  if (query === undefined) {
    result.gates.singleReact = fail('npm query failed');
    return;
  }
  const installed: Record<string, string[]> = {};
  for (const node of JSON.parse(query) as { name: string; location: string }[]) {
    const locations = (installed[node.name] ??= []);
    if (!locations.includes(node.location)) locations.push(node.location);
  }
  result.react = { bundled, installed };
  const problems = [
    ...Object.entries(installed)
      .filter(([, locations]) => locations.length > 1)
      .map(([name, locations]) => `${name} is installed ${locations.length} times`),
    ...Object.entries(bundled)
      .filter(([, versions]) => versions.length > 1)
      .map(([name, versions]) => `${name} is bundled as ${versions.join(' and ')}`),
  ];
  // Without the dependency report only the installed copies can be checked.
  const reported = result.licenses !== undefined;
  if (reported && !bundled['react']) problems.push('react is not in the bundled dependency list');
  result.gates.singleReact =
    problems.length > 0
      ? fail(problems.join('; '))
      : pass(
          reported
            ? `react ${bundled['react']?.[0]}`
            : 'one installed copy; the bundle was not checked without a dependency report',
        );
}

async function runJourneys() {
  const report = join(work, `${who.id}-journeys.json`);
  const tests = await playwright([], report, {});
  if (!tests) {
    result.gates.journeys = fail('the end-to-end tests did not report results');
    result.gates.offline = fail('the end-to-end tests did not report results');
    return;
  }
  type Counts = { passed: number; failed: number; skipped: number };
  const byFile: Record<string, Counts> = {};
  const byRenderer: Record<string, Counts> = {};
  const failures: { title: string; message: string }[] = [];
  let flaky = 0;
  for (const test of tests) {
    const match = /@(graph|flow|data|contract|deployment) journeys \[([a-z0-9-]+)\]/.exec(
      test.title,
    );
    const renderer = match ? `${match[1]}:${match[2]}` : undefined;
    const counted = [
      (byFile[test.file] ??= { passed: 0, failed: 0, skipped: 0 }),
      ...(renderer ? [(byRenderer[renderer] ??= { passed: 0, failed: 0, skipped: 0 })] : []),
    ];
    if (test.status === 'skipped') counted.forEach((counts) => counts.skipped++);
    else if (test.status === 'unexpected') {
      counted.forEach((counts) => counts.failed++);
      failures.push({ title: test.title, message: test.message.slice(0, 2000) });
    } else {
      counted.forEach((counts) => counts.passed++);
      if (test.status === 'flaky') flaky++;
    }
  }
  const sum = (key: 'passed' | 'failed' | 'skipped') =>
    Object.values(byFile).reduce((total, counts) => total + counts[key], 0);
  result.journeys = {
    passed: sum('passed'),
    failed: sum('failed'),
    flaky,
    skipped: sum('skipped'),
    byFile,
    byRenderer,
    failures,
  };

  // Every renderer must pass its own journeys, so that only the default being tested cannot
  // hide a broken renderer.
  const renderers = [
    ...GRAPH_RENDERERS_UNDER_TEST.map((item) => `graph:${item.id}`),
    ...FLOW_RENDERERS_UNDER_TEST.map((id) => `flow:${id}`),
    ...DATA_RENDERERS_UNDER_TEST.map((item) => `data:${item.id}`),
    ...CONTRACT_RENDERERS_UNDER_TEST.map((item) => `contract:${item.id}`),
    ...DEPLOYMENT_RENDERERS_UNDER_TEST.map((item) => `deployment:${item.id}`),
  ];
  const untested = renderers.filter(
    (key) => (byRenderer[key]?.passed ?? 0) === 0 || (byRenderer[key]?.failed ?? 0) > 0,
  );
  result.gates.journeys =
    sum('failed') > 0 || sum('passed') === 0
      ? fail(`${sum('failed')} of ${sum('passed') + sum('failed')} failed`)
      : untested.length > 0
        ? fail(`no passing journeys for: ${untested.join(', ')}`)
        : pass(`${sum('passed')} passed, ${sum('skipped')} skipped, for ${renderers.join(', ')}`);

  // A failed test can report several errors: its own, then the guard's. Each error opens
  // with the assertion that failed; the code excerpt after it names both guard checks.
  const failedTests = tests.filter((test) => test.status === 'unexpected');
  const opening = (error: string) => stripColors(error).trimStart().split('\n')[0] ?? '';
  const traffic = failedTests.filter((test) =>
    test.errors.some((error) => opening(error).includes('requests outside the viewer')),
  );
  const evaluated = failedTests.filter((test) =>
    test.errors.some(
      (error) =>
        opening(error).includes('Content Security Policy violations') &&
        error.includes('blocked eval'),
    ),
  );
  measureDefaultViews(tests);

  const offline = byFile['offline.spec.ts'];
  if (traffic.length > 0) {
    result.gates.offline = fail(`outside traffic in: ${traffic.map((f) => f.title).join('; ')}`);
  } else if (!offline || offline.passed === 0 || offline.failed > 0) {
    result.gates.offline = fail('the offline tests did not pass');
  } else {
    result.gates.offline = pass('no request left the viewer in any journey');
  }
  if (evaluated.length > 0 && result.gates.noUnsafeEval.passed) {
    result.gates.noUnsafeEval = fail(
      `code tried to evaluate strings at run time in: ${evaluated.map((f) => f.title).join('; ')}`,
    );
  }
}

/**
 * What loads until the default views have drawn the overview and then a flow, as the bundle
 * journey recorded it, compressed as in the bundle sizes.
 */
function measureDefaultViews(tests: readonly ReportedTest[]) {
  const annotation = tests
    .flatMap((test) => test.annotations)
    .find((item) => item.type === 'loaded-until-drawn' && item.description);
  if (!annotation?.description || !result.bundle) return;
  const loaded = JSON.parse(annotation.description) as { overview: string[]; flow: string[] };
  const size = (names: readonly string[]) => {
    let bytes = 0;
    for (const name of names) {
      const file = join(dist, 'assets', name);
      if (existsSync(file)) bytes += gzipSync(readFileSync(file), { level: 9 }).length;
    }
    return Math.round(bytes / 102.4) / 10;
  };
  result.bundle.untilDrawn = {
    overviewGzipKb: size(loaded.overview),
    flowGzipKb: size(loaded.flow),
    files: loaded.flow.length,
  };
}

async function runScale() {
  const dataset = join(root, 'generated', 'large.dataset.json');
  if (!existsSync(dataset) && npm(['run', 'generate:large'], root) !== 0) {
    result.scale = { status: 'failed', measurements: {} };
    return;
  }
  const report = join(work, `${who.id}-scale.json`);
  // One view at a time, so that the measurements do not share the machine.
  const tests = await playwright(['scale', '--workers=1'], report, { DOMAINMAP_SCALE: '1' });
  const measured = tests?.filter((item) => item.file === 'scale.spec.ts') ?? [];
  const measurements: Record<string, Measurement> = {};
  for (const annotation of measured.flatMap((test) => test.annotations)) {
    if (annotation.type !== 'measurement' || !annotation.description) continue;
    const { name, value, unit } = JSON.parse(annotation.description) as Measurement & {
      name: string;
    };
    measurements[name] = { value, unit };
  }
  const status =
    measured.length === 0 || measured.some((test) => test.status === 'unexpected')
      ? 'failed'
      : measured.every((test) => test.status === 'skipped')
        ? 'skipped'
        : 'passed';
  result.scale = { status, measurements };
}

interface ReportedTest {
  file: string;
  title: string;
  status: 'expected' | 'unexpected' | 'flaky' | 'skipped';
  /** All error messages, joined for reading. */
  message: string;
  /** Each error message on its own. */
  errors: string[];
  annotations: { type: string; description?: string }[];
}

/** Runs Playwright on a free port and reads its JSON report. */
async function playwright(
  args: string[],
  report: string,
  env: Record<string, string>,
): Promise<ReportedTest[] | undefined> {
  rmSync(report, { force: true });
  const environment: NodeJS.ProcessEnv = {
    ...process.env,
    PLAYWRIGHT_JSON_OUTPUT_FILE: report,
    DOMAINMAP_E2E_PORT: String(await freePort()),
    ...env,
  };
  if (!env['DOMAINMAP_SCALE']) delete environment['DOMAINMAP_SCALE'];
  delete environment['DOMAINMAP_GRAPH'];
  delete environment['DOMAINMAP_FLOWS'];
  delete environment['DOMAINMAP_CONTRACTS'];
  const cli = join(root, 'node_modules', '@playwright', 'test', 'cli.js');
  run(process.execPath, [cli, 'test', ...args, '--reporter=dot,json'], {
    cwd: root,
    env: environment,
  });
  if (!existsSync(report)) return undefined;
  return collectTests(JSON.parse(readFileSync(report, 'utf8')) as JsonReport);
}

interface JsonSuite {
  title: string;
  file: string;
  specs?: {
    title: string;
    file: string;
    tests: {
      status: ReportedTest['status'];
      annotations?: ReportedTest['annotations'];
      results: {
        errors?: { message?: string }[];
        annotations?: ReportedTest['annotations'];
      }[];
    }[];
  }[];
  suites?: JsonSuite[];
}

interface JsonReport {
  suites: JsonSuite[];
}

function collectTests(report: JsonReport): ReportedTest[] {
  const tests: ReportedTest[] = [];
  const visit = (suite: JsonSuite, path: string[]) => {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        const annotations = [
          ...(test.annotations ?? []),
          ...test.results.flatMap((item) => item.annotations ?? []),
        ];
        const errors = test.results
          .flatMap((item) => item.errors ?? [])
          .map((error) => error.message ?? '');
        tests.push({
          file: spec.file.split('/').pop() ?? spec.file,
          title: [...path, spec.title].filter(Boolean).join(' › '),
          status: test.status,
          message: errors.join('\n'),
          errors,
          annotations,
        });
      }
    }
    for (const child of suite.suites ?? []) visit(child, [...path, child.title]);
  };
  for (const suite of report.suites) visit(suite, []);
  return tests;
}

/**
 * The adapter folders of this checkout and what it changes elsewhere, compared to main: a
 * folder per renderer, and the diagram code that renderers share.
 */
function integration(): EvaluationResult['integration'] {
  const adapters = ['graph', 'contracts', 'flows', 'data', 'deployment'].flatMap((area) => {
    const folder = join(viewer, 'src', area);
    if (!existsSync(folder)) return [];
    return readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(folder, entry.name));
  });
  const shared = join(viewer, 'src', 'diagram');
  if (existsSync(shared)) adapters.push(shared);
  let lines = 0;
  let workarounds = 0;
  for (const file of adapters
    .flatMap(listFiles)
    .filter((path) => /\.(tsx?|m?js|css)$/.test(path))) {
    const text = readFileSync(file, 'utf8');
    lines += text.split('\n').filter((line) => line.trim() !== '').length;
    workarounds += text.match(/workaround:/gi)?.length ?? 0;
  }
  const adapterPaths = adapters.map((folder) => relative(root, folder).split(sep).join('/'));

  let changed = 0;
  const addedDependencies: Record<string, string> = {};
  const base = output('git', ['merge-base', 'main', 'HEAD'], root)?.trim();
  if (base) {
    for (const line of (output('git', ['diff', '--numstat', base], root) ?? '').split('\n')) {
      const [added, removed, path] = line.split('\t');
      // The lockfile, documentation and unit tests are not integration cost. Changes to the
      // end-to-end suite do count, since candidates must pass it unchanged.
      const excluded =
        path === 'package-lock.json' ||
        path?.startsWith('docs/') ||
        /^packages\/[^/]+\/test\//.test(path ?? '');
      if (!path || added === '-' || excluded) continue;
      if (adapterPaths.some((folder) => path.startsWith(`${folder}/`))) continue;
      changed += Number(added) + Number(removed);
    }
    const before = dependencies(
      output('git', ['show', `${base}:packages/viewer/package.json`], root),
    );
    const now = dependencies(readFileSync(join(viewer, 'package.json'), 'utf8'));
    for (const [name, range] of Object.entries(now)) {
      if (!(name in before)) addedDependencies[name] = range;
    }
  }
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    overrides?: Record<string, unknown>;
  };
  const patches = join(root, 'patches');
  return {
    adapterPaths,
    adapterLines: lines,
    workarounds,
    changedLinesOutsideAdapter: changed,
    addedDependencies,
    overrides: Object.keys(manifest.overrides ?? {}).length,
    patches: existsSync(patches) ? readdirSync(patches).length : 0,
  };
}

function dependencies(manifest: string | undefined): Record<string, string> {
  if (!manifest) return {};
  return (JSON.parse(manifest) as { dependencies?: Record<string, string> }).dependencies ?? {};
}

/** Facts from the npm registry about each added dependency. */
function maintenance(names: string[]): NonNullable<EvaluationResult['maintenance']> {
  return names.map((name) => {
    const text = npmOutput(['view', name, '--json'], root);
    if (!text) return { name, error: 'not found, or the registry is not reachable' };
    const info = JSON.parse(text) as {
      version?: string;
      license?: unknown;
      time?: Record<string, string>;
      maintainers?: unknown[];
      deprecated?: unknown;
    };
    const entry: NonNullable<EvaluationResult['maintenance']>[number] = { name };
    if (info.version) entry.latest = info.version;
    const released = info.version ? info.time?.[info.version] : undefined;
    if (released) entry.released = released.slice(0, 10);
    if (typeof info.license === 'string') entry.license = info.license;
    if (Array.isArray(info.maintainers)) entry.maintainers = info.maintainers.length;
    if (info.deprecated) entry.deprecated = String(info.deprecated);
    return entry;
  });
}

function listFiles(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(join(folder, entry.name)) : [join(folder, entry.name)],
  );
}

function summarize() {
  console.log(`\n${who.id}: ${relative(process.cwd(), target)}`);
  for (const [name, gate] of Object.entries(result.gates)) {
    console.log(`  ${gate.passed ? 'pass' : 'FAIL'}  ${name}: ${gate.detail}`);
  }
  if (result.bundle) {
    console.log(
      `  bundle: ${result.bundle.totalGzipKb} kB gzip in total, ` +
        `${result.bundle.initialGzipKb} kB before the first view`,
    );
    const drawn = result.bundle.untilDrawn;
    if (drawn)
      console.log(
        `  until the default views are drawn: ${drawn.overviewGzipKb} kB for the overview, ` +
          `${drawn.flowGzipKb} kB with a flow`,
      );
  }
  for (const [name, measurement] of Object.entries(result.scale?.measurements ?? {})) {
    console.log(`  ${name}: ${measurement.value} ${measurement.unit}`);
  }
  const { adapterLines, workarounds, changedLinesOutsideAdapter } = result.integration;
  console.log(
    `  adapter: ${adapterLines} lines, ${workarounds} workarounds, ` +
      `${changedLinesOutsideAdapter} lines changed elsewhere`,
  );
}

/** Removes the terminal color codes that Playwright puts into error messages. */
function stripColors(text: string): string {
  return text.replaceAll(/\u001b\[[0-9;]*m/g, '');
}
