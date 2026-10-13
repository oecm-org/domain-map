import { model } from './data.ts';
import { buildContracts, type Operation } from './contractlogic-alt.ts';

export * from './contractlogic-alt.ts';

/** The contracts of the demo dataset; every contract prototype shows the same ones. */
export const contracts = buildContracts(model);

export function operation(key: string): Operation | undefined {
  return contracts.operations.get(key);
}

export function documentOf(operationOrId: Operation | string) {
  const id = typeof operationOrId === 'string' ? operationOrId : operationOrId.documentId;
  return contracts.documents.find((document) => document.id === id);
}

export function componentName(id: string | undefined): string {
  return id ? (model.components.get(id)?.name ?? id) : '';
}
