import {
  aggregateInteractions,
  componentLabel,
  interactionMatches,
  summarizeCounts,
  type Count,
  type DatasetModel,
  type FilterContext,
} from '@domain-map/core';
import { domainSlot } from '../../diagram/colors.ts';
import type { DerivedEdge, GraphData, GraphEdge, GraphNode } from '../graph.ts';

/** What the overview shows: every component in its boundary, or one box per domain. */
export type C4Level = 'all' | 'landscape';

/**
 * Where a neighbor sits around the component of a context view: callers above, what it calls
 * below, data stores and channels to the right, outside systems to the left.
 */
export type Side = 'center' | 'north' | 'south' | 'east' | 'west';

export interface C4Node {
  /** A component ID, or "domain:<id>" for a collapsed domain in the landscape. */
  id: string;
  type: 'component' | 'domain';
  node?: GraphNode;
  domain?: { id: string; name: string; description?: string; members: number; slot: number };
  /** The boundary the node is drawn in. */
  groupId?: string;
  /** Outside the view's subject, drawn smaller and quieter. */
  muted?: boolean;
  side?: Side;
}

export interface C4Group {
  id: string;
  name: string;
  detail?: string;
  description?: string;
  kind: 'domain' | 'resource';
  parentId?: string;
  slot: number;
}

export interface C4Edge {
  /** The key of the edge in the graph data, of the derived edge, or of a domain aggregate. */
  id: string;
  source: string;
  target: string;
  /** What happens on the edge: the names of its interactions. */
  names: string[];
  /** How: protocols with counts, such as "http ×5". */
  summary: string;
  /** A component edge, which expands into its interactions. */
  edge?: GraphEdge;
  /** The component edges behind an edge between domains, which it expands into. */
  members?: GraphEdge[];
  derived?: DerivedEdge;
}

export interface C4View {
  kind: 'overview' | 'landscape' | 'domain' | 'context' | 'neighborhood';
  nodes: C4Node[];
  groups: C4Group[];
  edges: C4Edge[];
  /** The domain or component the view is about. */
  subject?: string;
}

export function buildC4View(graph: GraphData, context: FilterContext, level: C4Level): C4View {
  const { model } = context;
  if (graph.focusId !== undefined) return focusView(graph, model, graph.focusId);
  const domains = context.filter.domainIds ?? [];
  if (graph.perspective === 'logical' && domains.length === 1 && domains[0] !== undefined)
    return domainView(graph, context, domains[0]);
  if (graph.perspective === 'logical' && level === 'landscape') return landscapeView(graph, model);
  return overviewView(graph, model);
}

function overviewView(graph: GraphData, model: DatasetModel): C4View {
  const groups = boundaries(graph, model);
  const drawn = new Set(groups.map((group) => group.id));
  const nodes: C4Node[] = graph.nodes.map((node) => ({
    id: node.id,
    type: 'component',
    node,
    ...(node.groupId !== undefined && drawn.has(node.groupId) ? { groupId: node.groupId } : {}),
  }));
  return {
    kind: 'overview',
    nodes,
    groups,
    edges: [...graph.edges.map((edge) => componentEdge(edge, model)), ...derived(graph, model)],
  };
}

/** Domains collapse into one box each; components without a domain stay visible. */
function landscapeView(graph: GraphData, model: DatasetModel): C4View {
  const domains = graph.groups.filter((group) => group.kind === 'domain');
  const domainIds = new Set(domains.map((group) => group.id));
  const nodeOf = (node: GraphNode | undefined) =>
    node?.groupId !== undefined && domainIds.has(node.groupId)
      ? `domain:${node.groupId}`
      : node?.id;
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const members = new Map<string, number>();
  for (const node of graph.nodes) {
    if (node.groupId !== undefined) members.set(node.groupId, (members.get(node.groupId) ?? 0) + 1);
  }
  const nodes: C4Node[] = [
    ...domains.map((group) => ({
      id: `domain:${group.id}`,
      type: 'domain' as const,
      domain: {
        id: group.id,
        name: group.name,
        ...(group.description !== undefined ? { description: group.description } : {}),
        members: members.get(group.id) ?? 0,
        slot: domainSlot(model, group.id),
      },
    })),
    ...graph.nodes
      .filter((node) => node.groupId === undefined || !domainIds.has(node.groupId))
      .map((node) => ({ id: node.id, type: 'component' as const, node })),
  ];

  const aggregates = new Map<string, C4Edge>();
  for (const edge of graph.edges) {
    const source = nodeOf(byId.get(edge.sourceId));
    const target = nodeOf(byId.get(edge.targetId));
    if (source === undefined || target === undefined || source === target) continue;
    if (!source.startsWith('domain:') && !target.startsWith('domain:')) {
      aggregates.set(edge.key, componentEdge(edge, model));
      continue;
    }
    const id = `${source}→${target}`;
    const aggregate = aggregates.get(id) ?? {
      id,
      source,
      target,
      names: [],
      summary: '',
      members: [],
    };
    aggregate.members?.push(edge);
    aggregate.names.push(...interactionNames(edge, model));
    aggregates.set(id, aggregate);
  }
  for (const aggregate of aggregates.values()) {
    if (aggregate.members)
      aggregate.summary = protocolSummary(aggregate.members.flatMap((edge) => edge.protocols));
  }
  return { kind: 'landscape', nodes, groups: [], edges: [...aggregates.values()] };
}

/**
 * One domain in its boundary, with the components outside it that call it or that it calls.
 * Callers come first and callees last, so that the layout keeps callers above the boundary.
 */
