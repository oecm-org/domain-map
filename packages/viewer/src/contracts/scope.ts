import {
  componentFits,
  describeContracts,
  filtersInteractions,
  interactionTouches,
  type ContractDocumentFacts,
  type ContractFacts,
  type ContractFieldName,
  type ContractOperation,
  type ContractUse,
  type DatasetModel,
  type FilterContext,
} from '@domain-map/core';
import { createContext, useContext } from 'react';
import { useModel } from '../app/dataset.tsx';
import { hasActiveFilter } from '../app/filters.ts';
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

const filtered = new WeakMap<FilterContext, ContractScope>();

/**
 * The contract scope narrowed by the filters. A use counts when its interaction fits the
 * environment, protocol and evidence criteria and the user or the provider fits the domain,
 * kind and technology criteria. The lists hold the documents with such a use, and those whose
 * providers fit when the filter says nothing about interactions; an operation without a use that
 * counts is unused. The lookups answer for every document and operation, with only the uses
 * that count. Without a filter it is the whole scope.
 */
export function filteredContractScope(context: FilterContext): ContractScope {
  const whole = contractScope(context.model);
  if (!hasActiveFilter(context.filter)) return whole;
  const known = filtered.get(context);
  if (known) return known;
  const { model } = context;
  const touches = (interactionId: string, componentIds: readonly string[]) => {
    const interaction = model.interactions.get(interactionId);
    return interaction !== undefined && interactionTouches(interaction, componentIds, context);
  };
  const counts = (use: ContractUse) => touches(use.interactionId, [use.user, use.provider]);

  const every = new Map<string, ContractOperation>();
  for (const [key, item] of whole.operations) {
    const uses = item.uses.filter(counts);
    every.set(key, uses.length === item.uses.length ? item : { ...item, uses });
  }
  const narrowed = (item: ContractDocumentFacts): ContractDocumentFacts => {
    const own = item.operations.map((operation) => every.get(operation.key) ?? operation);
    return own.every((operation, index) => operation === item.operations[index])
      ? item
      : { ...item, operations: own };
  };
  const byId = new Map(whole.documents.map((item) => [item.id, narrowed(item)]));
  const interactionsOnly = filtersInteractions(context.filter);
  const shown = (item: ContractDocumentFacts) =>
    item.operations.some((operation) => operation.uses.length > 0) ||
    (!interactionsOnly &&
      [...item.providers, ...item.documentedOn].some((id) => componentFits(id, context)));
  const documents = [...byId.values()].filter(shown);
  const kept = new Set(documents.map((item) => item.id));
  const operations = new KeptOperations(
    documents.flatMap((item) => item.operations.map((operation) => [operation.key, operation])),
    every,
  );
  const fields = whole.fields.flatMap((name): ContractFieldName[] => {
    const uses = name.uses.filter((use) => kept.has(use.documentId));
    if (uses.length === 0) return [];
    if (uses.length === name.uses.length) return [name];
    return [
      {
        ...name,
        uses,
        documents: name.documents.filter((id) => kept.has(id)),
        types: [...new Set(uses.map((use) => use.field.type))],
      },
    ];
  });
  const ends = (interactionId: string) => {
    const interaction = model.interactions.get(interactionId);
    return interaction ? [interaction.sourceId, interaction.targetId] : [];
  };

  const scope: ContractScope = {
    ...whole,
    documents,
    operations,
    gaps: whole.gaps.filter((gap) => touches(gap.interactionId, [gap.from, gap.to])),
    dataAccess: whole.dataAccess.filter((id) => touches(id, ends(id))),
    // Under a filter, an operation nobody uses is one without a use that counts.
    unused: documents.flatMap((item) =>
      item.operations.filter((operation) => operation.uses.length === 0),
    ),
    fields,
    byInteraction: new Map(
      [...whole.byInteraction].filter(([interactionId]) =>
        touches(interactionId, ends(interactionId)),
      ),
    ),
    document: (id) => byId.get(id),
    documentOf: (operation) => byId.get(operation.documentId),
  };
  filtered.set(context, scope);
  return scope;
}

/**
 * The operations of the documents the filters leave, for counting and listing, which also
 * answers for the operations of the other documents, so that a page about one of them still
 * finds it.
 */
class KeptOperations extends Map<string, ContractOperation> {
  readonly #all: ReadonlyMap<string, ContractOperation>;

  constructor(
    kept: Iterable<readonly [string, ContractOperation]>,
    all: ReadonlyMap<string, ContractOperation>,
  ) {
    super(kept);
    this.#all = all;
  }

  override get(key: string): ContractOperation | undefined {
    return super.get(key) ?? this.#all.get(key);
  }
}

/** How many documents the filters leave, for the page to say. */
export function hiddenDocuments(context: FilterContext): { shown: number; total: number } {
  return {
    shown: filteredContractScope(context).documents.length,
    total: contractScope(context.model).documents.length,
  };
}

const ContractFilterContext = createContext<FilterContext | undefined>(undefined);

/**
 * Gives the contract views of a page the filters they apply. The scope itself is worked out
 * only when a view asks for it, so that the plain text view never pays for it.
 */
export const ContractFilterProvider = ContractFilterContext.Provider;

/**
 * The contract facts the views show: on the contract pages narrowed by the filters the page
 * provides, elsewhere (the operation card beside a flow step) the whole scope.
 */
export function useContracts(): ContractScope {
  const context = useContext(ContractFilterContext);
  const { model } = useModel();
  return context ? filteredContractScope(context) : contractScope(model);
}
