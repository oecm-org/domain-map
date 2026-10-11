import { neighborhood, summarizeCounts, type Count, type Interaction } from '@domain-map/core';
import { context, domains, model } from '../../shared/data.ts';

export type View =
  | { type: 'landscape' }
  | { type: 'all' }
  | { type: 'domain'; id: string }
  | { type: 'component'; id: string };

export interface ViewNode {
  id: string;
  /** A component box, or a collapsed domain in the landscape. */
  type: 'component' | 'domain';
  refId: string;
  groupId?: string;
  /** Outside the view's subject, drawn smaller and quieter. */
  muted?: boolean;
  /** Where a neighbor sits around the component in a context view. */
  side?: Side;
}

/**
 * Callers sit above the component and the services it calls below; data stores and channels
 * sit to the right and outside systems to the left, whichever way their arrows point.
 */
export type Side = 'center' | 'north' | 'south' | 'east' | 'west';

export interface ViewGroup {
  id: string;
  name: string;
  slot: number;
}

export interface ViewEdge {
  id: string;
  source: string;
  target: string;
  names: string[];
  summary: string;
}

export interface ViewGraph {
  nodes: ViewNode[];
  groups: ViewGroup[];
  edges: ViewEdge[];
}

const components = [...model.components.values()];
const interactions = [...model.interactions.values()];

/** Groups interactions by the view nodes at their ends, dropping those inside one node. */
function edgesBetween(
  list: readonly Interaction[],
  nodeOf: (componentId: string) => string | undefined,
): ViewEdge[] {
  const edges = new Map<
    string,
    { source: string; target: string; names: string[]; protocols: Map<string, number> }
  >();
  for (const interaction of list) {
    const source = nodeOf(interaction.sourceId);
    const target = nodeOf(interaction.targetId);
    if (source === undefined || target === undefined || source === target) continue;
    const key = `${source}->${target}`;
    const edge = edges.get(key) ?? {
      source,
      target,
      names: [] as string[],
      protocols: new Map<string, number>(),
    };
    edges.set(key, edge);
    edge.names.push(interaction.name ?? interaction.id);
    edge.protocols.set(interaction.protocol, (edge.protocols.get(interaction.protocol) ?? 0) + 1);
  }
  return [...edges.entries()].map(([id, edge]) => {
    const counts: Count[] = [...edge.protocols].map(([value, count]) => ({ value, count }));
    return {
      id,
      source: edge.source,
      target: edge.target,
      names: edge.names,
      summary:
        counts.length === 1 && counts[0]?.count === 1
          ? (counts[0]?.value ?? '')
          : summarizeCounts(counts),
    };
  });
}

export function buildView(view: View): ViewGraph {
  switch (view.type) {
    case 'landscape': {
      // Domains collapse into one box each; components without a domain stay visible.
      const nodeOf = (componentId: string) => {
        const domainId = model.components.get(componentId)?.domainId;
        return domainId ? `domain:${domainId}` : componentId;
      };
      const nodes: ViewNode[] = [
        ...domains.map((domain) => ({
          id: `domain:${domain.id}`,
          type: 'domain' as const,
          refId: domain.id,
        })),
        ...components
          .filter((component) => !component.domainId)
          .map((component) => ({
            id: component.id,
            type: 'component' as const,
            refId: component.id,
          })),
      ];
      return { nodes, groups: [], edges: edgesBetween(interactions, nodeOf) };
    }
    case 'all': {
      const nodes: ViewNode[] = components.map((component) => ({
        id: component.id,
        type: 'component',
        refId: component.id,
        ...(component.domainId ? { groupId: component.domainId } : {}),
      }));
      return {
        nodes,
        groups: domains.map((domain) => ({ id: domain.id, name: domain.name, slot: domain.slot })),
        edges: edgesBetween(interactions, (id) => id),
      };
    }
    case 'domain': {
      const members = new Set(
        components.filter((component) => component.domainId === view.id).map((c) => c.id),
      );
      const touching = interactions.filter(
        (interaction) => members.has(interaction.sourceId) || members.has(interaction.targetId),
      );
      // Outside callers come first and outside callees last, so the layout keeps the callers
      // above the domain and the rest below it.
      const callers = new Set<string>();
      const callees = new Set<string>();
      for (const interaction of touching) {
        if (!members.has(interaction.sourceId)) callers.add(interaction.sourceId);
        if (!members.has(interaction.targetId)) callees.add(interaction.targetId);
      }
      const outside = (id: string) => ({
        id,
        type: 'component' as const,
        refId: id,
        muted: true,
      });
      const domain = domains.find((item) => item.id === view.id);
      const nodes: ViewNode[] = [
        ...[...callers].filter((id) => !callees.has(id)).map(outside),
        ...[...members].map((id) => ({
          id,
          type: 'component' as const,
          refId: id,
          groupId: view.id,
        })),
        ...[...callees].map(outside),
      ];
      return {
        nodes,
        groups: domain ? [{ id: domain.id, name: domain.name, slot: domain.slot }] : [],
        edges: edgesBetween(touching, (id) => id),
      };
    }
    case 'component': {
      const result = neighborhood(context, view.id, { upstream: 1, downstream: 1 });
      const callers = new Set(
        result.interactions
          .filter((interaction) => interaction.targetId === view.id)
          .map((interaction) => interaction.sourceId),
      );
      const sideOf = (id: string): Side => {
        if (id === view.id) return 'center';
        const kind = model.components.get(id)?.kind;
        if (kind === 'data-store' || kind === 'channel' || kind === 'broker') return 'east';
        if (kind === 'external-system') return 'west';
        return callers.has(id) ? 'north' : 'south';
      };
      const nodes: ViewNode[] = [...result.distances.keys()].map((id) => ({
        id,
        type: 'component',
        refId: id,
        side: sideOf(id),
      }));
      return {
        nodes,
        groups: [],
        edges: edgesBetween(result.interactions, (id) =>
          result.distances.has(id) ? id : undefined,
        ),
      };
    }
  }
}

export function viewTitle(view: View): string {
  switch (view.type) {
    case 'landscape':
      return 'Landscape';
    case 'all':
      return 'All components';
    case 'domain':
      return domains.find((domain) => domain.id === view.id)?.name ?? view.id;
    case 'component':
      return model.components.get(view.id)?.name ?? view.id;
  }
}
