import type {
  Basis,
  DataSnapshot,
  EntityStructure,
  Field,
  Index,
  Interaction,
  Key,
} from '../view/types.ts';
import { compareStructures, entityStructures, ORIGIN_BASIS } from './data.ts';
import { flattenSteps } from './flows.ts';
import type { DatasetModel } from './model.ts';

// What the data views show about tables and stores: each table's fields merged across the
// snapshots of its store with what differs in each, its keys, indexes and links, and who reads
// and writes it in which flows. The facts are worked out once per model and shared, so callers
// must not change them.

export type AccessMode = 'read' | 'write' | 'read-write';

/** One source of a store's structure, such as the migrations or a production export. */
export interface SnapshotFacts {
  id: string;
  storeId: string;
  origin: DataSnapshot['origin'];
  basis: Basis;
  /** A short name, such as "Migrations" or "Production export". */
  label: string;
  /** What the snapshot stands for, such as "the structure the scripts should produce". */
  note: string;
  description?: string;
}

export interface FieldFacts {
  name: string;
  /** As in the first snapshot that has the field. */
  type: string;
  nullable: boolean;
  default?: string;
  description?: string;
  primary: boolean;
  /** Part of a unique key or a unique index that covers only this field. */
  unique: boolean;
  /** Covered by an index or a key. */
  indexed: boolean;
  /**
   * The entity and field this field points to, by a foreign key or a relation, with the
   * snapshots that describe that link.
   */
  pointsTo?: { entityId: string; field: string; enforced: boolean; in: string[] };
  /** How each snapshot of the store describes the field; missing when it lacks it. */
  in: Record<string, Field | undefined>;
  /** Snapshots that lack the field or describe it differently, in plain words. */
  differences: { snapshotId: string; text: string }[];
}

export interface KeyFacts {
  name?: string;
  kind: 'primary' | 'unique' | 'foreign';
  fields: string[];
  references?: { entityId: string; fields: string[] };
  description?: string;
  /** Snapshots that have this key. */
  in: string[];
}

export interface IndexFacts {
  name: string;
  fields: string[];
  unique: boolean;
  method?: string;
  description?: string;
  in: string[];
}

/** A link from some fields of one entity to another: a foreign key or a looser relation. */
export interface LinkFacts {
  id: string;
  fromEntityId: string;
  fromFields: string[];
  toEntityId: string;
  toFields: string[];
  /** A foreign key is enforced by the store; a relation is only documented or inferred. */
  enforced: boolean;
  cardinality: 'one-to-one' | 'one-to-many' | 'many-to-one' | 'many-to-many';
  basis: Basis;
  /** The two entities live in different stores, so nothing can enforce the link. */
  crossStore: boolean;
  description?: string;
  /** Snapshots that describe the link. */
  in: string[];
}

/** A flow that uses an interaction, directly or through the subflow named by `via`. */
export interface FlowUse {
  id: string;
  name: string;
  via?: string;
}

/** What one component does to one entity. */
export interface AccessFacts {
  componentId: string;
  entityId: string;
  mode: AccessMode;
  interactions: { id: string; name: string; protocol: string; mode: AccessMode }[];
  /** Flows with a step that uses one of the interactions, directly or in a subflow. */
  flows: FlowUse[];
}

/** What one flow does to one entity, directly or in a subflow. */
export interface FlowAccessFacts {
  flowId: string;
  entityId: string;
  mode: AccessMode;
  /** The components that read or write the entity in the flow. */
  components: string[];
  /** The subflow it happens in, when it happens in none of the flow's own steps. */
  via?: string;
}

export interface EntityFacts {
  id: string;
  name: string;
  /** The name with its namespace, such as "wallet.balances". */
  qualifiedName: string;
  kind: string;
  namespace?: string;
  description?: string;
  storeId: string;
  storeComponentId: string;
  storeName: string;
  /** Engine and version, such as "postgresql 16". */
  engine: string;
  /** Every snapshot of the store, whether or not it describes this entity. */
  snapshots: SnapshotFacts[];
  /** Snapshots of the store that describe this entity. */
  describedIn: string[];
  /** Snapshots that list the entity's fields; the others leave its fields unknown. */
  fieldsListedIn: string[];
  fields: FieldFacts[];
  keys: KeyFacts[];
  indexes: IndexFacts[];
  /** Links from this entity to others. */
  links: LinkFacts[];
  /** Links from other entities to this one. */
  linkedFrom: LinkFacts[];
  access: AccessFacts[];
  /** For each snapshot after the first one that describes the entity: how it differs. */
  differences: { snapshotId: string; items: string[] }[];
}

