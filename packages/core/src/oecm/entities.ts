import { SHAPES } from '@domain-map/schema';
import { isRecord } from '../guards.ts';
import { joinPointer } from '../pointer.ts';

/** One entity of a model, by its qualified identifier. */
export interface EntityEntry {
  /** The qualified identifier: `namespace/local-id`, or `local-id` in the root namespace. */
  id: string;
  /** The entity type, such as `component` or `data-store`. */
  type: string;
  /** The collection it is in, such as `components`. */
  collection: string;
  /** Its key in the collection, as written. */
  key: string;
  /** JSON Pointer of the entity. */
  path: string;
  /** Its former identifiers, qualified. */
  formerIds: readonly string[];
}

/** The entities of one resolved model and how its references resolve. */
export interface EntityIndex {
  /** The namespace of the model, if it has one. */
  namespace: string | undefined;
  /** Every entity, in document order; the first of two with one identifier. */
  byId: ReadonlyMap<string, EntityEntry>;
  /** Every entity, the duplicates included, in document order. */
  entries: readonly EntityEntry[];
  /** Maps each former identifier to the entity that lists it first. */
  byFormerId: ReadonlyMap<string, EntityEntry>;
  /** The qualified identifier of the entity at a key of a collection. */
  qualify(key: string): string;
  /** The qualified identifier a reference names, whether or not an entity has it. */
  target(reference: string): string;
  /** The entity a reference names, through former identifiers too. */
  resolve(reference: string): EntityEntry | undefined;
}

/** The collections of the model, with the entity type of each, as the schemas annotate them. */
export const COLLECTION_TYPES: ReadonlyMap<string, string> = new Map(
  Object.entries(SHAPES[0]?.p ?? {}).flatMap(([name, shapes]) => {
    const type = shapes.map((index) => SHAPES[index]?.k).find((kind) => kind !== undefined);
    return type === undefined ? [] : [[name, type] as const];
  }),
);

/** The entity type in words, such as "data store", with an indefinite article if asked. */
export function typeLabel(type: string, article = false): string {
  const label = type.replaceAll('-', ' ');
  if (!article) return label;
  return /^[aeiou]/.test(label) ? `an ${label}` : `a ${label}`;
}

/**
 * Indexes the entities of a resolved model. A model with a namespace has local keys, which the
 * namespace qualifies; a model without one, such as the normalized form, has qualified keys.
 */
export function indexEntities(model: Record<string, unknown>): EntityIndex {
  const namespace = typeof model['namespace'] === 'string' ? model['namespace'] : undefined;
  const qualifyLocal = (local: string) =>
    namespace === undefined ? local : `${namespace}/${local}`;
  const target = (reference: string): string => {
    if (reference.startsWith('/')) return reference.slice(1);
    if (reference.includes('/')) return reference;
    return qualifyLocal(reference);
  };

  const byId = new Map<string, EntityEntry>();
  const entries: EntityEntry[] = [];
  // In document order, so that the later of two entities with one identifier is reported.
  for (const collection of Object.keys(model)) {
    const type = COLLECTION_TYPES.get(collection);
    const items = model[collection];
    if (type === undefined) continue;
    if (!isRecord(items)) continue;
    for (const [key, value] of Object.entries(items)) {
      const formerIds =
        isRecord(value) && Array.isArray(value['formerIds'])
          ? value['formerIds']
              .filter((item): item is string => typeof item === 'string')
              .map(target)
          : [];
      const entry: EntityEntry = {
        id: qualifyLocal(key),
        type,
        collection,
        key,
        path: joinPointer('', collection, key),
        formerIds,
      };
      entries.push(entry);
      if (!byId.has(entry.id)) byId.set(entry.id, entry);
    }
  }

  const byFormerId = new Map<string, EntityEntry>();
  for (const entry of entries)
    for (const former of entry.formerIds)
      if (!byId.has(former) && !byFormerId.has(former)) byFormerId.set(former, entry);

  return {
    namespace,
    byId,
    entries,
    byFormerId,
    qualify: qualifyLocal,
    target,
    resolve: (reference) => {
      const id = target(reference);
      return byId.get(id) ?? byFormerId.get(id);
    },
  };
}
