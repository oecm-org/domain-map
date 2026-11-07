#!/usr/bin/env node
// Stands in for Claude Code in the tests: answers from whether the workspace holds the dataset.
import { existsSync } from 'node:fs';

if (process.argv.includes('--version')) {
  process.stdout.write('0.0.0 (fake)\n');
  process.exit(0);
}
const withDataset = existsSync('domain-map');
process.stdout.write(
  JSON.stringify({
    type: 'result',
    subtype: 'success',
    is_error: false,
    num_turns: withDataset ? 3 : 9,
    duration_ms: withDataset ? 1000 : 4000,
    total_cost_usd: withDataset ? 0.01 : 0.04,
    modelUsage: { 'served-test-model': { costUSD: 0.01 } },
    usage: {
      input_tokens: 10,
      cache_creation_input_tokens: 100,
      cache_read_input_tokens: 1000,
      output_tokens: 50,
    },
    result: withDataset
      ? 'It is booked there.\nANSWER: ledger-service'
      : 'ANSWER: reconciliation-job',
  }) + '\n',
);
