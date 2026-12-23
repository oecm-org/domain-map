#!/usr/bin/env node
// Writes a synthetic OECM model as JSON.
// Usage: node packages/generator/src/main.ts --components 2000 --interactions 20000 [--seed 1]
//          [--domains <count>] --output <file>
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { generateModel } from './generate.ts';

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

const model = generateModel({
  components: Number(values.components),
  interactions: Number(values.interactions),
  seed: Number(values.seed),
  ...(values.domains !== undefined ? { domains: Number(values.domains) } : {}),
});
mkdirSync(dirname(values.output), { recursive: true });
writeFileSync(values.output, JSON.stringify(model));
process.stdout.write(
  `Wrote ${values.output}: ${Object.keys(model.components ?? {}).length} components, ${Object.keys(model.interactions ?? {}).length} interactions\n`,
);
