import { describe, expect, it } from 'vitest';
import { buildModel, componentLogs, validateDataset, type Dataset } from '../src/index.ts';

const dataset: Dataset = {
  specVersion: '0.9',
  dataset: { id: 'logs', name: 'Logs' },
  environments: [
    { id: 'production', name: 'Production' },
    { id: 'staging', name: 'Staging' },
    { id: 'test', name: 'Test' },
  ],
  components: [
    { id: 'wallet-service', name: 'Wallet service', kind: 'service' },
    { id: 'transfer-service', name: 'Transfer service', kind: 'service' },
    { id: 'ledger-job', name: 'Ledger job', kind: 'job' },
  ],
  logSources: [
    {
      id: 'wallet-logs',
      system: 'elasticsearch',
      kind: 'data-stream',
      field: 'service.name',
      writers: [
        { componentId: 'wallet-service', value: 'wallet-service' },
        { componentId: 'transfer-service', value: 'transfer-service' },
      ],
      names: [
        { name: 'logs-wallet-production', environmentIds: ['production'] },
        { name: 'logs-wallet-nonprod', exceptEnvironmentIds: ['production'] },
      ],
    },
    {
      id: 'ledger-logs',
      system: 'cloudwatch',
      kind: 'log-group',
      writers: [{ componentId: 'ledger-job' }],
      names: [{ name: '/jobs/ledger', environmentIds: ['production'] }],
    },
  ],
};

const codes = (value: Dataset) => validateDataset(value).diagnostics.map((item) => item.code);

describe('log sources', () => {
  it('are valid in format 0.9', () => {
    expect(
      validateDataset(dataset).diagnostics.filter((item) => item.severity === 'error'),
    ).toEqual([]);
  });

  it('name components and environments that exist', () => {
    const broken = structuredClone(dataset);
    broken.logSources![0]!.writers[0]!.componentId = 'missing-service';
    broken.logSources![0]!.names[0]!.environmentIds = ['qa'];
    expect(codes(broken).filter((code) => code === 'unknown-reference')).toHaveLength(2);
  });

  it('name each writer once and say where a name is in one way', () => {
    const broken = structuredClone(dataset);
    broken.logSources![0]!.writers.push({ componentId: 'wallet-service', value: 'again' });
    broken.logSources![0]!.names[0]!.exceptEnvironmentIds = ['test'];
    expect(codes(broken)).toEqual(
      expect.arrayContaining(['duplicate-entry', 'conflicting-environments']),
    );
  });

  it('tell a component where its logs are, with its filter and who else writes there', () => {
    const model = buildModel(dataset);
    expect(componentLogs(model, 'wallet-service')).toEqual([
      {
        source: dataset.logSources![0],
        names: dataset.logSources![0]!.names,
        filter: 'service.name: wallet-service',
        sharedWith: ['transfer-service'],
      },
    ]);
    expect(componentLogs(model, 'ledger-job')[0]).not.toHaveProperty('filter');
  });

  it('give the names of the environment chosen, and leave out sources without one', () => {
    const model = buildModel(dataset);
    expect(componentLogs(model, 'wallet-service', 'staging')[0]?.names).toEqual([
      { name: 'logs-wallet-nonprod', exceptEnvironmentIds: ['production'] },
    ]);
    expect(componentLogs(model, 'ledger-job', 'staging')).toEqual([]);
  });
});