export interface StoreFacts {
  id: string;
  componentId: string;
  name: string;
  engine: string;
  description?: string;
  entities: string[];
  namespaces: { name: string; entities: string[] }[];
  snapshots: SnapshotFacts[];
  /** Components that read or write any of its entities. */
  users: { componentId: string; mode: AccessMode; entities: string[] }[];
}

/** What an access mode allows. */
export function readsData(mode: AccessMode): boolean {
  return mode !== 'write';
}

export function writesData(mode: AccessMode): boolean {
  return mode !== 'read';
}

/** The name of an entity with its namespace, such as "payments.transfers". */
export function entityQualifiedName(model: DatasetModel, id: string): string {
  const entity = model.dataEntities.get(id)?.entity;
  if (!entity) return id;
  return entity.namespace ? `${entity.namespace}.${entity.name}` : entity.name;
}

/** A short name and note for one snapshot of a store. */
export function describeSnapshot(
  model: DatasetModel,
  storeId: string,
  snapshot: DataSnapshot,
): SnapshotFacts {
  const environment = snapshot.environmentId
    ? (model.environments.get(snapshot.environmentId)?.name ?? snapshot.environmentId)
    : undefined;
  const label =
    snapshot.origin === 'model'
      ? 'Model'
      : snapshot.origin === 'migrations'
        ? 'Migrations'
        : snapshot.origin === 'export'
          ? `${environment ?? 'Database'} export`
          : snapshot.origin === 'documentation'
            ? 'Documentation'
            : 'Inferred';
  const note =
    snapshot.origin === 'model'
      ? 'as the model describes the tables'
      : snapshot.origin === 'migrations'
        ? 'the structure the scripts should produce'
        : snapshot.origin === 'export'
          ? snapshot.capturedAt
            ? `captured ${shortDate(snapshot.capturedAt)}`
            : 'captured from the database'
          : snapshot.origin === 'documentation'
            ? 'as the team documents it'
            : 'inferred from code or traffic';
  const facts: SnapshotFacts = {
    id: snapshot.id,
    storeId,
    origin: snapshot.origin,
    basis: ORIGIN_BASIS[snapshot.origin],
    label,
    note,
  };
  if (snapshot.description) facts.description = snapshot.description;
  return facts;
}

/** Flows that use an interaction, directly or inside a subflow at any depth. */
export function flowsUsing(model: DatasetModel, interactionId: string): readonly FlowUse[] {
  return indexOf(model).flowsByInteraction.get(interactionId) ?? [];
}

/** Who reads and who writes an entity: one entry per component, in dataset order. */
export function entityAccess(model: DatasetModel, entityId: string): readonly AccessFacts[] {
  const index = indexOf(model);
  let access = index.access.get(entityId);
  if (!access) {
    access = accessOf(model, index, entityId);
    index.access.set(entityId, access);
  }
  return access;
}

/** Every access of every entity: the cells of a CRUD matrix, by entity in dataset order. */
export function allDataAccess(model: DatasetModel): readonly AccessFacts[] {
  const index = indexOf(model);
  index.allAccess ??= [...model.dataEntities.keys()].flatMap((id) => entityAccess(model, id));
  return index.allAccess;
}

/** The entities a component reads or writes. */
export function componentDataAccess(
  model: DatasetModel,
  componentId: string,
): readonly AccessFacts[] {
  const index = indexOf(model);
  if (!index.accessByComponent) {
    const byComponent = new Map<string, AccessFacts[]>();
    for (const access of allDataAccess(model)) push(byComponent, access.componentId, access);
    index.accessByComponent = byComponent;
  }
  return index.accessByComponent.get(componentId) ?? [];
}

/** Components that read or write data, in dataset order. */
export function dataUsers(model: DatasetModel): readonly string[] {
  const index = indexOf(model);
  if (!index.users) {
    const users = new Set(allDataAccess(model).map((access) => access.componentId));
    index.users = [...model.components.keys()].filter((id) => users.has(id));
  }
  return index.users;
}

const RELAYS = new Set(['channel', 'broker']);

