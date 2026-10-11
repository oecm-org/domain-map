import { summarizeCounts } from '@domain-map/core';
import { useMemo, useState } from 'react';
import { useModel } from '../app/dataset.tsx';
import { EvidenceFlags } from '../components/EvidenceFlags.tsx';
import { KindBadge } from '../components/links.tsx';
import type { DerivedEdge, GraphEdge, GraphGroup, GraphNode } from './graph.ts';
import {
  GRAPH_RENDERER_API_VERSION,
  type GraphRenderer,
  type GraphRendererProps,
} from './renderer.ts';

interface Indexes {
  nodes: ReadonlyMap<string, GraphNode>;
  outgoing: ReadonlyMap<string, GraphEdge[]>;
  incomingCount: ReadonlyMap<string, number>;
  derived: ReadonlyMap<string, DerivedEdge[]>;
}

/**
 * Draws graph data as nested lists. It is the fallback when no graph renderer is selected,
 * and the accessible equivalent of every graph view. In the overview, the connections of a
 * component are shown on request, which keeps large systems readable and fast.
 */
function ListGraph(props: GraphRendererProps) {
  const { graph } = props;
  const indexes = useMemo<Indexes>(() => {
    const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
    const outgoing = new Map<string, GraphEdge[]>();
    const incomingCount = new Map<string, number>();
    for (const edge of graph.edges) {
      const list = outgoing.get(edge.sourceId);
      if (list) list.push(edge);
      else outgoing.set(edge.sourceId, [edge]);
      incomingCount.set(edge.targetId, (incomingCount.get(edge.targetId) ?? 0) + 1);
    }
    const derived = new Map<string, DerivedEdge[]>();
    for (const edge of graph.derivedEdges) {
      const list = derived.get(edge.sourceId);
      if (list) list.push(edge);
      else derived.set(edge.sourceId, [edge]);
    }
    return { nodes, outgoing, incomingCount, derived };
  }, [graph]);

  if (graph.nodes.length === 0) {
    return <p className="empty">Nothing matches the current filters.</p>;
  }

  if (graph.focusId !== undefined) {
    const by = (predicate: (node: GraphNode) => boolean) =>
      graph.nodes
        .filter(predicate)
        .sort(
          (a, b) =>
            Math.abs(a.distance ?? 0) - Math.abs(b.distance ?? 0) || a.name.localeCompare(b.name),
        );
    return (
      <div className="list-graph">
        <NodeSection
          title="Upstream: what calls or sends to it"
          nodes={by((node) => (node.distance ?? 0) < 0)}
          props={props}
          indexes={indexes}
        />
        <NodeSection
          title="The component itself"
          nodes={by((node) => node.distance === 0)}
          props={props}
          indexes={indexes}
        />
        <NodeSection
          title="Downstream: what it calls or sends to"
          nodes={by((node) => (node.distance ?? 0) > 0)}
          props={props}
          indexes={indexes}
        />
      </div>
    );
  }

  const children = new Map<string | undefined, GraphGroup[]>();
  for (const group of graph.groups) {
    const list = children.get(group.parentId);
    if (list) list.push(group);
    else children.set(group.parentId, [group]);
  }
  const members = new Map<string, GraphNode[]>();
  for (const node of graph.nodes) {
    const key = node.groupId ?? '';
    const list = members.get(key);
    if (list) list.push(node);
    else members.set(key, [node]);
  }
  const renderGroup = (group: GraphGroup, depth: number) => (
    <section
      key={group.id}
      className={`group group-depth-${Math.min(depth, 4)}`}
      aria-label={group.name}
    >
      <h3>
        {group.name} {group.detail && <span className="group-detail">{group.detail}</span>}
      </h3>
      {(members.get(group.id)?.length ?? 0) > 0 && (
        <ul className="node-list">
          {members.get(group.id)?.map((node) => (
            <NodeItem key={node.id} node={node} props={props} indexes={indexes} collapsible />
          ))}
        </ul>
      )}
      {(children.get(group.id) ?? []).map((child) => renderGroup(child, depth + 1))}
    </section>
  );
  return (
    <div className="list-graph">
      {(children.get(undefined) ?? []).map((group) => renderGroup(group, 0))}
    </div>
  );
}

