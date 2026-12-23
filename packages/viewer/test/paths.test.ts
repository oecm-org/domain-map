import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildModel, describeContracts, validateText } from '@domain-map/core';
import { describe, expect, it } from 'vitest';
import {
  findPathNode,
  operationsUnder,
  pathTo,
  pathTrees,
  type PathNode,
} from '../src/contracts/reference/paths.ts';

const demo = validateText(
  readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.oecm.yaml'),
    'utf8',
  ),
).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const contracts = describeContracts(buildModel(demo));
const trees = pathTrees([...contracts.operations.values()]);
const labels = (node: PathNode): string[] => node.children.map((child) => child.label);

describe('the places of the operations', () => {
  it('make a tree of paths, one of fields, one of procedures and one of channels', () => {
    expect(trees.map((tree) => tree.title)).toEqual([
      'HTTP paths',
      'GraphQL fields',
      'gRPC methods',
      'Channels',
    ]);
    const http = trees[0]?.root;
    expect(http?.count).toBe(
      [...contracts.operations.values()].filter(
        (item) => item.kind === 'http' && item.path !== undefined,
      ).length,
    );
    expect(labels(http as PathNode)).toContain('quotes');
  });

  it('join a chain of segments that holds nothing else', () => {
    const rpc = trees.find((tree) => tree.family === 'rpc')?.root as PathNode;
    // The procedures of one service under one node, the package and the service joined.
    expect(rpc.children).toHaveLength(1);
    expect(rpc.children[0]?.label).toMatch(/WalletFunds$/);
    // In alphabetical order, as in a tree of files.
    expect(labels(rpc.children[0] as PathNode)).toEqual([
      'ApplyBalanceChange',
      'ReleaseFunds',
      'ReserveFunds',
    ]);
  });

  it('find a node, everything under it, and the way down to an operation', () => {
    const quotes = findPathNode(trees, 'http:/quotes') as PathNode;
    // Everything under /quotes, from every document that has it: the public API's and the
    // exchange quote service's.
    const under = operationsUnder(quotes);
    expect(under.map((item) => item.name)).toEqual(['createQuote', 'issueQuote', 'confirmQuote']);
    expect(new Set(under.map((item) => item.documentId)).size).toBe(2);
    const confirm = under[2];
    const trail = pathTo(trees, (node) => node.operations.some((item) => item === confirm));
    expect(trail[0]).toBe('http:');
    expect(trail.at(-1)).toBe('http:/quotes/{quoteId}/confirmation');
  });
});
