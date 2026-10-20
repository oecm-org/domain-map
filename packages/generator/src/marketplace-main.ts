#!/usr/bin/env node
// Writes the marketplace demo dataset, which the viewer offers among its demos.
// Usage: node packages/generator/src/marketplace-main.ts [--output <file>]
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { marketplaceText } from './marketplace.ts';

const { values } = parseArgs({
  options: {
    output: {
      type: 'string',
      default: join(
        import.meta.dirname,
        '..',
        '..',
        '..',
        'examples',
        'marketplace',
        'marketplace.dataset.yaml',
      ),
    },
  },
});
mkdirSync(dirname(values.output), { recursive: true });
writeFileSync(values.output, marketplaceText());
process.stdout.write(`Wrote ${values.output}\n`);
