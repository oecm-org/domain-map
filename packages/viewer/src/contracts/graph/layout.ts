import type {
  ContractDocumentFacts as ContractDocument,
  ContractFamily as Family,
  ContractUse as Use,
} from '@domain-map/core';
import type { ElkExtendedEdge, ElkLayout, ElkNode } from '../../diagram/elk.ts';
import type { Point } from '../../diagram/paths.ts';
import type { ContractSelection } from '../renderer.ts';
import type { ContractScope } from '../scope.ts';

export const COMPONENT = { width: 196, height: 58 };
export const DOCUMENT = { width: 268, header: 54, row: 28, bottom: 8 };

/** A caller, sender, receiver or reader of one operation; one line however often it is used. */
export interface UseEdge {
  id: string;
  user: string;
  operationKey: string;
  documentId: string;
  /** "in" ends at the operation; "out" leaves it, for messages a consumer receives. */
  direction: 'in' | 'out';
  uses: Use[];
}

/** A document offered by a component, or carried by a channel. */
export interface OfferEdge {
  id: string;
  documentId: string;
  provider: string;
  environments: string[];
}

/** Interactions from one component to another that no document describes. */
export interface GapEdge {
  id: string;
  from: string;
  to: string;
  uses: Use[];
}

export interface Graph {
  components: string[];
  documents: ContractDocument[];
  uses: UseEdge[];
  offers: OfferEdge[];
  gaps: GapEdge[];
}

export type Show = 'all' | Family;

const GAP_FAMILY: Record<string, Family> = {
  graphql: 'GraphQL',
  grpc: 'gRPC',
  http: 'HTTP API',
  sftp: 'File format',
};

/** The graph for one family of documents, or for all of them. */
export function graphFor(contracts: ContractScope, show: Show): Graph {
  const documents = contracts.documents.filter(
    (document) => document.operations.length > 0 && (show === 'all' || document.family === show),
  );
  const uses = new Map<string, UseEdge>();
  const offers = new Map<string, OfferEdge>();
  for (const document of documents) {
    for (const operation of document.operations) {
      for (const use of operation.uses) {
        const direction = operation.kind === 'receive' ? 'out' : 'in';
        const id = `u:${use.user}:${operation.key}`;
        const edge = uses.get(id) ?? {
          id,
          user: use.user,
          operationKey: operation.key,
          documentId: document.id,
          direction,
          uses: [],
        };
        edge.uses.push(use);
        uses.set(id, edge);
      }
      for (const provider of operation.providers) {
        const id = `o:${document.id}:${provider}`;
        const edge = offers.get(id) ?? {
          id,
          documentId: document.id,
          provider,
          environments: [],
        };
        for (const use of operation.uses.filter((item) => item.provider === provider)) {
          for (const name of use.environments)
            if (!edge.environments.includes(name)) edge.environments.push(name);
        }
        offers.set(id, edge);
      }
    }
  }
  // An environment is worth naming only where the providers of one document differ.
  for (const document of documents) {
    const own = [...offers.values()].filter((edge) => edge.documentId === document.id);
    if (own.length < 2) for (const edge of own) edge.environments = [];
  }
  const gaps = new Map<string, GapEdge>();
  for (const gap of contracts.gaps) {
    if (show !== 'all' && GAP_FAMILY[gap.protocol] !== show) continue;
    const id = `g:${gap.from}:${gap.to}`;
    const edge = gaps.get(id) ?? { id, from: gap.from, to: gap.to, uses: [] };
    edge.uses.push(gap);
    gaps.set(id, edge);
  }
  const components = new Set<string>();
  for (const edge of uses.values()) components.add(edge.user);
  for (const edge of offers.values()) components.add(edge.provider);
  for (const edge of gaps.values()) {
    components.add(edge.from);
    components.add(edge.to);
  }
  return {
    components: [...components],
    documents,
    uses: [...uses.values()],
    offers: [...offers.values()],
    gaps: [...gaps.values()],
  };
}

/** Beyond either, the graph is drawn around the selection only, which keeps the layout fast. */
export const GRAPH_LIMIT = { documents: 40, lines: 400 };

export function tooLarge(graph: Graph): boolean {
  return (
    graph.documents.length > GRAPH_LIMIT.documents ||
    graph.uses.length + graph.offers.length + graph.gaps.length > GRAPH_LIMIT.lines
  );
}

/**
 * What a partial graph is drawn around: the document of a selected document or operation
 * ("doc:<id>"), a selected component, or the caller of an interaction without a contract
 * ("component:<id>").
 */
