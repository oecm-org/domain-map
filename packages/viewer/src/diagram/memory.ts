import type { DatasetModel } from '@domain-map/core';

const memories = new WeakMap<DatasetModel, Map<string, unknown>>();

/**
 * Keeps something a diagram wants to find again after it is drawn anew, such as where its view
 * was or where its components stood, so that moving between pages can continue from there
 * instead of starting over. It lasts as long as the dataset is open.
 */
export function remember<T>(model: DatasetModel, key: string, value: T): void {
  let memory = memories.get(model);
  if (!memory) {
    memory = new Map();
    memories.set(model, memory);
  }
  memory.set(key, value);
}

export function recall<T>(model: DatasetModel, key: string): T | undefined {
  return memories.get(model)?.get(key) as T | undefined;
}
