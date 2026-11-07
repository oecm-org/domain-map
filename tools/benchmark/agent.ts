// Runs one question through a headless Claude Code and reads what it reports about the run.
import { spawnSync } from 'node:child_process';

export interface AgentOptions {
  /** The command that starts Claude Code; another command can stand in for it in tests. */
  command: string;
  model: string;
  /** Claude Code stops a run that would spend more than this. */
  budgetUsd: number;
  timeoutMs: number;
  /**
   * Keep the API credentials of the environment. By default they are removed, so that Claude Code
   * signs in as it does in the terminal, with the person's Claude account and its plan.
   */
  apiKey: boolean;
}

/** The variables with which Claude Code would bill an API key instead of its own login. */
export const API_CREDENTIALS = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN'];

export function agentEnv(env: NodeJS.ProcessEnv, apiKey: boolean): NodeJS.ProcessEnv {
  if (apiKey) return env;
  const own = { ...env };
  for (const name of API_CREDENTIALS) delete own[name];
  return own;
}

export interface AgentRun {
  /** "success", or why the run ended early (Claude Code's subtype, "timeout", "agent-error"). */
  status: string;
  reply: string;
  turns: number | null;
  durationMs: number | null;
  costUsd: number | null;
  inputTokens: number | null;
  cacheCreationTokens: number | null;
  cacheReadTokens: number | null;
  outputTokens: number | null;
  /** The models that served the run, as Claude Code reports them. */
  servedModels: string[];
  error?: string;
}

/**
 * The arguments of a run: print mode with a JSON result, read-only tools, and no settings,
 * CLAUDE.md, plugins or MCP servers of the person running it, so that every run starts alike.
 */
export function claudeArgs(
  prompt: string,
  options: Pick<AgentOptions, 'model' | 'budgetUsd'>,
): string[] {
  return [
    '--print',
    prompt,
    '--output-format',
    'json',
    '--model',
    options.model,
    '--max-budget-usd',
    String(options.budgetUsd),
    '--tools',
    'Read,Grep,Glob',
    '--permission-mode',
    'dontAsk',
    '--safe-mode',
    '--strict-mcp-config',
    '--no-session-persistence',
  ];
}

export function runAgent(prompt: string, cwd: string, options: AgentOptions): AgentRun {
  const started = Date.now();
  const child = spawnSync(options.command, claudeArgs(prompt, options), {
    cwd,
    env: agentEnv(process.env, options.apiKey),
    encoding: 'utf8',
    timeout: options.timeoutMs,
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const elapsed = Date.now() - started;
  if (child.error) {
    const timedOut = (child.error as NodeJS.ErrnoException).code === 'ETIMEDOUT';
    return emptyRun(timedOut ? 'timeout' : 'agent-error', elapsed, child.error.message);
  }
  return readResult(child.stdout, elapsed, child.status === 0 ? undefined : child.stderr.trim());
}

/** Reads Claude Code's JSON result; anything else is an agent error. */
export function readResult(stdout: string, elapsedMs: number, stderr?: string): AgentRun {
  let result: Record<string, unknown>;
  try {
    result = JSON.parse(stdout.trim().split(/\r?\n/).at(-1) ?? '') as Record<string, unknown>;
  } catch {
    return emptyRun('agent-error', elapsedMs, stderr || stdout.slice(0, 500) || 'no output');
  }
  const usage = (result.usage ?? {}) as Record<string, unknown>;
  const number = (value: unknown) => (typeof value === 'number' ? value : null);
  const status =
    result.is_error === true && result.subtype === 'success'
      ? 'agent-error'
      : String(result.subtype ?? 'unknown');
  return {
    status,
    reply: typeof result.result === 'string' ? result.result : '',
    turns: number(result.num_turns),
    durationMs: number(result.duration_ms) ?? elapsedMs,
    costUsd: number(result.total_cost_usd),
    inputTokens: number(usage.input_tokens),
    cacheCreationTokens: number(usage.cache_creation_input_tokens),
    cacheReadTokens: number(usage.cache_read_input_tokens),
    outputTokens: number(usage.output_tokens),
    servedModels: Object.keys((result.modelUsage ?? {}) as object),
    ...(stderr ? { error: stderr.slice(0, 500) } : {}),
  };
}

function emptyRun(status: string, durationMs: number, error: string): AgentRun {
  return {
    status,
    reply: '',
    turns: null,
    durationMs,
    costUsd: null,
    inputTokens: null,
    cacheCreationTokens: null,
    cacheReadTokens: null,
    outputTokens: null,
    servedModels: [],
    error,
  };
}
