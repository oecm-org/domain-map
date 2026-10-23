import type { Interaction } from '@domain-map/schema';
import { channelConnections, type ChannelConnection } from './connections.ts';
import { interactionMatches, type FilterContext } from './filter.ts';
import type { DatasetModel } from './model.ts';

export interface PairInteractions {
  /** Interactions from the first component to the second. */
  forward: readonly Interaction[];
  /** Interactions from the second component to the first. */
  backward: readonly Interaction[];
  /** Connections between the two through channels, in either direction (derived). */
  viaChannels: readonly ChannelConnection[];
}

/** Everything known between two components within the current filter. */
export function interactionsBetween(
  context: FilterContext,
  firstId: string,
  secondId: string,
): PairInteractions {
  const { model } = context;
  const matches = (interaction: Interaction) => interactionMatches(interaction, context);
  const between = (from: string, to: string) =>
    (model.outgoing.get(from) ?? []).filter((item) => item.targetId === to && matches(item));
  const viaChannels = channelConnections(model).filter((connection) => {
    const pair =
      (connection.sourceId === firstId && connection.targetId === secondId) ||
      (connection.sourceId === secondId && connection.targetId === firstId);
    if (!pair) return false;
    return connection.derivedFrom.every((id) => {
      const interaction = model.interactions.get(id);
      return interaction !== undefined && matches(interaction);
    });
  });
  return { forward: between(firstId, secondId), backward: between(secondId, firstId), viaChannels };
}

export interface NeighborhoodOptions {
  /** How many hops to follow against the direction of interactions (callers). */
  upstream?: number;
  /** How many hops to follow along the direction of interactions (callees). */
  downstream?: number;
}

export interface Neighborhood {
  /** The component it starts from; the first, when it starts from several. */
  focusId: string;
  /** Component IDs mapped to their distance: negative upstream, positive downstream, 0 focus. */
  distances: ReadonlyMap<string, number>;
  /** Interactions between the components of the neighborhood that the traversal followed. */
  interactions: readonly Interaction[];
}

/**
 * Follows interactions from a focused component, or from several at once such as the components
 * of a system: downstream to what they call or send to, upstream to what calls or sends to them.
 * Each direction is a breadth-first search with its own depth, and cycles are handled. A
 * component reached both ways gets the nearer distance, downstream when they are equal; each
 * search goes on through it either way. The interactions between the focused components count
 * as followed.
 */
export function neighborhood(
  context: FilterContext,
  focus: string | readonly string[],
  options: NeighborhoodOptions = {},
): Neighborhood {
  const { model } = context;
  const focused = typeof focus === 'string' ? [focus] : [...focus];
  const focusId = focused[0] ?? '';
  const distances = new Map<string, number>(focused.map((id) => [id, 0]));
  const followed = new Map<string, Interaction>();

  const walk = (depth: number, sign: 1 | -1) => {
    const seen = new Set(focused);
    let frontier = [...focused];
    for (let level = 1; level <= depth && frontier.length > 0; level++) {
      const next: string[] = [];
      for (const id of frontier) {
        const edges = sign === 1 ? model.outgoing.get(id) : model.incoming.get(id);
        for (const interaction of edges ?? []) {
          if (!interactionMatches(interaction, context)) continue;
          followed.set(interaction.id, interaction);
          const neighbor = sign === 1 ? interaction.targetId : interaction.sourceId;
          if (seen.has(neighbor)) continue;
          seen.add(neighbor);
          next.push(neighbor);
          const known = distances.get(neighbor);
          if (known === undefined || level < Math.abs(known)) distances.set(neighbor, sign * level);
        }
      }
      frontier = next;
    }
  };
  walk(options.downstream ?? 1, 1);
  walk(options.upstream ?? 1, -1);

  const order = new Map([...model.interactions.keys()].map((id, index) => [id, index]));
  const interactions = [...followed.values()].sort(
    (a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0),
  );
  return { focusId, distances, interactions };
}

/** The four default label parts: name, purpose, kind and technology. */
export function componentLabel(model: DatasetModel, componentId: string) {
  const component = model.components.get(componentId);
  if (!component) return { name: componentId, purpose: '', kind: 'unknown', technology: '' };
  const technology = component.technology ?? {};
  return {
    name: component.name,
    purpose: component.purpose ?? '',
    kind: component.kind,
    technology: [technology.language, technology.runtime, technology.framework, technology.product]
      .concat(technology.version && !technology.runtime ? [technology.version] : [])
      .filter((part): part is string => Boolean(part))
      .join(', '),
  };
}
