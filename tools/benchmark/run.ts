#!/usr/bin/env node
// Runs the benchmark of issue #147: each question of a system, answered by a headless Claude Code
// in a workspace with the system's code, once without and once with the DomainMap dataset.
// Usage:
//   node tools/benchmark/run.ts --model <model> [--system wallet] [--task <id>]...
//     [--arm code|dataset]... [--repeat 3] [--budget 1] [--timeout 900] [--output <folder>]
//     [--agent claude] [--api-key] [--dry-run]
//   node tools/benchmark/run.ts --report <folder>   (writes report.md again from runs.jsonl)
// The runs use Claude Code as it is signed in in the terminal: on a Claude plan they count toward
// its usage limits. API key variables are removed from their environment unless --api-key is
// given. --dry-run runs nothing and shows the workspaces and prompts.
import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { runAgent } from './agent.ts';
import { check } from './check.ts';
import { summarize, type RunMeta, type RunRecord } from './report.ts';
import { loadSystem, repoRoot } from './system.ts';
import {
  ARMS,
  armById,
  datasetPath,
  prepareWorkspace,
  promptFor,
  removeWorkspace,
} from './workspace.ts';

const { values } = parseArgs({
  options: {
    system: { type: 'string', default: 'wallet' },
    task: { type: 'string', multiple: true },
    arm: { type: 'string', multiple: true },
    repeat: { type: 'string', default: '3' },
    model: { type: 'string' },
    budget: { type: 'string', default: '1' },
    timeout: { type: 'string', default: '900' },
    output: { type: 'string' },
    agent: { type: 'string', default: 'claude' },
    'api-key': { type: 'boolean', default: false },
    'dry-run': { type: 'boolean', default: false },
    report: { type: 'string' },
  },
});

if (values.report) {
  writeReport(resolve(values.report));
  process.exit(0);
}

const system = loadSystem(values.system);
// No default, so that every report names the model it measured.
if (!values.model && !values['dry-run']) {
  process.stderr.write(
    '--model is required: an alias or a full model name, as Claude Code takes it.\n',
  );
  process.exit(2);
}
const tasks = values.task ? values.task.map((id) => findTask(id)) : system.tasks;
const arms = values.arm ? values.arm.map(armById) : ARMS;
const repeat = positive('repeat', values.repeat);
const options = {
  command: values.agent,
  model: values.model ?? '',
  budgetUsd: positive('budget', values.budget),
  timeoutMs: positive('timeout', values.timeout) * 1000,
  apiKey: values['api-key'],
};
/** After this many runs in a row without a result (not signed in, for example), the run stops. */
const MAX_FAILURES_IN_A_ROW = 3;

if (values['dry-run']) {
  for (const arm of arms) {
    const workspace = prepareWorkspace(system, arm);
    try {
      const hasDataset = existsSync(join(workspace, datasetPath(system)));
      process.stdout.write(
        `# Arm ${arm.id}: ${workspace}\n` +
          `Top level: ${readdirSync(workspace).join(', ')}; repositories: ${readdirSync(join(workspace, 'repos')).join(', ')}\n` +
          `Dataset in the workspace: ${hasDataset ? 'yes' : 'no'}\n\n${promptFor(system, tasks[0]!, arm)}\n\n`,
      );
    } finally {
      removeWorkspace(workspace);
    }
  }
  process.stdout.write(
    `${tasks.length} task(s) × ${arms.length} arm(s) × ${repeat} = ${tasks.length * arms.length * repeat} runs\n`,
  );
  process.exit(0);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const output = resolve(
  values.output ?? join(repoRoot, 'generated', 'benchmark', `${system.id}-${stamp}`),
);
mkdirSync(join(output, 'replies'), { recursive: true });
const version =
  spawnSync(options.command, ['--version'], { encoding: 'utf8' }).stdout?.trim() || 'unknown';
const meta: RunMeta = {
  systemName: system.name,
  model: options.model,
  repeat,
  agentVersion: version,
  login: options.apiKey ? 'api-key' : 'claude-code',
  startedAt: new Date().toISOString(),
};
writeFileSync(join(output, 'run.json'), `${JSON.stringify(meta, null, 2)}\n`);

const total = tasks.length * arms.length * repeat;
let done = 0;
let failuresInARow = 0;
// Arms take turns within each task and round, so that a slower or busier hour hits them alike.
runs: for (let round = 1; round <= repeat; round++) {
  for (const task of tasks) {
    for (const arm of arms) {
      done++;
      process.stdout.write(`[${done}/${total}] ${task.id} · ${arm.id} · run ${round} … `);
      const workspace = prepareWorkspace(system, arm);
      const startedAt = new Date().toISOString();
      let record: RunRecord;
      try {
        const result = runAgent(promptFor(system, task, arm), workspace, options);
        const verdict = check(task.expect, result.reply);
        const { reply, ...measured } = result;
        writeFileSync(join(output, 'replies', `${task.id}.${arm.id}.${round}.md`), reply);
        record = {
          system: system.id,
          task: task.id,
          kind: task.kind,
          arm: arm.id,
          repeat: round,
          model: options.model,
          startedAt,
          ...measured,
          ...verdict,
        };
      } finally {
        removeWorkspace(workspace);
      }
      appendFileSync(join(output, 'runs.jsonl'), `${JSON.stringify(record)}\n`);
      const cost = record.costUsd === null ? '' : ` $${record.costUsd.toFixed(3)}`;
      process.stdout.write(
        `${record.correct ? 'correct' : 'wrong'} (${record.status}, ${record.turns ?? '?'} turns${cost})\n`,
      );
      failuresInARow = record.status === 'agent-error' ? failuresInARow + 1 : 0;
      if (failuresInARow >= MAX_FAILURES_IN_A_ROW) {
        process.stderr.write(
          `Stopped: ${failuresInARow} runs in a row gave no result. The last error: ${record.error ?? 'none'}\n` +
            'Is Claude Code signed in? Run "claude" once in a terminal to sign in.\n',
        );
        process.exitCode = 1;
        break runs;
      }
    }
  }
}
writeReport(output);

function writeReport(folder: string) {
  const runs = readFileSync(join(folder, 'runs.jsonl'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as RunRecord);
  const runMeta = JSON.parse(readFileSync(join(folder, 'run.json'), 'utf8')) as RunMeta;
  writeFileSync(join(folder, 'report.md'), summarize(runs, runMeta));
  process.stdout.write(`Report: ${join(folder, 'report.md')}\n`);
}

function findTask(id: string) {
  const task = system.tasks.find((candidate) => candidate.id === id);
  if (!task) throw new Error(`unknown task ${id}`);
  return task;
}

function positive(name: string, value: string) {
  const number = Number(value);
  if (!(number > 0)) throw new Error(`--${name} must be a positive number`);
  return number;
}
