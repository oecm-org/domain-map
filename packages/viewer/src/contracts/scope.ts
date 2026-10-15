import {
  describeContracts,
  type ContractDocumentFacts,
  type ContractFacts,
  type ContractOperation,
  type DatasetModel,
} from '@domain-map/core';
import { useModel } from '../app/dataset.tsx';
import { domainSlot } from '../diagram/colors.ts';

/** The contract facts of a model with lookups the contract views share. */
export interface ContractScope extends ContractFacts {
  model: DatasetModel;
  document(id: string): ContractDocumentFacts | undefined;
  documentOf(operation: ContractOperation): ContractDocumentFacts | undefined;
  componentName(id: string | undefined): string;
  /** The domain color slot of a component (0 without a domain). */
  slotOf(componentId: string): number;
}

const scopes = new WeakMap<DatasetModel, ContractScope>();

export function contractScope(model: DatasetModel): ContractScope {
  const known = scopes.get(model);
  if (known) return known;
  const facts = describeContracts(model);
  const byId = new Map(facts.documents.map((document) => [document.id, document]));
  const scope: ContractScope = {
    ...facts,
    model,
    document: (id) => byId.get(id),
    documentOf: (operation) => byId.get(operation.documentId),
    componentName: (id) => (id ? (model.components.get(id)?.name ?? id) : ''),
    slotOf: (id) => domainSlot(model, model.components.get(id)?.domainId),
  };
  scopes.set(model, scope);
  return scope;
}

export function useContracts(): ContractScope {
  const { model } = useModel();
  return contractScope(model);
}