export function anchorOf(
  contracts: ContractScope,
  selection: ContractSelection | undefined,
): string | undefined {
  switch (selection?.type) {
    case 'document':
      return `doc:${selection.id}`;
    case 'operation': {
      const operation = contracts.operations.get(selection.key);
      return operation ? `doc:${operation.documentId}` : undefined;
    }
    case 'component':
      return `component:${selection.id}`;
    case 'gap': {
      const gap = contracts.gaps.find((item) => item.interactionId === selection.id);
      return gap ? `component:${gap.from}` : undefined;
    }
    default:
      return undefined;
  }
}

/**
 * The part of a graph around an anchor: one document with its users and providers, or what one
 * component uses, offers and calls without a contract, with the callers of what it offers.
 */
export function graphAround(graph: Graph, anchor: string): Graph {
  const split = anchor.indexOf(':');
  const id = anchor.slice(split + 1);
  const keep =
    anchor.slice(0, split) === 'doc'
      ? {
          documents: new Set([id]),
          use: (edge: UseEdge) => edge.documentId === id,
          gap: () => false,
        }
      : (() => {
          const offered = new Set(
            graph.offers.filter((edge) => edge.provider === id).map((edge) => edge.documentId),
          );
          const used = graph.uses.filter((edge) => edge.user === id).map((edge) => edge.documentId);
          return {
            documents: new Set([...offered, ...used]),
            use: (edge: UseEdge) => edge.user === id || offered.has(edge.documentId),
            gap: (edge: GapEdge) => edge.from === id || edge.to === id,
          };
        })();
  const uses = graph.uses.filter(keep.use);
  const offers = graph.offers.filter((edge) => keep.documents.has(edge.documentId));
  const gaps = graph.gaps.filter(keep.gap);
  const components = new Set<string>();
  for (const edge of uses) components.add(edge.user);
  for (const edge of offers) components.add(edge.provider);
  for (const edge of gaps) components.add(edge.from).add(edge.to);
  return {
    components: [...components],
    documents: graph.documents.filter((document) => keep.documents.has(document.id)),
    uses,
    offers,
    gaps,
  };
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Laid {
  width: number;
  height: number;
  /** Components by id and documents by "doc:<id>". */
  boxes: Map<string, Box>;
  /** Operation rows by operation key, in drawing coordinates. */
  rows: Map<string, Box>;
  edges: Map<string, Point[]>;
  /** Where ELK put the label of an edge, room kept free for it. */
  labels: Map<string, Box>;
}

export function documentHeight(document: ContractDocument): number {
  return DOCUMENT.header + document.operations.length * DOCUMENT.row + DOCUMENT.bottom;
}

/**
 * Left to right, the way requests travel: callers, then the document whose operation they
 * call, then the component that offers it. Each operation has its own port, so a line ends
 * at the row of the operation it uses.
 */
export async function layoutGraph(graph: Graph, layout: ElkLayout): Promise<Laid> {
  const order = callOrder(graph);
  const children: ElkNode[] = [
    ...graph.components.map((id) => ({ id: `c:${id}`, ...COMPONENT })),
    ...graph.documents.map((document) => {
      const height = documentHeight(document);
      return {
        id: `d:${document.id}`,
        width: DOCUMENT.width,
        height,
        layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
        ports: [
          {
            id: `d:${document.id}:offer`,
            x: DOCUMENT.width,
            y: 27,
            width: 0,
            height: 0,
            layoutOptions: { 'elk.port.side': 'EAST' },
          },
          ...document.operations.flatMap((operation, index) => {
            const y = DOCUMENT.header + index * DOCUMENT.row + DOCUMENT.row / 2;
            return [
              {
                id: `p:${operation.key}:in`,
                x: 0,
                y,
                width: 0,
                height: 0,
                layoutOptions: { 'elk.port.side': 'WEST' },
              },
              {
                id: `p:${operation.key}:out`,
                x: DOCUMENT.width,
                y,
                width: 0,
                height: 0,
                layoutOptions: { 'elk.port.side': 'EAST' },
              },
            ];
          }),
        ],
      } satisfies ElkNode;
    }),
  ].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  const edges: ElkExtendedEdge[] = [
    ...graph.uses.map((edge) =>
      edge.direction === 'in'
        ? { id: edge.id, sources: [`c:${edge.user}`], targets: [`p:${edge.operationKey}:in`] }
        : { id: edge.id, sources: [`p:${edge.operationKey}:out`], targets: [`c:${edge.user}`] },
    ),
    ...graph.offers.map((edge) => ({
      id: edge.id,
      sources: [`d:${edge.documentId}:offer`],
      targets: [`c:${edge.provider}`],
      ...(edge.environments.length > 0
        ? {
            labels: [
              {
                id: `${edge.id}:label`,
                text: edge.environments.join(', '),
                width: edge.environments.join(', ').length * 6.6 + 18,
                height: 20,
              },
            ],
          }
        : {}),
    })),
    ...graph.gaps.map((edge) => ({
      id: edge.id,
      sources: [`c:${edge.from}`],
      targets: [`c:${edge.to}`],
      // Room for the label that names what is missing, so it covers no box.
      labels: [
        {
          id: `${edge.id}:label`,
          text: edge.uses.map((use) => use.name).join('\n'),
          width: Math.max(90, ...edge.uses.map((use) => use.name.length * 7)) + 18,
          height: 24 + edge.uses.length * 17,
        },
      ],
    })),
  ];
  const result = await layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.spacing.nodeNodeBetweenLayers': '64',
      'elk.layered.spacing.edgeNodeBetweenLayers': '22',
      'elk.layered.spacing.edgeEdgeBetweenLayers': '12',
      'elk.spacing.nodeNode': '30',
      'elk.spacing.edgeEdge': '12',
      'elk.spacing.edgeNode': '18',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.layered.nodePlacement.bk.fixedAlignment': 'BALANCED',
      'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.padding': '[top=40,left=40,bottom=40,right=40]',
      'elk.edgeLabels.placement': 'CENTER',
      'elk.spacing.edgeLabel': '4',
    },
    children,
    edges,
  });

  const boxes = new Map<string, Box>();
  const rows = new Map<string, Box>();
  for (const child of result.children ?? []) {
    const box = {
      x: child.x ?? 0,
      y: child.y ?? 0,
      width: child.width ?? 0,
      height: child.height ?? 0,
    };
    if (child.id.startsWith('c:')) boxes.set(child.id.slice(2), box);
    if (child.id.startsWith('d:')) {
      const documentId = child.id.slice(2);
      boxes.set(`doc:${documentId}`, box);
      const document = graph.documents.find((item) => item.id === documentId);
      document?.operations.forEach((operation, index) =>
        rows.set(operation.key, {
          x: box.x,
          y: box.y + DOCUMENT.header + index * DOCUMENT.row,
          width: box.width,
          height: DOCUMENT.row,
        }),
      );
    }
  }
  const routed = new Map<string, Point[]>();
  const labels = new Map<string, Box>();
  for (const edge of result.edges ?? []) {
    const points: Point[] = [];
    for (const section of (edge as ElkExtendedEdge).sections ?? []) {
      points.push(section.startPoint, ...(section.bendPoints ?? []), section.endPoint);
    }
    routed.set(edge.id, points);
    const label = edge.labels?.[0];
    if (label)
      labels.set(edge.id, {
        x: label.x ?? 0,
        y: label.y ?? 0,
        width: label.width ?? 0,
        height: label.height ?? 0,
      });
  }
  return {
    width: result.width ?? 0,
    height: result.height ?? 0,
    boxes,
    rows,
    edges: routed,
    labels,
  };
}