/**
 * Components that call or send to a component that reads or writes the entity, without
 * touching it themselves: the next ring out, for seeing who a change may reach. Channels and
 * brokers only pass messages on, so their senders count instead. This is a guess about impact,
 * not a fact from the dataset.
 */
export function entityReach(
  model: DatasetModel,
  entityId: string,
): { componentId: string; through: string[] }[] {
  const direct = new Set(entityAccess(model, entityId).map((access) => access.componentId));
  const store = model.dataEntities.get(entityId)?.store.componentId;
  const through = new Map<string, Set<string>>();
  const callersOf = (id: string, seen: Set<string>): string[] =>
    [...(model.incoming.get(id) ?? [])].flatMap((interaction) => {
      const caller = interaction.sourceId;
      if (seen.has(caller)) return [];
      seen.add(caller);
      return RELAYS.has(model.components.get(caller)?.kind ?? '')
        ? callersOf(caller, seen)
        : [caller];
    });
  for (const accessor of direct) {
    for (const caller of callersOf(accessor, new Set([accessor]))) {
      if (direct.has(caller) || caller === store) continue;
      const set = through.get(caller) ?? new Set<string>();
      set.add(accessor);
      through.set(caller, set);
    }
  }
  return [...model.components.keys()]
    .filter((id) => through.has(id))
    .map((id) => ({ componentId: id, through: [...(through.get(id) ?? [])] }));
}

/** What each flow does to each entity, directly or in a subflow. */
export function flowDataAccess(model: DatasetModel): readonly FlowAccessFacts[] {
  const index = indexOf(model);
  if (index.flowAccess) return index.flowAccess;
  const cells = new Map<string, FlowAccessFacts>();
  for (const entityId of model.dataEntities.keys()) {
    for (const { interaction, mode } of index.usage.get(entityId) ?? []) {
      for (const flow of flowsUsing(model, interaction.id)) {
        const key = `${flow.id}|${entityId}`;
        const cell = cells.get(key);
        if (cell) {
          cell.mode = mergeMode(cell.mode, mode);
          if (!cell.components.includes(interaction.sourceId))
            cell.components.push(interaction.sourceId);
          if (cell.via && !flow.via) delete cell.via;
          continue;
        }
        const created: FlowAccessFacts = {
          flowId: flow.id,
          entityId,
          mode,
          components: [interaction.sourceId],
        };
        if (flow.via) created.via = flow.via;
        cells.set(key, created);
      }
    }
  }
  index.flowAccess = [...cells.values()];
  return index.flowAccess;
}

/** Every link between entities in the dataset. */
export function allDataLinks(model: DatasetModel): readonly LinkFacts[] {
  const index = indexOf(model);
  index.allLinks ??= [...model.dataEntities.keys()].flatMap((id) => linksOf(model, index, id));
  return index.allLinks;
}

/** Everything the data views show about one entity, taken from the dataset. */
export function describeEntity(model: DatasetModel, entityId: string): EntityFacts | undefined {
  const index = indexOf(model);
  if (!index.entities.has(entityId)) index.entities.set(entityId, entityFactsOf(model, entityId));
  return index.entities.get(entityId);
}

/** A store with its namespaces, snapshots and users. */
export function describeStore(model: DatasetModel, storeId: string): StoreFacts | undefined {
  const index = indexOf(model);
  if (!index.stores.has(storeId)) index.stores.set(storeId, storeFactsOf(model, storeId));
  return index.stores.get(storeId);
}

/** The store that a data-store component holds, if any. */
export function storeOfComponent(model: DatasetModel, componentId: string): string | undefined {
  const index = indexOf(model);
  if (!index.storeByComponent) {
    index.storeByComponent = new Map();
    for (const store of model.dataStores.values()) {
      if (!index.storeByComponent.has(store.componentId))
        index.storeByComponent.set(store.componentId, store.id);
    }
  }
  return index.storeByComponent.get(componentId);
}

// The facts are worked out when first asked for and kept with the model.

