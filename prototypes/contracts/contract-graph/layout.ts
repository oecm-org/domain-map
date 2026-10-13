import { model } from '../../shared/data.ts';
import { catalog, contractDocument, operations, type Operation } from '../../shared/contracts.ts';
import { layout, type ElkNode } from '../../shared/elk.ts';
import type { Point } from '../../shared/paths.ts';

export const NODE_WIDTH = 244;
const HEADER = 54;
const ROW = 26;
const DOCUMENT_ROW = 28;
const BOTTOM = 10;

/** A row inside a component: the name of a document it serves, or one of its operations. */
export type Row =
  | { type: 'document'; documentId: string; y: number }
  | { type: 'operation'; operation: Operation; y: number; side: 'west' | 'east' };

export interface GraphNode {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rows: Row[];
  /** Calls arrive here, yet the component documents no contract. */
  uncovered: boolean;
}

export type EdgeKind = 'call' | 'message' | 'file' | 'uncovered';

export interface GraphEdge {
  id: string;
  kind: EdgeKind;
  from: string;
  to: string;
  /** The operation the edge uses, or the interaction without a contract. */
  operationKey?: string;
  interactionId: string;
  points: Point[];
}

export interface GraphLayout {
  nodes: Map<string, GraphNode>;
  edges: GraphEdge[];
  width: number;
  height: number;
}

const portOf = (componentId: string, operationKey: string) => `${componentId}::${operationKey}`;
const inPort = (componentId: string) => `${componentId}::in`;
/** Each call without a contract gets its own port, so two calls between a pair stay apart. */
const callPort = (call: { to: string; interactionId: string }) =>
  `${call.to}::in::${call.interactionId}`;
const outPort = (componentId: string) => `${componentId}::out`;

/**
 * Components as boxes that list the operations they serve, laid out left to right: who uses
 * a contract on the left, who serves it on the right. Each use ends at its operation's row;
 * a call without a contract ends at the component itself.
 */
export async function layoutGraph(): Promise<GraphLayout> {
  const ids = new Set<string>();
  for (const item of operations) {
    for (const id of item.providers) ids.add(id);
    for (const use of item.uses) ids.add(use.user);
  }
  for (const call of catalog.uncovered) {
    ids.add(call.from);
    ids.add(call.to);
  }
  // Dataset order keeps the drawing stable.
  const componentIds = [...model.components.keys()].filter((id) => ids.has(id));

  const nodes = new Map<string, GraphNode>();
  for (const id of componentIds) {
    const rows: Row[] = [];
    let y = HEADER;
    const served = operations.filter((item) => item.providers.includes(id));
    const documentIds = [...new Set(served.map((item) => item.documentId))];
    for (const documentId of documentIds) {
      rows.push({ type: 'document', documentId, y });
      y += DOCUMENT_ROW;
      for (const item of served.filter((candidate) => candidate.documentId === documentId)) {
        rows.push({
          type: 'operation',
          operation: item,
          y,
          side: item.kind === 'receive' ? 'east' : 'west',
        });
        y += ROW;
      }
    }
    nodes.set(id, {
      id,
      x: 0,
      y: 0,
      width: NODE_WIDTH,
      height: rows.length > 0 ? y + BOTTOM : HEADER,
      rows,
      uncovered: served.length === 0 && catalog.uncovered.some((call) => call.to === id),
    });
  }

  const edges: Omit<GraphEdge, 'points'>[] = [];
  const elkEdges: { id: string; sources: string[]; targets: string[] }[] = [];
  for (const item of operations) {
    for (const use of item.uses) {
      if (!nodes.has(use.user) || !nodes.has(use.other)) continue;
      const id = `${use.interactionId}::${item.key}`;
      const kind: EdgeKind =
        item.kind === 'send' || item.kind === 'receive'
          ? 'message'
          : item.kind === 'file'
            ? 'file'
            : 'call';
      if (use.role === 'receives') {
        edges.push({
          id,
          kind,
          from: use.other,
          to: use.user,
          operationKey: item.key,
          interactionId: use.interactionId,
        });
        elkEdges.push({ id, sources: [portOf(use.other, item.key)], targets: [inPort(use.user)] });
      } else {
        edges.push({
          id,
          kind,
          from: use.user,
          to: use.other,
          operationKey: item.key,
          interactionId: use.interactionId,
        });
        elkEdges.push({ id, sources: [outPort(use.user)], targets: [portOf(use.other, item.key)] });
      }
    }
  }
  for (const call of catalog.uncovered) {
    const id = `uncovered::${call.interactionId}`;
    edges.push({
      id,
      kind: 'uncovered',
      from: call.from,
      to: call.to,
      interactionId: call.interactionId,
    });
    elkEdges.push({ id, sources: [outPort(call.from)], targets: [callPort(call)] });
  }

  const graph: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '34',
      'elk.spacing.edgeEdge': '7',
      'elk.spacing.edgeNode': '14',
      'elk.layered.spacing.nodeNodeBetweenLayers': '84',
      'elk.layered.spacing.edgeNodeBetweenLayers': '16',
      'elk.layered.spacing.edgeEdgeBetweenLayers': '7',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
      'elk.padding': '[top=40,left=40,bottom=40,right=40]',
    },
    children: [...nodes.values()].map((node) => ({
      id: node.id,
      width: node.width,
      height: node.height,
      layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
      ports: [
        {
          id: inPort(node.id),
          x: 0,
          y: HEADER / 2,
          width: 0,
          height: 0,
          layoutOptions: { 'elk.port.side': 'WEST' },
        },
        {
          id: outPort(node.id),
          x: node.width,
          y: HEADER / 2,
          width: 0,
          height: 0,
          layoutOptions: { 'elk.port.side': 'EAST' },
        },
        ...catalog.uncovered
          .filter((call) => call.to === node.id)
          .map((call, index, all) => ({
            id: callPort(call),
            x: 0,
            y: HEADER / 2 + (index - (all.length - 1) / 2) * 10,
            width: 0,
            height: 0,
            layoutOptions: { 'elk.port.side': 'WEST' },
          })),
        ...node.rows.flatMap((row) =>
          row.type === 'operation'
            ? [
                {
                  id: portOf(node.id, row.operation.key),
                  x: row.side === 'west' ? 0 : node.width,
                  y: row.y + ROW / 2,
                  width: 0,
                  height: 0,
                  layoutOptions: { 'elk.port.side': row.side === 'west' ? 'WEST' : 'EAST' },
                },
              ]
            : [],
        ),
      ],
    })),
    edges: elkEdges,
  };

  const result = await layout(graph);
  for (const child of result.children ?? []) {
    const node = nodes.get(child.id);
    if (!node) continue;
    node.x = child.x ?? 0;
    node.y = child.y ?? 0;
  }
  const laidEdges: GraphEdge[] = edges.map((edge) => {
    const section = result.edges?.find((item) => item.id === edge.id)?.sections?.[0];
    const points = section
      ? [section.startPoint, ...(section.bendPoints ?? []), section.endPoint]
      : [];
    return { ...edge, points };
  });
  return {
    nodes,
    edges: laidEdges,
    width: result.width ?? 0,
    height: result.height ?? 0,
  };
}

export const ROW_HEIGHT = ROW;
export const HEADER_HEIGHT = HEADER;
export const DOCUMENT_ROW_HEIGHT = DOCUMENT_ROW;

/** The documents a component serves, for its rows. */
export function documentName(id: string): string {
  return contractDocument(id)?.name ?? id;
}
