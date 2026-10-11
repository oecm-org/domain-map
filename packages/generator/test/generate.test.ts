import { describe, expect, it } from 'vitest';
import { validateDataset } from '../../core/src/index.ts';
import { generateDataset } from '../src/generate.ts';

describe('generateDataset', () => {
  it('produces a valid dataset of about the requested size', () => {
    const dataset = generateDataset({ components: 300, interactions: 3000, seed: 7 });
    const result = validateDataset(dataset);
    expect(result.diagnostics.filter((item) => item.severity === 'error')).toEqual([]);
    expect(dataset.components?.length).toBeGreaterThanOrEqual(300);
    expect(dataset.interactions?.length).toBeGreaterThan(2900);
  });

  it('is deterministic for a seed', () => {
    const first = generateDataset({ components: 50, interactions: 200, seed: 1 });
    const second = generateDataset({ components: 50, interactions: 200, seed: 1 });
    const other = generateDataset({ components: 50, interactions: 200, seed: 2 });
    expect(second).toEqual(first);
    expect(other).not.toEqual(first);
  });
});