interface DataIndex {
  /** Interactions that read or write each entity, in dataset order. */
  usage: Map<string, { interaction: Interaction; mode: AccessMode }[]>;
  flowsByInteraction: Map<string, FlowUse[]>;
  access: Map<string, AccessFacts[]>;
  entities: Map<string, EntityFacts | undefined>;
  stores: Map<string, StoreFacts | undefined>;
  links: Map<string, LinkFacts[]>;
  allAccess?: AccessFacts[];
  accessByComponent?: Map<string, AccessFacts[]>;
  users?: string[];
  flowAccess?: FlowAccessFacts[];
  allLinks?: LinkFacts[];
  linkedFrom?: Map<string, LinkFacts[]>;
  storeByComponent?: Map<string, string>;
}

const indexes = new WeakMap<DatasetModel, DataIndex>();

function indexOf(model: DatasetModel): DataIndex {
  let index = indexes.get(model);
  if (index) return index;
  const usage = new Map<string, { interaction: Interaction; mode: AccessMode }[]>();
  for (const interaction of model.interactions.values()) {
    for (const access of interaction.dataAccess ?? []) {
      push(usage, access.entityId, { interaction, mode: access.mode });
    }
  }
  index = {
    usage,
    flowsByInteraction: flowsByInteraction(model),
    access: new Map(),
    entities: new Map(),
    stores: new Map(),
    links: new Map(),
  };
  indexes.set(model, index);
  return index;
}

/**
 * For every interaction, the flows that use it. A flow uses an interaction directly when one of
 * its steps does; otherwise through the first of its subflows that reaches it at any depth,
 * which is named. Core rejects cycles of subflows; the visited set keeps a broken dataset from
 * looping.
 */
function flowsByInteraction(model: DatasetModel): Map<string, FlowUse[]> {
  const direct = new Map<string, Set<string>>();
  const subflows = new Map<string, string[]>();
  for (const flow of model.flows.values()) {
    const own = new Set<string>();
    const inner: string[] = [];
    for (const { step } of flattenSteps(flow.steps)) {
      if (step.type === 'interaction') own.add(step.interactionId);
      else if (step.type === 'subflow') inner.push(step.flowId);
    }
    direct.set(flow.id, own);
    subflows.set(flow.id, inner);
  }
  const result = new Map<string, FlowUse[]>();
  for (const flow of model.flows.values()) {
    const own = direct.get(flow.id) ?? new Set<string>();
    const through = new Map<string, string>();
    const seen = new Set([flow.id]);
    const visit = (id: string, via: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      for (const interactionId of direct.get(id) ?? []) {
        if (!own.has(interactionId) && !through.has(interactionId)) through.set(interactionId, via);
      }
      for (const next of subflows.get(id) ?? []) visit(next, via);
    };
    for (const id of subflows.get(flow.id) ?? []) {
      visit(id, model.flows.get(id)?.name ?? id);
    }
    for (const interactionId of own) push(result, interactionId, { id: flow.id, name: flow.name });
    for (const [interactionId, via] of through) {
      push(result, interactionId, { id: flow.id, name: flow.name, via });
    }
  }
  return result;
}

function accessOf(model: DatasetModel, index: DataIndex, entityId: string): AccessFacts[] {
  const byComponent = new Map<string, AccessFacts>();
  for (const { interaction, mode } of index.usage.get(entityId) ?? []) {
    const known = byComponent.get(interaction.sourceId);
    const access = known ?? {
      componentId: interaction.sourceId,
      entityId,
      mode,
      interactions: [],
      flows: [],
    };
    if (known) access.mode = mergeMode(access.mode, mode);
    else byComponent.set(interaction.sourceId, access);
    access.interactions.push({
      id: interaction.id,
      name: interaction.name ?? interaction.id,
      protocol: interaction.protocol,
      mode,
    });
    for (const flow of flowsUsing(model, interaction.id)) {
      if (!access.flows.some((item) => item.id === flow.id)) access.flows.push({ ...flow });
    }
  }
  return [...byComponent.values()];
}