function domainView(graph: GraphData, context: FilterContext, domainId: string): C4View {
  const { model } = context;
  const members = new Set(graph.nodes.map((node) => node.id));
  const wider = { ...context, filter: { ...context.filter, domainIds: undefined } };
  const touching = [...model.interactions.values()].filter(
    (item) =>
      members.has(item.sourceId) !== members.has(item.targetId) && interactionMatches(item, wider),
  );
  const callers = new Set<string>();
  const callees = new Set<string>();
  for (const item of touching) {
    if (!members.has(item.sourceId)) callers.add(item.sourceId);
    if (!members.has(item.targetId)) callees.add(item.targetId);
  }
  const outside = (id: string): C4Node => ({
    id,
    type: 'component',
    node: outsideNode(id, graph, model),
    muted: true,
  });
  const domain = model.domains.get(domainId);
  const group: C4Group = {
    id: domainId,
    name: domain?.name ?? domainId,
    kind: 'domain',
    slot: domainSlot(model, domainId),
    ...(domain?.description !== undefined ? { description: domain.description } : {}),
  };
  const nodes: C4Node[] = [
    ...[...callers].filter((id) => !callees.has(id)).map(outside),
    ...graph.nodes.map((node) => ({
      id: node.id,
      type: 'component' as const,
      node,
      groupId: domainId,
    })),
    ...[...callees].map(outside),
  ];
  const edges = [...graph.edges, ...aggregateInteractions(touching)];
  return {
    kind: 'domain',
    nodes,
    groups: [group],
    edges: [...edges.map((edge) => componentEdge(edge, model)), ...derived(graph, model)],
    subject: domainId,
  };
}

/** The neighborhood of one component: around it for one step, in layers for more. */
function focusView(graph: GraphData, model: DatasetModel, focusId: string): C4View {
  const depth = Math.max(0, ...graph.nodes.map((node) => Math.abs(node.distance ?? 0)));
  const callers = new Set(
    graph.edges.filter((edge) => edge.targetId === focusId).map((edge) => edge.sourceId),
  );
  const sideOf = (node: GraphNode): Side => {
    if (node.id === focusId) return 'center';
    if (node.kind === 'data-store' || node.kind === 'cache') return 'east';
    if (node.kind === 'channel' || node.kind === 'broker') return 'east';
    if (node.kind === 'external-system') return 'west';
    return callers.has(node.id) ? 'north' : 'south';
  };
  const context = depth <= 1;
  const nodes: C4Node[] = graph.nodes.map((node) => ({
    id: node.id,
    type: 'component',
    node,
    ...(context ? { side: sideOf(node) } : {}),
  }));
  const edges = graph.edges
    .filter((edge) => !context || edge.sourceId === focusId || edge.targetId === focusId)
    .map((edge) => componentEdge(edge, model));
  return {
    kind: context ? 'context' : 'neighborhood',
    nodes,
    groups: [],
    edges: [
      ...edges,
      ...derived(graph, model).filter(
        (edge) => !context || edge.source === focusId || edge.target === focusId,
      ),
    ],
    subject: focusId,
  };
}

/** Domain or deployment boundaries; components without either are not boxed. */
function boundaries(graph: GraphData, model: DatasetModel): C4Group[] {
  return graph.groups
    .filter((group) => group.kind !== 'none')
    .map((group) => ({
      id: group.id,
      name: group.name,
      kind: group.kind === 'domain' ? 'domain' : 'resource',
      slot: group.kind === 'domain' ? domainSlot(model, group.id) : 0,
      ...(group.detail !== undefined ? { detail: group.detail } : {}),
      ...(group.description !== undefined ? { description: group.description } : {}),
      ...(group.parentId !== undefined ? { parentId: group.parentId } : {}),
    }));
}

function componentEdge(edge: GraphEdge, model: DatasetModel): C4Edge {
  return {
    id: edge.key,
    source: edge.sourceId,
    target: edge.targetId,
    names: interactionNames(edge, model),
    summary: protocolSummary(edge.protocols),
    edge,
  };
}

/** A connection through a channel is drawn only when the channel itself is not shown. */
function derived(graph: GraphData, model: DatasetModel): C4Edge[] {
  const visible = new Set(graph.nodes.map((node) => node.id));
  return graph.derivedEdges
    .filter((edge) => !visible.has(edge.channelId))
    .map((edge) => ({
      id: edge.key,
      source: edge.sourceId,
      target: edge.targetId,
      names: [`via ${model.components.get(edge.channelId)?.name ?? edge.channelId}`],
      summary: `${edge.protocol}, derived`,
      derived: edge,
    }));
}

function interactionNames(edge: GraphEdge, model: DatasetModel): string[] {
  return edge.interactionIds.map((id) => model.interactions.get(id)?.name ?? id);
}

/** "http ×5, grpc", or "kafka" for a single interaction. */
export function protocolSummary(counts: readonly Count[]): string {
  const totals = new Map<string, number>();
  for (const item of counts) totals.set(item.value, (totals.get(item.value) ?? 0) + item.count);
  const merged = [...totals]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
  return merged.length === 1 && merged[0]?.count === 1
    ? (merged[0]?.value ?? '')
    : summarizeCounts(merged);
}

/** A component outside the graph data, drawn in a domain view as a muted neighbor. */
function outsideNode(id: string, graph: GraphData, model: DatasetModel): GraphNode {
  const found = graph.nodes.find((node) => node.id === id);
  if (found) return found;
  const domainId = model.components.get(id)?.domainId;
  return {
    id,
    ...componentLabel(model, id),
    ...(domainId !== undefined ? { domainId } : {}),
    flags: [],
  };
}
