import { describe, expect, it } from 'vitest';
import { validateModel } from '../../core/src/index.ts';
import { generateDataset, generateModel } from '../src/generate.ts';

describe('generateDataset', () => {
  it('produces a valid model of about the requested size', () => {
    const options = { components: 300, interactions: 3000, seed: 7 };
    const dataset = generateDataset(options);
    const result = validateModel(generateModel(options));
    expect(result.diagnostics.filter((item) => item.severity === 'error')).toEqual([]);
    expect(dataset.components?.length).toBeGreaterThanOrEqual(300);
    expect(dataset.interactions?.length).toBeGreaterThan(2900);
  });

  it('documents most services, and leaves some calls without a contract', () => {
    const dataset = generateDataset({ components: 300, interactions: 3000, seed: 7 });
    const documents = new Map(dataset.documents?.map((document) => [document.id, document]));
    expect(documents.size).toBeGreaterThan(50);
    const http = dataset.interactions?.filter((item) => item.protocol === 'http') ?? [];
    const described = http.filter((item) => item.targets?.length);
    expect(described.length).toBeGreaterThan(http.length / 2);
    expect(described.length).toBeLessThan(http.length);
    for (const interaction of described) {
      const [target] = interaction.targets ?? [];
      expect(documents.get(target?.documentId ?? '')?.content).toContain(
        `"operationId":"${target?.operationId}"`,
      );
    }
  });

  it('is deterministic for a seed', () => {
    const first = generateDataset({ components: 50, interactions: 200, seed: 1 });
    const second = generateDataset({ components: 50, interactions: 200, seed: 1 });
    const other = generateDataset({ components: 50, interactions: 200, seed: 2 });
    expect(second).toEqual(first);
    expect(other).not.toEqual(first);
  });
});
