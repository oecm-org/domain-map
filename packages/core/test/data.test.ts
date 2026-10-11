import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildModel,
  compareStructures,
  entityStructures,
  entityUsage,
  hasDifferences,
  validateText,
} from '../src/index.ts';

const demoPath = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'examples',
  'demo',
  'wallet.dataset.yaml',
);
const dataset = validateText(readFileSync(demoPath, 'utf8')).dataset;
if (!dataset) throw new Error('the demo dataset must be valid');
const model = buildModel(dataset);

describe('data structures', () => {
  it('lists the structure of an entity in every snapshot', () => {
    expect(entityStructures(model, 'transfers-table').map((item) => item.snapshot.id)).toEqual([
      'wallet-store-migrations',
      'wallet-store-production-export',
    ]);
  });

  it('shows where the expected and the captured structure differ', () => {
    const [migrations, exported] = entityStructures(model, 'balances-table');
    if (!migrations || !exported) throw new Error('missing structures');
    const difference = compareStructures(migrations.structure, exported.structure);
    expect(difference.fieldsOnlyInFirst).toEqual(['version']);
    expect(difference.fieldsOnlyInSecond).toEqual([]);

    const [expected, captured] = entityStructures(model, 'transfers-table');
    if (!expected || !captured) throw new Error('missing structures');
    const transfers = compareStructures(expected.structure, captured.structure);
    expect(transfers.indexesOnlyInSecond).toEqual(['transfers_recent']);
    expect(transfers.keysOnlyInFirst).toEqual([
      'foreign (from_wallet_id) → wallets-table (wallet_id)',
      'foreign (to_wallet_id) → wallets-table (wallet_id)',
    ]);

    const [walletsExpected, walletsCaptured] = entityStructures(model, 'wallets-table');
    if (!walletsExpected || !walletsCaptured) throw new Error('missing structures');
    expect(
      hasDifferences(compareStructures(walletsExpected.structure, walletsCaptured.structure)),
    ).toBe(false);
  });

  it('finds the interactions that use an entity', () => {
    expect(
      entityUsage(model, 'journal-entries-table').map(
        ({ interaction, mode }) => `${interaction.id}:${mode}`,
      ),
    ).toEqual(['ledger-writes-journal:write', 'reconciliation-reads-journal:read']);
  });
});