/** Links (foreign keys and relations) that start at one entity, merged across snapshots. */
function linksOf(model: DatasetModel, index: DataIndex, entityId: string): LinkFacts[] {
  const cached = index.links.get(entityId);
  if (cached) return cached;
  const storeId = model.dataEntities.get(entityId)?.store.id;
  const links = new Map<string, LinkFacts>();
  for (const { snapshot, structure } of entityStructures(model, entityId)) {
    const unique = uniqueFieldSets(structure);
    for (const key of structure.keys ?? []) {
      if (key.kind !== 'foreign' || !key.references) continue;
      const id = `${entityId}:fk:${key.fields.join(',')}->${key.references.entityId}`;
      const known = links.get(id);
      if (known) {
        known.in.push(snapshot.id);
        continue;
      }
      const link: LinkFacts = {
        id,
        fromEntityId: entityId,
        fromFields: [...key.fields],
        toEntityId: key.references.entityId,
        toFields: [...key.references.fields],
        enforced: true,
        // One row per target when a unique set lies within the key's fields, in any order.
        cardinality: unique.some((set) => set.every((name) => key.fields.includes(name)))
          ? 'one-to-one'
          : 'many-to-one',
        basis: ORIGIN_BASIS[snapshot.origin],
        crossStore: model.dataEntities.get(key.references.entityId)?.store.id !== storeId,
        in: [snapshot.id],
      };
      if (key.description) link.description = key.description;
      links.set(id, link);
    }
    for (const relation of structure.relations ?? []) {
      const id = `${entityId}:rel:${relation.fields.join(',')}->${relation.references.entityId}`;
      const known = links.get(id);
      if (known) {
        known.in.push(snapshot.id);
        continue;
      }
      const link: LinkFacts = {
        id,
        fromEntityId: entityId,
        fromFields: [...relation.fields],
        toEntityId: relation.references.entityId,
        toFields: [...relation.references.fields],
        enforced: false,
        cardinality: relation.cardinality ?? 'many-to-one',
        basis: relation.basis ?? ORIGIN_BASIS[snapshot.origin],
        crossStore: model.dataEntities.get(relation.references.entityId)?.store.id !== storeId,
        in: [snapshot.id],
      };
      if (relation.description) link.description = relation.description;
      links.set(id, link);
    }
  }
  const result = [...links.values()];
  index.links.set(entityId, result);
  return result;
}

function linkedFrom(model: DatasetModel, index: DataIndex, entityId: string): LinkFacts[] {
  if (!index.linkedFrom) {
    const byTarget = new Map<string, LinkFacts[]>();
    for (const link of allDataLinks(model)) push(byTarget, link.toEntityId, link);
    index.linkedFrom = byTarget;
  }
  return index.linkedFrom.get(entityId) ?? [];
}

function uniqueFieldSets(structure: EntityStructure): string[][] {
  return [
    ...(structure.keys ?? [])
      .filter((key) => key.kind === 'primary' || key.kind === 'unique')
      .map((key) => [...key.fields]),
    ...(structure.indexes ?? []).filter((index) => index.unique).map((index) => [...index.fields]),
  ];
}

