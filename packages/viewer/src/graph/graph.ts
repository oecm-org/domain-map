import {
  aggregateInteractions,
  channelConnections,
  componentLabel,
  componentMatches,
  interactionMatches,
  isBackground,
  neighborhood,
  type Count,
  type Coverage,
  type FilterContext,
} from '@domain-map/core';

export type Perspective = 'logical' | 'deployment';

export interface GraphNode {
  id: string;
  name: string;
  purpose: string;
  kind: string;
  technology: string;
  groupId?: string;
  /** The component's domain, also in the deployment perspective. */
  domainId?: string;
  /** The system the component is part of, in the logical perspective. */
  systemId?: string;
  /** In focus graphs: negative upstream, positive downstream, 0 for the focus. */
  distance?: number;
  /** How well the component is known, when the dataset says. */
  coverage?: Coverage;
  /** Retired or peripheral: the map of the system leaves it out unless asked. */
  background?: true;
}

export interface GraphGroup {
  id: string;
  name: string;
  kind: 'domain' | 'resource' | 'none';
  /** For nested deployment resources. */
  parentId?: string;
  detail?: string;
  /** What the domain is about. */
  description?: string;
}

/** All interactions in one direction between two components, collapsed into one edge. */
export interface GraphEdge {
  key: string;
  sourceId: string;
  targetId: string;
  interactionIds: readonly string[];
  protocols: readonly Count[];
  environments: readonly Count[];
}

/** A producer-to-consumer connection derived through a channel. */
export interface DerivedEdge {
  key: string;
  sourceId: string;
  targetId: string;
  channelId: string;
  derivedFrom: readonly [string, string];
  protocol: string;
}

/** A system some of the components drawn are part of. */
export interface GraphSystem {
  id: string;
  name: string;
}

export interface GraphData {
  perspective: Perspective;
  focusId?: string;
  /** The components a neighbourhood starts from, when it starts from several, such as a system's. */
  focusIds?: readonly string[];
  nodes: readonly GraphNode[];
  groups: readonly GraphGroup[];
  /** The systems the nodes name, in dataset order; none in the deployment perspective. */
  systems?: readonly GraphSystem[];
  edges: readonly GraphEdge[];
  derivedEdges: readonly DerivedEdge[];
  /**
   * A scope picked by hand, which a map lays out on its own; the components shown only because
   * the scope talks with them stand around it.
   */
  picked?: { surroundingIds: readonly string[] };
}

export interface GraphOptions {
  perspective: Perspective;
  focusId?: string;
  /** Several components to start the neighbourhood from, in place of focusId. */
  focusIds?: readonly string[];
  upstream?: number;
  downstream?: number;
  /**
   * With a focus: only its neighborhood (the default), or everything the filter keeps plus the
   * neighborhood, for renderers that draw one stable picture. Distances mark the neighborhood.
   */
  scope?: 'neighborhood' | 'whole';
}

/**
 * Turns the filtered model into renderer-independent graph data. Every renderer, the list
 * fallback and the graph candidates alike, draws exactly this.
 */