/**
 * The order in which a request meets the boxes, from the components nobody calls onwards.
 * Laid out in this order, only the lines that really go back, such as a callback, point left.
 */
function callOrder(graph: Graph): Map<string, number> {
  const next = new Map<string, string[]>();
  const link = (from: string, to: string) => next.set(from, [...(next.get(from) ?? []), to]);
  const incoming = new Set<string>();
  for (const edge of graph.uses) {
    const operation = `d:${edge.documentId}`;
    if (edge.direction === 'in') link(`c:${edge.user}`, operation);
    else link(operation, `c:${edge.user}`);
    incoming.add(edge.direction === 'in' ? operation : `c:${edge.user}`);
  }
  for (const edge of graph.offers) {
    link(`d:${edge.documentId}`, `c:${edge.provider}`);
    incoming.add(`c:${edge.provider}`);
  }
  for (const edge of graph.gaps) {
    link(`c:${edge.from}`, `c:${edge.to}`);
    incoming.add(`c:${edge.to}`);
  }
  const all = [
    ...graph.components.map((id) => `c:${id}`),
    ...graph.documents.map((document) => `d:${document.id}`),
  ];
  const finished: string[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const to of next.get(id) ?? []) visit(to);
    finished.push(id);
  };
  for (const id of all.filter((item) => !incoming.has(item))) visit(id);
  for (const id of all) visit(id);
  return new Map(finished.reverse().map((id, index) => [id, index]));
}

/** The middle of the longest segment of a route, for a label. */
export function labelPoint(points: readonly Point[]): Point {
  let best: Point = points[0] ?? { x: 0, y: 0 };
  let length = -1;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1] as Point;
    const b = points[index] as Point;
    const current = Math.hypot(b.x - a.x, b.y - a.y);
    if (current > length) {
      length = current;
      best = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    }
  }
  return best;
}