function entityFactsOf(model: DatasetModel, entityId: string): EntityFacts | undefined {
  const entry = model.dataEntities.get(entityId);
  if (!entry) return undefined;
  const index = indexOf(model);
  const { entity, store } = entry;
  const snapshots = (store.snapshots ?? []).map((snapshot) =>
    describeSnapshot(model, store.id, snapshot),
  );
  const structures = entityStructures(model, entityId);
  const describedIn = structures.map(({ snapshot }) => snapshot.id);

  // Fields in the order of the first snapshot, then those only other snapshots have.
  const fields: FieldFacts[] = [];
  const byName = new Map<string, FieldFacts>();
  for (const { snapshot, structure } of structures) {
    for (const field of structure.fields ?? []) {
      let facts = byName.get(field.name);
      if (!facts) {
        facts = {
          name: field.name,
          type: field.type,
          nullable: field.nullable ?? true,
          primary: false,
          unique: false,
          indexed: false,
          in: {},
          differences: [],
        };
        if (field.default) facts.default = field.default;
        if (field.description) facts.description = field.description;
        fields.push(facts);
        byName.set(field.name, facts);
      } else if (!facts.description && field.description) {
        facts.description = field.description;
      }
      facts.in[snapshot.id] = field;
    }
  }
  // A structure without a list of fields leaves them unknown, so only listing snapshots count.
  const listing = structures.filter(({ structure }) => structure.fields);
  const first = listing[0]?.snapshot.id;
  for (const field of fields) {
    for (const { snapshot } of listing) {
      const snapshotId = snapshot.id;
      const here = field.in[snapshotId];
      if (!here) {
        field.differences.push({ snapshotId, text: 'missing here' });
        continue;
      }
      const reference = first ? field.in[first] : undefined;
      if (reference && snapshotId !== first && fieldText(reference) !== fieldText(here)) {
        field.differences.push({ snapshotId, text: fieldText(here) });
      }
    }
  }

  const keys = new Map<string, KeyFacts>();
  const indexes = new Map<string, IndexFacts>();
  for (const { snapshot, structure } of structures) {
    for (const key of structure.keys ?? []) {
      const signature = keySignature(key);
      const known = keys.get(signature);
      if (known) {
        known.in.push(snapshot.id);
        continue;
      }
      const facts: KeyFacts = { kind: key.kind, fields: [...key.fields], in: [snapshot.id] };
      if (key.name) facts.name = key.name;
      if (key.references) {
        facts.references = {
          entityId: key.references.entityId,
          fields: [...key.references.fields],
        };
      }
      if (key.description) facts.description = key.description;
      keys.set(signature, facts);
    }
    // An index that keeps its name but changes its definition shows once per definition.
    for (const item of structure.indexes ?? []) {
      const signature = indexSignature(item);
      const known = indexes.get(signature);
      if (known) {
        known.in.push(snapshot.id);
        continue;
      }
      const facts: IndexFacts = {
        name: item.name,
        fields: [...item.fields],
        unique: item.unique ?? false,
        in: [snapshot.id],
      };
      if (item.method) facts.method = item.method;
      if (item.description) facts.description = item.description;
      indexes.set(signature, facts);
    }
  }

  const links = linksOf(model, index, entityId);
  for (const field of fields) {
    field.primary = [...keys.values()].some(
      (key) => key.kind === 'primary' && key.fields.includes(field.name),
    );
    field.unique =
      [...keys.values()].some(
        (key) => key.kind === 'unique' && sameFields(key.fields, [field.name]),
      ) ||
      [...indexes.values()].some((item) => item.unique && sameFields(item.fields, [field.name]));
    field.indexed =
      field.primary ||
      [...keys.values()].some((key) => key.kind !== 'foreign' && key.fields.includes(field.name)) ||
      [...indexes.values()].some((item) => item.fields[0] === field.name);
    // A foreign key wins over a relation on the same field.
    const link =
      links.find((item) => item.enforced && item.fromFields.includes(field.name)) ??
      links.find((item) => item.fromFields.includes(field.name));
    if (link) {
      const position = link.fromFields.indexOf(field.name);
      const target = link.toFields[position] ?? link.toFields[0] ?? '';
      // A key in one snapshot and a relation in another still point the same way.
      const same = links.filter(
        (item) =>
          item.toEntityId === link.toEntityId &&
          item.fromFields.includes(field.name) &&
          item.toFields[item.fromFields.indexOf(field.name)] === target,
      );
      field.pointsTo = {
        entityId: link.toEntityId,
        field: target,
        enforced: link.enforced,
        in: [...new Set(same.flatMap((item) => item.in))],
      };
    }
  }

  const differences: EntityFacts['differences'] = [];
  const firstStructure = structures[0];
  const firstListing = listing[0];
  for (const other of structures.slice(1)) {
    if (!firstStructure) break;
    const difference = compareStructures(firstStructure.structure, other.structure);
    // Fields are compared with the first snapshot that lists them, and only where listed.
    const fieldDifference =
      firstListing && firstListing !== other && other.structure.fields
        ? compareStructures(firstListing.structure, other.structure)
        : undefined;
    const changedIndexes = (other.structure.indexes ?? []).flatMap((item) => {
      const before = firstStructure.structure.indexes?.find((known) => known.name === item.name);
      if (!before || indexSignature(before) === indexSignature(item)) return [];
      const unique = item.unique ? ', unique' : before.unique ? ', not unique' : '';
      return [`Index ${item.name} is on (${item.fields.join(', ')})${unique}`];
    });
    const items = [
      ...(fieldDifference?.fieldsOnlyInFirst ?? []).map((name) => `No field ${name}`),
      ...(fieldDifference?.fieldsOnlyInSecond ?? []).map((name) => `Extra field ${name}`),
      ...(fieldDifference?.changedFields ?? []).map(
        (change) => `${change.name} is ${fieldText(change.second)}, not ${fieldText(change.first)}`,
      ),
      ...difference.keysOnlyInFirst.map((key) => `No ${readableKey(model, key)}`),
      ...difference.keysOnlyInSecond.map((key) => `Extra ${readableKey(model, key)}`),
      ...difference.indexesOnlyInFirst.map((name) => `No index ${name}`),
      ...difference.indexesOnlyInSecond.map((name) => `Extra index ${name}`),
      ...changedIndexes,
    ];
    differences.push({ snapshotId: other.snapshot.id, items });
  }

  const facts: EntityFacts = {
    id: entity.id,
    name: entity.name,
    qualifiedName: entityQualifiedName(model, entityId),
    kind: entity.kind ?? 'entity',
    storeId: store.id,
    storeComponentId: store.componentId,
    storeName: model.components.get(store.componentId)?.name ?? store.id,
    engine: `${store.engine}${store.engineVersion ? ` ${store.engineVersion}` : ''}`,
    snapshots,
    describedIn,
    fieldsListedIn: listing.map(({ snapshot }) => snapshot.id),
    fields,
    keys: [...keys.values()],
    indexes: [...indexes.values()],
    links,
    linkedFrom: linkedFrom(model, index, entityId),
    access: [...entityAccess(model, entityId)],
    differences,
  };
  if (entity.namespace) facts.namespace = entity.namespace;
  if (entity.description) facts.description = entity.description;
  return facts;
}

