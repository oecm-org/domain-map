// Summarizes benchmark runs as a Markdown report.
import type { AgentRun } from './agent.ts';
import type { Verdict } from './check.ts';

export type RunRecord = Omit<AgentRun, 'reply'> &
  Omit<Verdict, 'answer'> & {
    system: string;
    task: string;
    kind: string;
    arm: string;
    repeat: number;
    model: string;
    startedAt: string;
    answer: string | null;
  };

export interface RunMeta {
  systemName: string;
  model: string;
  repeat: number;
  agentVersion: string;
  /** How Claude Code signed in: its own login (a Claude account) or an API key. */
  login?: 'claude-code' | 'api-key';
  startedAt: string;
}

export function median(values: (number | null)[]): number | null {
  const known = values.filter((value): value is number => value !== null).sort((a, b) => a - b);
  if (known.length === 0) return null;
  const middle = Math.floor(known.length / 2);
  return known.length % 2 === 1 ? known[middle]! : (known[middle - 1]! + known[middle]!) / 2;
}

const sum = (values: (number | null)[]) =>
  values.reduce<number>((total, value) => total + (value ?? 0), 0);
export const inputTokens = (run: RunRecord) =>
  run.inputTokens === null
    ? null
    : run.inputTokens + (run.cacheCreationTokens ?? 0) + (run.cacheReadTokens ?? 0);

const show = {
  count: (value: number | null) => (value === null ? '–' : String(Math.round(value))),
  seconds: (value: number | null) => (value === null ? '–' : `${Math.round(value / 1000)} s`),
  usd: (value: number | null) => (value === null ? '–' : `$${value.toFixed(3)}`),
  tokens: (value: number | null) =>
    value === null ? '–' : value.toLocaleString('en-US', { maximumFractionDigits: 0 }),
};

const correct = (runs: RunRecord[]) => `${runs.filter((run) => run.correct).length}/${runs.length}`;

export function summarize(runs: RunRecord[], meta: RunMeta): string {
  const arms = [...new Set(runs.map((run) => run.arm))];
  const tasks = [...new Set(runs.map((run) => run.task))];
  const of = (arm: string, task?: string) =>
    runs.filter((run) => run.arm === arm && (task === undefined || run.task === task));

  const served = [...new Set(runs.flatMap((run) => run.servedModels ?? []))].sort();
  const lines = [
    `# Benchmark results: ${meta.systemName}`,
    '',
    `- Started ${meta.startedAt}, model \`${meta.model}\`${served.length > 0 ? ` (served by ${served.map((model) => `\`${model}\``).join(', ')})` : ''}, Claude Code ${meta.agentVersion}.`,
    `- ${meta.repeat} run(s) per task and arm, ${runs.length} runs in all, estimated at ${show.usd(sum(runs.map((run) => run.costUsd)))}.`,
    meta.login === 'api-key'
      ? '- Claude Code used the API key of the environment, which is charged the estimated cost.'
      : "- Claude Code used its own login. On a Claude plan the estimated cost is not charged; the runs count toward the plan's usage limits.",
    '- Turns, time, cost and tokens are medians per run; costs are as Claude Code estimates them, and input tokens include cached ones.',
    '',
    '| Arm | Correct | Turns | Time | Cost | Input tokens | Output tokens |',
    '| --- | ------- | ----- | ---- | ---- | ------------ | ------------- |',
    ...arms.map((arm) => {
      const own = of(arm);
      return `| ${arm} | ${correct(own)} | ${show.count(median(own.map((run) => run.turns)))} | ${show.seconds(median(own.map((run) => run.durationMs)))} | ${show.usd(median(own.map((run) => run.costUsd)))} | ${show.tokens(median(own.map(inputTokens)))} | ${show.tokens(median(own.map((run) => run.outputTokens)))} |`;
    }),
    '',
    '## Per task',
    '',
    'Each cell: correct runs, median turns, median cost.',
    '',
    `| Task | Kind | ${arms.join(' | ')} |`,
    `| ---- | ---- | ${arms.map(() => '---').join(' | ')} |`,
    ...tasks.map((task) => {
      const kind = runs.find((run) => run.task === task)?.kind ?? '';
      const cells = arms.map((arm) => {
        const own = of(arm, task);
        return own.length === 0
          ? '–'
          : `${correct(own)} · ${show.count(median(own.map((run) => run.turns)))} · ${show.usd(median(own.map((run) => run.costUsd)))}`;
      });
      return `| ${task} | ${kind} | ${cells.join(' | ')} |`;
    }),
  ];

  const wrong = runs.filter((run) => !run.correct);
  if (wrong.length > 0) {
    lines.push('', '## Wrong or missing answers', '');
    for (const run of wrong) {
      const reasons = [
        run.status !== 'success' ? `ended with ${run.status}` : '',
        run.answer === null ? 'no answer line' : `answered "${run.answer}"`,
        run.missing.length > 0 && run.answer !== null
          ? `missing ${run.missing.map((group) => group.join(' / ')).join(', ')}`
          : '',
        run.forbidden.length > 0 ? `should not name ${run.forbidden.join(', ')}` : '',
      ].filter(Boolean);
      lines.push(`- ${run.task}, ${run.arm}, run ${run.repeat}: ${reasons.join('; ')}.`);
    }
  }
  return `${lines.join('\n')}\n`;
}
