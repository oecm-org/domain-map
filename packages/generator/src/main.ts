#!/usr/bin/env node
// Writes a synthetic dataset as JSON.
// Usage: node packages/generator/src/main.ts --components 2000 --interactions 20000 [--seed 1]
//          [--domains <count>] --output <file>
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { generateDataset } from './generate.ts';

const { values } = parseArgs({
  options: {
    components: { type: 'string', default: '300' },
    interactions: { type: 'string', default: '3000' },
    seed: { type: 'string', default: '1' },
    domains: { type: 'string' },
    output: { type: 'string' },
  },
});

if (values.output === undefined) {
  process.stderr.write('generator: --output <file> is required\n');
  process.exit(2);
}

const dataset = generateDataset({
  components: Number(values.components),
  interactions: Number(values.interactions),
  seed: Number(values.seed),
  ...(values.domains !== undefined ? { domains: Number(values.domains) } : {}),
});
mkdirSync(dirname(values.output), { recursive: true });
writeFileSync(values.output, JSON.stringify(dataset));
process.stdout.write(
  `Wrote ${values.output}: ${dataset.components?.length} components, ${dataset.interactions?.length} interactions\n`,
);