function NodeSection({
  title,
  nodes,
  props,
  indexes,
}: {
  title: string;
  nodes: GraphNode[];
  props: GraphRendererProps;
  indexes: Indexes;
}) {
  return (
    <section className="group" aria-label={title}>
      <h3>{title}</h3>
      {nodes.length === 0 ? (
        <p className="empty">None within the current filters.</p>
      ) : (
        <ul className="node-list">
          {nodes.map((node) => (
            <NodeItem
              key={node.id}
              node={node}
              props={props}
              indexes={indexes}
              collapsible={false}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function NodeItem({
  node,
  props,
  indexes,
  collapsible,
}: {
  node: GraphNode;
  props: GraphRendererProps;
  indexes: Indexes;
  collapsible: boolean;
}) {
  const { model } = useModel();
  const [open, setOpen] = useState(false);
  const outgoing = indexes.outgoing.get(node.id) ?? [];
  const derived = indexes.derived.get(node.id) ?? [];
  const incoming = indexes.incomingCount.get(node.id) ?? 0;
  const anyExpanded = outgoing.some((edge) => props.expandedEdges.has(edge.key));
  const showConnections = !collapsible || open || anyExpanded;
  const hops =
    node.distance === undefined || node.distance === 0
      ? ''
      : `${Math.abs(node.distance)} hop${Math.abs(node.distance) > 1 ? 's' : ''}`;
  const name = (id: string) => indexes.nodes.get(id)?.name ?? id;

  return (
    <li className="node" data-component-id={node.id}>
      <div className="node-title" data-node-label>
        <button
          type="button"
          className="node-name"
          data-node-target
          onClick={() => props.onSelectComponent(node.id)}
        >
          {node.name}
        </button>
        <KindBadge kind={node.kind} />
        {node.technology && <span className="technology">{node.technology}</span>}
        {hops && <span className="hops">{hops}</span>}
        <EvidenceFlags flags={node.flags} />
      </div>
      {node.purpose && <p className="purpose">{node.purpose}</p>}
      {collapsible && (outgoing.length > 0 || derived.length > 0 || incoming > 0) && (
        <p className="connections-summary">
          <span className="muted">
            sends to {outgoing.length} component{outgoing.length === 1 ? '' : 's'}, receives from{' '}
            {incoming}
          </span>
          {(outgoing.length > 0 || derived.length > 0) && (
            <button
              type="button"
              className="link-button small"
              aria-expanded={showConnections}
              onClick={() => setOpen(!showConnections)}
            >
              {showConnections ? 'hide connections' : 'show connections'}
            </button>
          )}
        </p>
      )}
      {showConnections && (outgoing.length > 0 || derived.length > 0) && (
        <ul className="edge-list" aria-label={`Connections from ${node.name}`}>
          {outgoing.map((edge) => {
            const expanded = props.expandedEdges.has(edge.key);
            return (
              <li
                key={edge.key}
                className="edge"
                data-edge-key={edge.key}
                data-source-id={edge.sourceId}
                data-target-id={edge.targetId}
                data-interaction-count={edge.interactionIds.length}
              >
                <button
                  type="button"
                  className="toggle"
                  data-edge-toggle
                  aria-expanded={expanded}
                  aria-label={`${expanded ? 'Collapse' : 'Expand'} ${edge.interactionIds.length} interactions to ${name(edge.targetId)}`}
                  onClick={() => props.onToggleEdge(edge.key)}
                >
                  {expanded ? '▾' : '▸'}
                </button>
                <span className="arrow" aria-hidden="true">
                  {'→'}
                </span>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => props.onSelectComponent(edge.targetId)}
                >
                  {name(edge.targetId)}
                </button>
                <span className="edge-summary">
                  {edge.interactionIds.length} interaction
                  {edge.interactionIds.length > 1 ? 's' : ''}: {summarizeCounts(edge.protocols)}
                </span>
                <button
                  type="button"
                  className="link-button small"
                  onClick={() => props.onOpenPair(edge.sourceId, edge.targetId)}
                >
                  details
                </button>
                {expanded && (
                  <ul className="interaction-list">
                    {edge.interactionIds.map((id) => {
                      const interaction = model.interactions.get(id);
                      if (!interaction) return null;
                      return (
                        <li key={id} data-interaction-id={id}>
                          <span className="interaction-name">{interaction.name ?? id}</span>
                          <span className="protocol">{interaction.protocol}</span>
                          <span className="pattern">{interaction.pattern}</span>
                          {interaction.environmentIds?.length ? (
                            <span className="environments">
                              only in {interaction.environmentIds.join(', ')}
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
          {derived.map((edge) => (
            <li key={edge.key} className="edge derived" data-edge-key={edge.key}>
              <span className="arrow" aria-hidden="true">
                {'⇢'}
              </span>
              <button
                type="button"
                className="link-button"
                onClick={() => props.onSelectComponent(edge.targetId)}
              >
                {name(edge.targetId)}
              </button>
              <span className="edge-summary">
                via {model.components.get(edge.channelId)?.name ?? edge.channelId} ({edge.protocol},
                derived from two interactions)
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export const listRenderer: GraphRenderer = {
  id: 'list',
  label: 'List',
  apiVersion: GRAPH_RENDERER_API_VERSION,
  Component: ListGraph,
};
