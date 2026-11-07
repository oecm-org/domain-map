import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { agentEnv, claudeArgs, readResult, runAgent } from '../agent.ts';

const fake = join(import.meta.dirname, 'fake-agent.mjs');
const options = {
  command: fake,
  model: 'test-model',
  budgetUsd: 0.5,
  timeoutMs: 20_000,
  apiKey: false,
};
const parent = mkdtempSync(join(tmpdir(), 'benchmark-agent-'));
afterAll(() => rmSync(parent, { recursive: true, force: true }));

describe('running the agent', () => {
  it('runs read-only, without the settings of the person running it, within a budget', () => {
    const args = claudeArgs('Question?', options);
    expect(args.slice(0, 2)).toEqual(['--print', 'Question?']);
    expect(args.join(' ')).toContain('--tools Read,Grep,Glob');
    expect(args.join(' ')).toContain('--max-budget-usd 0.5');
    expect(args).toContain('--safe-mode');
  });

  it('leaves out API keys unless asked, so that Claude Code uses its own login', () => {
    const env = { PATH: '/bin', ANTHROPIC_API_KEY: 'sk-test', ANTHROPIC_AUTH_TOKEN: 'token' };
    expect(agentEnv(env, false)).toEqual({ PATH: '/bin' });
    expect(agentEnv(env, true)).toEqual(env);
  });

  it('reads the reply and the measurements of a run', () => {
    const workspace = join(parent, 'with');
    mkdirSync(join(workspace, 'domain-map'), { recursive: true });
    expect(runAgent('Question?', workspace, options)).toEqual({
      status: 'success',
      reply: 'It is booked there.\nANSWER: ledger-service',
      turns: 3,
      durationMs: 1000,
      costUsd: 0.01,
      inputTokens: 10,
      cacheCreationTokens: 100,
      cacheReadTokens: 1000,
      outputTokens: 50,
      servedModels: ['served-test-model'],
    });
  });

  it('records a run that gives no result as an agent error', () => {
    expect(readResult('not json', 5, 'Invalid API key')).toMatchObject({
      status: 'agent-error',
      reply: '',
      durationMs: 5,
      error: 'Invalid API key',
    });
    expect(
      readResult(JSON.stringify({ subtype: 'error_max_budget_usd', num_turns: 4 }), 5).status,
    ).toBe('error_max_budget_usd');
  });
});