function storeFactsOf(model: DatasetModel, storeId: string): StoreFacts | undefined {
  const store = model.dataStores.get(storeId);
  if (!store) return undefined;
  const namespaces: StoreFacts['namespaces'] = [];
  for (const entity of store.entities) {
    const name = entity.namespace ?? '';
    const group = namespaces.find((item) => item.name === name);
    if (group) group.entities.push(entity.id);
    else namespaces.push({ name, entities: [entity.id] });
  }
  const users = new Map<string, { componentId: string; mode: AccessMode; entities: string[] }>();
  for (const entity of store.entities) {
    for (const access of entityAccess(model, entity.id)) {
      const user = users.get(access.componentId);
      if (user) {
        user.mode = mergeMode(user.mode, access.mode);
        user.entities.push(entity.id);
      } else {
        users.set(access.componentId, {
          componentId: access.componentId,
          mode: access.mode,
          entities: [entity.id],
        });
      }
    }
  }
  const facts: StoreFacts = {
    id: store.id,
    componentId: store.componentId,
    name: model.components.get(store.componentId)?.name ?? store.id,
    engine: `${store.engine}${store.engineVersion ? ` ${store.engineVersion}` : ''}`,
    entities: store.entities.map((entity) => entity.id),
    namespaces,
    snapshots: (store.snapshots ?? []).map((snapshot) =>
      describeSnapshot(model, store.id, snapshot),
    ),
    users: [...model.components.keys()].flatMap((id) => {
      const user = users.get(id);
      return user ? [user] : [];
    }),
  };
  if (store.description) facts.description = store.description;
  return facts;
}

function mergeMode(a: AccessMode, b: AccessMode): AccessMode {
  return a === b ? a : 'read-write';
}

/** Keys are the same when kind, fields and target agree, whatever else the dataset adds. */
function keySignature(key: Key): string {
  return JSON.stringify([
    key.kind,
    key.fields,
    key.references?.entityId ?? null,
    key.references?.fields ?? null,
  ]);
}

function indexSignature(index: Index): string {
  return JSON.stringify([index.name, index.fields, index.unique ?? false]);
}

function sameFields(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, position) => value === b[position]);
}

function fieldText(field: Field): string {
  return `${field.type}${field.nullable === false ? ', not null' : ''}${field.default ? `, default ${field.default}` : ''}`;
}

/** "foreign (from_wallet_id) → wallets-table (wallet_id)" as "foreign key from_wallet_id → wallets.wallet_id". */
function readableKey(model: DatasetModel, signature: string): string {
  const match = /^(\w+) \(([^)]*)\)(?: → ([\w-]+) \(([^)]*)\))?$/.exec(signature);
  if (!match) return `key ${signature}`;
  const [, kind, fields, target, targetFields] = match;
  if (kind === 'foreign' && target) {
    const name = model.dataEntities.get(target)?.entity.name ?? target;
    return `foreign key ${fields} → ${name}.${targetFields}`;
  }
  const kinds: Record<string, string> = {
    primary: 'primary key',
    unique: 'unique key',
    foreign: 'foreign key',
  };
  return `${kinds[kind ?? ''] ?? `${kind} key`} (${fields})`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shortDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
