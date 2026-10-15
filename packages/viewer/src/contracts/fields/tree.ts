import {
  contractFieldKey as fieldKey,
  contractPayloads as payloadsOf,
  type ContractDefinition as Definition,
  type ContractDocumentFacts as ContractDocument,
  type ContractField as Field,
  type ContractOperation as Operation,
  type ContractPayload as Payload,
} from '@domain-map/core';
import type { ContractScope } from '../scope.ts';

export type Node =
  | { kind: 'document'; document: ContractDocument }
  | { kind: 'operation'; operation: Operation }
  | { kind: 'payload'; operation: Operation; place: string; payload?: Payload; fields: Field[] }
  | { kind: 'definition'; definition: Definition }
  | {
      kind: 'field';
      field: Field;
      path: string[];
      documentId: string;
      operation?: Operation;
      place?: string;
      definition?: Definition;
    };

export interface Item {
  key: string;
  parent?: string;
  level: number;
  node: Node;
  children: string[];
}

export interface TreeIndex {
  items: Map<string, Item>;
  /** Documents, then their operations, payloads and fields. */
  contractRoots: string[];
  /** Documents, then their named definitions and fields. */
  definitionRoots: string[];
}

/** The tree key of a field where an operation uses it. */
export function fieldItemKey(operationKey: string, place: string, path: readonly string[]) {
  return `f:${operationKey}|${place}|${path.join('/')}`;
}

const trees = new WeakMap<ContractScope, TreeIndex>();

/** Every payload of every contract as one tree, by contract and by definition. */
export function treeOf(contracts: ContractScope): TreeIndex {
  let tree = trees.get(contracts);
  if (!tree) {
    tree = buildTree(contracts);
    trees.set(contracts, tree);
  }
  return tree;
}

function buildTree(contracts: ContractScope): TreeIndex {
  const items = new Map<string, Item>();
  const add = (key: string, node: Node, parent?: Item): Item => {
    const item: Item = {
      key,
      level: parent ? parent.level + 1 : 1,
      node,
      children: [],
      ...(parent ? { parent: parent.key } : {}),
    };
    items.set(key, item);
    parent?.children.push(key);
    return item;
  };
  const addFields = (
    parent: Item,
    fields: readonly Field[],
    path: string[],
    keyOf: (path: string[]) => string,
    context: Omit<Extract<Node, { kind: 'field' }>, 'kind' | 'field' | 'path'>,
  ) => {
    for (const field of fields) {
      const fieldPath = [...path, field.name];
      const item = add(
        keyOf(fieldPath),
        { kind: 'field', field, path: fieldPath, ...context },
        parent,
      );
      if (!field.circular) addFields(item, field.children, fieldPath, keyOf, context);
    }
  };

  const contractRoots: string[] = [];
  const definitionRoots: string[] = [];
  for (const document of contracts.documents) {
    const root = add(`d:${document.id}`, { kind: 'document', document });
    contractRoots.push(root.key);
    for (const operation of document.operations) {
      const opItem = add(`o:${operation.key}`, { kind: 'operation', operation }, root);
      for (const { place, payload, fields } of payloadsOf(operation)) {
        const payloadItem = add(
          `p:${operation.key}|${place}`,
          {
            kind: 'payload',
            operation,
            place,
            fields,
            ...(payload ? { payload } : {}),
          },
          opItem,
        );
        addFields(payloadItem, fields, [], (path) => fieldItemKey(operation.key, place, path), {
          documentId: document.id,
          operation,
          place,
        });
      }
    }
    if (document.definitions.length > 0) {
      const defRoot = add(`dd:${document.id}`, { kind: 'document', document });
      definitionRoots.push(defRoot.key);
      for (const definition of document.definitions) {
        const defItem = add(`def:${definition.key}`, { kind: 'definition', definition }, defRoot);
        addFields(
          defItem,
          definition.fields,
          [],
          (path) => `df:${definition.key}|${path.join('/')}`,
          {
            documentId: document.id,
            definition,
          },
        );
      }
    }
  }
  return { items, contractRoots, definitionRoots };
}

/** The keys of every item that matches a search, with all their ancestors. */
export function matching(index: TreeIndex, roots: readonly string[], query: string) {
  const needle = fieldKey(query.trim());
  const hits = new Set<string>();
  const open = new Set<string>();
  if (!needle) return { hits, open };
  const visit = (key: string): boolean => {
    const item = index.items.get(key);
    if (!item) return false;
    const node = item.node;
    const self =
      (node.kind === 'field' && fieldKey(node.field.name).includes(needle)) ||
      (node.kind === 'definition' && fieldKey(node.definition.name).includes(needle));
    let below = false;
    for (const child of item.children) below = visit(child) || below;
    if (self) hits.add(key);
    if (below) open.add(key);
    return self || below;
  };
  for (const root of roots) visit(root);
  return { hits, open };
}

/** The ancestors of an item, the root first. */
export function ancestors(index: TreeIndex, key: string): string[] {
  const result: string[] = [];
  let current = index.items.get(key)?.parent;
  while (current) {
    result.unshift(current);
    current = index.items.get(current)?.parent;
  }
  return result;
}
