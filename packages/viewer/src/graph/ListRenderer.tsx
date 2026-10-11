import { summarizeCounts } from '@domain-map/core';
import { useModel } from '../app/dataset.tsx';
import { EvidenceFlags } from '../components/EvidenceFlags.tsx';
import { KindBadge } from '../components/links.tsx';
import type { GraphEdge, GraphGroup, GraphNode } from './graph.ts';
import {
  GRAPH_RENDERER_API_VERSION,
  type GraphRenderer,
  type GraphRendererProps,
} from './renderer.ts';

/**
 * Draws graph data as nested lists. It is the fallback when no graph renderer is selected,
 * and the accessible equivalent of every graph view.
 */
function ListGraph(props: GraphRendererProps) {
  const { graph } = props;
  const outgoing = new Map<string, GraphEdge[]>();
  for (const edge of graph.edges)
    outgoing.set(edge.sourceId, [...(outgoing.get(edge.sourceId) ?? []), edge]);

  if (graph.nodes.length === 0)
    return <p className="empty">Nothing matches the current filters.</p>;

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
          outgoing={outgoing}
        />
        <NodeSection
          title="Downstream: what it calls or sends to"
          nodes={by((node) => (node.distance ?? 0) > 0)}
          props={props}
          outgoing={outgoing}
        />
      </div>
    );
  }

  const children = new Map<string | undefined, GraphGroup[]>();
  for (const group of graph.groups)
    children.set(group.parentId, [...(children.get(group.parentId) ?? []), group]);
  const nodesIn = (groupId: string) => graph.nodes.filter((node) => node.groupId === groupId);
  const renderGroup = (group: GraphGroup, depth: number) => (
    <section
      key={group.id}
      className={`group group-depth-${Math.min(depth, 4)}`}
      aria-label={group.name}
    >
      <h3>
        {group.name} {group.detail && <span className="group-detail">{group.detail}</span>}
      </h3>
      {nodesIn(group.id).length > 0 && (
        <ul className="node-list">
          {nodesIn(group.id).map((node) => (
            <NodeItem
              key={node.id}
              node={node}
              props={props}
              outgoing={outgoing.get(node.id) ?? []}
            />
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
  outgoing,
}: {
  title: string;
  nodes: GraphNode[];
  props: GraphRendererProps;
  outgoing: Map<string, GraphEdge[]>;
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
              outgoing={outgoing.get(node.id) ?? []}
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
  outgoing,
}: {
  node: GraphNode;
  props: GraphRendererProps;
  outgoing: GraphEdge[];
}) {
  const { model } = useModel();
  const { graph } = props;
  const derived = graph.derivedEdges.filter((edge) => edge.sourceId === node.id);
  const hops =
    node.distance === undefined || node.distance === 0
      ? ''
      : `${Math.abs(node.distance)} hop${Math.abs(node.distance) > 1 ? 's' : ''}`;
  return (
    <li className="node" data-component-id={node.id}>
      <div className="node-title">
        <button
          type="button"
          className="node-name"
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
      {(outgoing.length > 0 || derived.length > 0) && (
        <ul className="edge-list" aria-label={`Connections from ${node.name}`}>
          {outgoing.map((edge) => {
            const expanded = props.expandedEdges.has(edge.key);
            const target = graph.nodes.find((item) => item.id === edge.targetId);
            return (
              <li key={edge.key} className="edge" data-edge-key={edge.key}>
                <button
                  type="button"
                  className="toggle"
                  aria-expanded={expanded}
                  aria-label={`${expanded ? 'Collapse' : 'Expand'} ${edge.interactionIds.length} interactions to ${target?.name ?? edge.targetId}`}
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
                  {target?.name ?? edge.targetId}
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
          {derived.map((edge) => {
            const target = graph.nodes.find((item) => item.id === edge.targetId);
            const channel = model.components.get(edge.channelId);
            return (
              <li key={edge.key} className="edge derived" data-edge-key={edge.key}>
                <span className="arrow" aria-hidden="true">
                  {'⇢'}
                </span>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => props.onSelectComponent(edge.targetId)}
                >
                  {target?.name ?? edge.targetId}
                </button>
                <span className="edge-summary">
                  via {channel?.name ?? edge.channelId} ({edge.protocol}, derived from two
                  interactions)
                </span>
              </li>
            );
          })}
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
