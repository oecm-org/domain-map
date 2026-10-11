import type { Interaction } from '@domain-map/schema';
import type { DatasetModel } from './model.ts';

/**
 * A producer-to-consumer connection through a channel. It is derived from two recorded
 * interactions (producer to channel, channel to consumer) and must be shown as derived.
 */
export interface ChannelConnection {
  sourceId: string;
  targetId: string;
  channelId: string;
  /** The two interactions this connection is derived from. */
  derivedFrom: readonly [producerSide: string, consumerSide: string];
  protocol: string;
  /** Environments both interactions exist in; empty means all. */
  environmentIds: readonly string[];
}

const cache = new WeakMap<DatasetModel, readonly ChannelConnection[]>();

/**
 * Derives every producer-to-consumer connection through components of kind channel. The
 * model is immutable, so the result is computed once per model.
 */
export function channelConnections(model: DatasetModel): readonly ChannelConnection[] {
  const cached = cache.get(model);
  if (cached) return cached;
  const connections = deriveConnections(model);
  cache.set(model, connections);
  return connections;
}

function deriveConnections(model: DatasetModel): ChannelConnection[] {
  const connections: ChannelConnection[] = [];
  for (const component of model.components.values()) {
    if (component.kind !== 'channel') continue;
    const producers = model.incoming.get(component.id) ?? [];
    const consumers = model.outgoing.get(component.id) ?? [];
    for (const produced of producers) {
      for (const consumed of consumers) {
        if (produced.sourceId === consumed.targetId) continue;
        const environmentIds = sharedEnvironments(produced, consumed);
        if (environmentIds === undefined) continue;
        connections.push({
          sourceId: produced.sourceId,
          targetId: consumed.targetId,
          channelId: component.id,
          derivedFrom: [produced.id, consumed.id],
          protocol: produced.protocol === consumed.protocol ? produced.protocol : 'mixed',
          environmentIds,
        });
      }
    }
  }
  return connections;
}

/** Returns the environments both interactions exist in, or undefined when they never meet. */
function sharedEnvironments(a: Interaction, b: Interaction): string[] | undefined {
  const first = a.environmentIds ?? [];
  const second = b.environmentIds ?? [];
  if (first.length === 0) return [...second];
  if (second.length === 0) return [...first];
  const shared = first.filter((id) => second.includes(id));
  return shared.length > 0 ? shared : undefined;
}