export function buildGraph(context: FilterContext, options: GraphOptions): GraphData {
  const { model, filter } = context;
  const interactionFiltered = filter.protocols !== undefined || filter.environmentId !== undefined;

  let nodeIds: string[];
  let interactions;
  let distances: ReadonlyMap<string, number> | undefined;
  const overview = () => {
    const matching = [...model.interactions.values()].filter((item) =>
      interactionMatches(item, context),
    );
    const touched = new Set(matching.flatMap((item) => [item.sourceId, item.targetId]));
    const ids = [...model.components.values()]
      .filter((component) => componentMatches(component, context))
      .filter((component) => !interactionFiltered || touched.has(component.id))
      .map((component) => component.id);
    return { ids, matching };
  };
  const focus = options.focusIds ?? options.focusId;
  if (focus !== undefined) {
    const result = neighborhood(context, focus, {
      upstream: options.upstream ?? 1,
      downstream: options.downstream ?? 1,
    });
    distances = result.distances;
    nodeIds = [...result.distances.keys()];
    interactions = result.interactions;
    if (options.scope === 'whole') {
      const { ids, matching } = overview();
      nodeIds = [...new Set([...ids, ...nodeIds])];
      interactions = [...new Set([...matching, ...interactions])];
    }
  } else {
    const { ids, matching } = overview();
    nodeIds = ids;
    interactions = matching;
  }

  const groupOf = groupAssignment(context, options.perspective);
  const nodes: GraphNode[] = nodeIds.map((id) => {
    const label = componentLabel(model, id);
    const coverage = model.components.get(id)?.coverage;
    const node: GraphNode = { id, ...label, ...(coverage ? { coverage } : {}) };
    const groupId = groupOf(id);
    if (groupId !== undefined) node.groupId = groupId;
    const component = model.components.get(id);
    const domainId = component?.domainId;
    if (domainId !== undefined) node.domainId = domainId;
    const systemId = component?.systemId;
    if (options.perspective === 'logical' && systemId !== undefined && model.systems.has(systemId))
      node.systemId = systemId;
    if (component && isBackground(component)) node.background = true;
    const distance = distances?.get(id);
    if (distance !== undefined) node.distance = distance;
    return node;
  });

  const visible = new Set(nodeIds);
  const edges = aggregateInteractions(
    interactions.filter((item) => visible.has(item.sourceId) && visible.has(item.targetId)),
  ).map(({ key, sourceId, targetId, interactionIds, protocols, environments }) => ({
    key,
    sourceId,
    targetId,
    interactionIds,
    protocols,
    environments,
  }));

  const derivedEdges = channelConnections(model)
    .filter((connection) => visible.has(connection.sourceId) && visible.has(connection.targetId))
    .filter((connection) =>
      connection.derivedFrom.every((id) => {
        const interaction = model.interactions.get(id);
        return interaction !== undefined && interactionMatches(interaction, context);
      }),
    )
    .map((connection) => ({
      key: `${connection.derivedFrom[0]}+${connection.derivedFrom[1]}`,
      sourceId: connection.sourceId,
      targetId: connection.targetId,
      channelId: connection.channelId,
      derivedFrom: connection.derivedFrom,
      protocol: connection.protocol,
    }));

  const usedGroups = new Set(nodes.map((node) => node.groupId).filter((id) => id !== undefined));
  const usedSystems = new Set(nodes.flatMap((node) => node.systemId ?? []));
  const data: GraphData = {
    perspective: options.perspective,
    nodes,
    groups: groupsFor(context, options.perspective, usedGroups),
    edges,
    derivedEdges,
  };
  if (usedSystems.size > 0)
    data.systems = [...model.systems.values()]
      .filter((system) => usedSystems.has(system.id))
      .map((system) => ({ id: system.id, name: system.name }));
  if (options.focusId !== undefined) data.focusId = options.focusId;
  if (options.focusIds !== undefined) data.focusIds = options.focusIds;
  return data;
}

const NO_DOMAIN = 'no-domain';
const NOT_DEPLOYED = 'not-deployed';

function groupAssignment(
  context: FilterContext,
  perspective: Perspective,
): (id: string) => string | undefined {
  const { model, filter } = context;
  if (perspective === 'logical') {
    return (id) => model.components.get(id)?.domainId ?? NO_DOMAIN;
  }
  return (id) => {
    const deployments = model.deploymentsByComponent.get(id) ?? [];
    const preferred =
      deployments.find((item) => item.environmentId === (filter.environmentId ?? 'production')) ??
      deployments[0];
    return preferred?.resourceId ?? NOT_DEPLOYED;
  };
}

function groupsFor(
  context: FilterContext,
  perspective: Perspective,
  used: ReadonlySet<string>,
): GraphGroup[] {
  const { model } = context;
  if (perspective === 'logical') {
    const groups: GraphGroup[] = [...model.domains.values()]
      .filter((domain) => used.has(domain.id))
      .map((domain) => {
        const group: GraphGroup = { id: domain.id, name: domain.name, kind: 'domain' };
        if (domain.description !== undefined) group.description = domain.description;
        return group;
      });
    if (used.has(NO_DOMAIN)) groups.push({ id: NO_DOMAIN, name: 'No domain', kind: 'none' });
    return groups;
  }
  // Include every ancestor of a used resource so that nesting can be drawn.
  const needed = new Set<string>();
  for (const id of used) {
    let current: string | undefined = id;
    while (
      current !== undefined &&
      !needed.has(current) &&
      model.deploymentResources.has(current)
    ) {
      needed.add(current);
      current = model.deploymentResources.get(current)?.parentId;
    }
  }
  const groups: GraphGroup[] = [...model.deploymentResources.values()]
    .filter((resource) => needed.has(resource.id))
    .map((resource) => {
      const group: GraphGroup = {
        id: resource.id,
        name: resource.name,
        kind: 'resource',
        detail: [resource.kind, resource.provider].filter(Boolean).join(' · '),
      };
      if (resource.parentId !== undefined) group.parentId = resource.parentId;
      return group;
    });
  if (used.has(NOT_DEPLOYED))
    groups.push({ id: NOT_DEPLOYED, name: 'Not deployed here', kind: 'none' });
  return groups;
}
