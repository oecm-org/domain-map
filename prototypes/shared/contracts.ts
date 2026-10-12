import { model } from './data.ts';
import {
  buildCatalog,
  fieldKey,
  type ContractDocument,
  type FieldOccurrence,
  type Operation,
  type Use,
} from './contractlogic.ts';

export type {
  Catalog,
  ContractDocument,
  Definition,
  Field,
  FieldOccurrence,
  Operation,
  OperationKind,
  Payload,
  UncoveredCall,
  Use,
} from './contractlogic.ts';
export { fieldKey } from './contractlogic.ts';

/** The contracts of the demo dataset; every contract prototype shows the same catalog. */
export const catalog = buildCatalog(model);

export const operations: Operation[] = [...catalog.operations.values()];

export function operation(key: string): Operation | undefined {
  return catalog.operations.get(key);
}

export function contractDocument(id: string): ContractDocument | undefined {
  return catalog.documents.find((document) => document.id === id);
}

export function componentName(id: string): string {
  return model.components.get(id)?.name ?? id;
}

export function flowName(id: string): string {
  return model.flows.get(id)?.name ?? id;
}

/** Operations nobody uses: no interaction in the dataset points at them. */
export const unused: Operation[] = operations.filter((item) => item.uses.length === 0);

/** What a use does, in a few words: "calls", "publishes to", "receives from", "downloads". */
export function roleText(use: Use): string {
  switch (use.role) {
    case 'calls':
      return 'calls';
    case 'sends':
      return 'publishes';
    case 'receives':
      return 'receives';
    case 'reads':
      return 'downloads';
  }
}

/** The CSS class of an operation's badge, by its verb. */
export function verbClass(operation: Pick<Operation, 'verb'>): string {
  return `verb verb-${operation.verb.toLowerCase()}`;
}

/** The documents in an order a reader can follow: by provider, then as in the dataset. */
export const documentsByProvider: { providerId: string; documents: ContractDocument[] }[] = (() => {
  const groups = new Map<string, ContractDocument[]>();
  for (const document of catalog.documents) {
    const providerId = document.providers[0] ?? document.documentedOn[0] ?? '';
    groups.set(providerId, [...(groups.get(providerId) ?? []), document]);
  }
  return [...groups].map(([providerId, documents]) => ({ providerId, documents }));
})();

/** A field name with every place it occurs, for "where is this field used". */
export interface FieldGroup {
  key: string;
  /** The spellings used, such as "walletId" and "wallet_id". */
  names: string[];
  occurrences: FieldOccurrence[];
  /** The distinct types the field has across contracts. */
  types: string[];
  /** In how many documents it occurs. */
  documents: number;
}

export function fieldGroup(key: string): FieldGroup | undefined {
  const occurrences = catalog.fields.get(key);
  if (!occurrences) return undefined;
  return {
    key,
    names: [...new Set(occurrences.map((item) => item.field.name))],
    occurrences,
    types: [...new Set(occurrences.map((item) => item.field.type))],
    documents: new Set(
      occurrences.map((item) => catalog.operations.get(item.operationKey)?.documentId),
    ).size,
  };
}

/** Field names that contain the text, the widest-spread first. */
export function searchFields(text: string, limit = 12): FieldGroup[] {
  const wanted = fieldKey(text);
  const keys = [...catalog.fields.keys()].filter((key) => !wanted || key.includes(wanted));
  return keys
    .flatMap((key) => fieldGroup(key) ?? [])
    .sort(
      (a, b) =>
        Number(b.key === wanted) - Number(a.key === wanted) ||
        b.documents - a.documents ||
        b.occurrences.length - a.occurrences.length ||
        a.key.localeCompare(b.key),
    )
    .slice(0, limit);
}

/** The operation a step of a flow uses, through its interaction. */
export function operationsOfInteraction(interactionId: string): Operation[] {
  return operations.filter((item) => item.uses.some((use) => use.interactionId === interactionId));
}
