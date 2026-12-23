import type { ContractOperation } from '@domain-map/core';

/** The kinds of place an operation has: a path, a procedure or a channel. */
export type PathFamily = 'http' | 'graphql' | 'rpc' | 'events';

/** A step down the tree of places: a segment, or several when they hold nothing else. */
export interface PathNode {
  /** "<family>:<prefix>", stable in addresses. */
  key: string;
  /** The place from the root down to here, written as its family writes it. */
  prefix: string;
  /** What the row shows: its segment, or the segments it joins. */
  label: string;
  children: PathNode[];
  /** The operations whose place ends here. */
  operations: ContractOperation[];
  /** How many operations are here and below. */
  count: number;
}

export interface PathTree {
  family: PathFamily;
  title: string;
  root: PathNode;
}

const FAMILY: Record<PathFamily, { title: string; join: (segments: readonly string[]) => string }> =
  {
    http: { title: 'HTTP paths', join: (segments) => `/${segments.join('/')}` },
    graphql: { title: 'GraphQL fields', join: (segments) => segments.join('.') },
    rpc: { title: 'gRPC methods', join: (segments) => segments.join('.') },
    events: { title: 'Channels', join: (segments) => segments.join('/') },
  };

/** Where an operation is, as a family and segments; none for a file format. */
export function placeSegments(
  operation: ContractOperation,
): { family: PathFamily; segments: string[] } | undefined {
  switch (operation.kind) {
    case 'http':
      return operation.path === undefined
        ? undefined
        : { family: 'http', segments: operation.path.split('/').filter(Boolean) };
    case 'graphql':
    case 'rpc': {
      const service = (operation.service ?? '').split('.').filter(Boolean);
      return { family: operation.kind, segments: [...service, operation.name] };
    }
    case 'send':
    case 'receive': {
      const place = operation.address ?? operation.channel;
      return place === undefined
        ? undefined
        : { family: 'events', segments: place.split(/[./]/).filter(Boolean) };
    }
    case 'file':
      return undefined;
  }
}

/**
 * The places of every operation as trees, one for paths, one for GraphQL fields, one for
 * procedures and one for channels: a node for each segment, and a chain of segments that holds nothing else joined into
 * one, so that "/v1/orders/{id}" reads as "v1/orders" then "{id}"; the branches of a node in
 * alphabetical order, as in a tree of files. Families without operations are left out.
 */
export function pathTrees(operations: readonly ContractOperation[]): PathTree[] {
  const trees: PathTree[] = [];
  for (const family of ['http', 'graphql', 'rpc', 'events'] as const) {
    const { title, join } = FAMILY[family];
    const root: PathNode = {
      key: `${family}:`,
      prefix: family === 'http' ? '/' : '',
      label: title,
      children: [],
      operations: [],
      count: 0,
    };
    for (const operation of operations) {
      const place = placeSegments(operation);
      if (place?.family !== family) continue;
      let node = root;
      node.count += 1;
      place.segments.forEach((segment, index) => {
        const prefix = join(place.segments.slice(0, index + 1));
        let child = node.children.find((item) => item.prefix === prefix);
        if (!child) {
          child = {
            key: `${family}:${prefix}`,
            prefix,
            label: segment,
            children: [],
            operations: [],
            count: 0,
          };
          node.children.push(child);
        }
        child.count += 1;
        node = child;
      });
      node.operations.push(operation);
    }
    if (root.count === 0) continue;
    root.children = root.children
      .map((child) => compact(child, family === 'http' || family === 'events' ? '/' : '.'))
      .sort((a, b) => a.label.localeCompare(b.label));
    trees.push({ family, title, root });
  }
  return trees;
}

/** Joins a node with its only child while it holds no operation of its own. */
function compact(node: PathNode, separator: string): PathNode {
  let current = node;
  while (current.operations.length === 0 && current.children.length === 1) {
    const [only] = current.children;
    if (!only) break;
    current = { ...only, label: `${current.label}${separator}${only.label}` };
  }
  return {
    ...current,
    children: current.children
      .map((child) => compact(child, separator))
      .sort((a, b) => a.label.localeCompare(b.label)),
  };
}

/** A node and everything below it, by key. */
export function findPathNode(trees: readonly PathTree[], key: string): PathNode | undefined {
  const walk = (node: PathNode): PathNode | undefined => {
    if (node.key === key) return node;
    for (const child of node.children) {
      const found = walk(child);
      if (found) return found;
    }
    return undefined;
  };
  for (const tree of trees) {
    const found = walk(tree.root);
    if (found) return found;
  }
  return undefined;
}

/** The operations of a node and of every node below it, in tree order. */
export function operationsUnder(node: PathNode): ContractOperation[] {
  return [...node.operations, ...node.children.flatMap(operationsUnder)];
}

/** The keys of the nodes from the root down to the one with an operation, or a key. */
export function pathTo(trees: readonly PathTree[], wanted: (node: PathNode) => boolean): string[] {
  const walk = (node: PathNode, trail: string[]): string[] | undefined => {
    const here = [...trail, node.key];
    if (wanted(node)) return here;
    for (const child of node.children) {
      const found = walk(child, here);
      if (found) return found;
    }
    return undefined;
  };
  for (const tree of trees) {
    const found = walk(tree.root, []);
    if (found) return found;
  }
  return [];
}
