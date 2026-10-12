// Data structure logic that works on any model: entities with their fields, keys, indexes and
// links, which snapshots describe them and how those differ, and who reads and writes them.
import {
  compareStructures,
  entityStructures,
  entityUsage,
  flattenSteps,
  ORIGIN_BASIS,
  type Basis,
  type DataSnapshot,
  type DatasetModel,
  type EntityStructure,
  type Field,
  type Flow,
  type Index,
  type Key,
} from '@domain-map/core';

export type Mode = 'read' | 'write' | 'read-write';

/** One source of an entity's structure, such as the migrations or a production export. */
export interface SnapshotInfo {
  id: string;
  storeId: string;
  origin: DataSnapshot['origin'];
  basis: Basis;
  /** A short name, such as "Migrations" or "Production export". */
  label: string;
  /** What the snapshot stands for, such as "expected state" or "captured 5 Oct 2026". */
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

export interface AccessFacts {
  componentId: string;
  entityId: string;
  mode: Mode;
  interactions: { id: string; name: string; protocol: string; mode: Mode }[];
  /** Flows with a step that uses one of the interactions, directly or in a subflow. */
  flows: { id: string; name: string; via?: string }[];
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
  snapshots: SnapshotInfo[];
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

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shortDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function snapshotInfo(model: DatasetModel, storeId: string, snapshot: DataSnapshot) {
  const environment = snapshot.environmentId
    ? (model.environments.get(snapshot.environmentId)?.name ?? snapshot.environmentId)
    : undefined;
  const label =
    snapshot.origin === 'migrations'
      ? 'Migrations'
      : snapshot.origin === 'export'
        ? `${environment ?? 'Database'} export`
        : snapshot.origin === 'documentation'
          ? 'Documentation'
          : 'Inferred';
  const note =
    snapshot.origin === 'migrations'
      ? 'the structure the scripts should produce'
      : snapshot.origin === 'export'
        ? snapshot.capturedAt
          ? `captured ${shortDate(snapshot.capturedAt)}`
          : 'captured from the database'
        : snapshot.origin === 'documentation'
          ? 'as the team documents it'
          : 'inferred from code or traffic';
  const info: SnapshotInfo = {
    id: snapshot.id,
    storeId,
    origin: snapshot.origin,
    basis: ORIGIN_BASIS[snapshot.origin],
    label,
    note,
  };
  if (snapshot.description) info.description = snapshot.description;
  return info;
}

/** Every entity of every store, in dataset order. */
export function entityIds(model: DatasetModel): string[] {
  return [...model.dataEntities.keys()];
}

export function entityName(model: DatasetModel, id: string): string {
  return model.dataEntities.get(id)?.entity.name ?? id;
}

export function qualifiedName(model: DatasetModel, id: string): string {
  const entity = model.dataEntities.get(id)?.entity;
  if (!entity) return id;
  return entity.namespace ? `${entity.namespace}.${entity.name}` : entity.name;
}

/**
 * Flows that use an interaction, directly or inside a subflow at any depth, with the
 * outermost subflow on the way named.
 */
export function flowsUsing(
  model: DatasetModel,
  interactionId: string,
): { id: string; name: string; via?: string }[] {
  const direct = (flow: Flow) =>
    flattenSteps(flow.steps).some(
      ({ step }) => step.type === 'interaction' && step.interactionId === interactionId,
    );
  const subflows = (flow: Flow) =>
    flattenSteps(flow.steps).flatMap(({ step }) => (step.type === 'subflow' ? [step.flowId] : []));
  // Core rejects cycles of subflows; the visited set keeps a broken dataset from looping.
  const reaches = (id: string, seen: Set<string>): boolean => {
    if (seen.has(id)) return false;
    seen.add(id);
    const inner = model.flows.get(id);
    return (
      inner !== undefined && (direct(inner) || subflows(inner).some((next) => reaches(next, seen)))
    );
  };
  const found: { id: string; name: string; via?: string }[] = [];
  for (const flow of model.flows.values()) {
    if (direct(flow)) {
      found.push({ id: flow.id, name: flow.name });
      continue;
    }
    const seen = new Set([flow.id]);
    const via = subflows(flow).find((id) => reaches(id, seen));
    if (via) found.push({ id: flow.id, name: flow.name, via: model.flows.get(via)?.name ?? via });
  }
  return found;
}

function mergeMode(a: Mode | undefined, b: Mode): Mode {
  if (!a || a === b) return b;
  return 'read-write';
}

export function reads(mode: Mode): boolean {
  return mode !== 'write';
}

export function writes(mode: Mode): boolean {
  return mode !== 'read';
}

/** Who reads and who writes an entity: one entry per component, in dataset order. */
export function entityAccess(model: DatasetModel, entityId: string): AccessFacts[] {
  const byComponent = new Map<string, AccessFacts>();
  for (const { interaction, mode } of entityUsage(model, entityId)) {
    const access = byComponent.get(interaction.sourceId) ?? {
      componentId: interaction.sourceId,
      entityId,
      mode: mode as Mode,
      interactions: [],
      flows: [],
    };
    byComponent.set(interaction.sourceId, access);
    access.mode = mergeMode(access.interactions.length ? access.mode : undefined, mode as Mode);
    access.interactions.push({
      id: interaction.id,
      name: interaction.name ?? interaction.id,
      protocol: interaction.protocol,
      mode: mode as Mode,
    });
    for (const flow of flowsUsing(model, interaction.id)) {
      if (!access.flows.some((known) => known.id === flow.id)) access.flows.push(flow);
    }
  }
  return [...byComponent.values()];
}

/** Every access of every entity: the cells of a CRUD matrix. */
export function allAccess(model: DatasetModel): AccessFacts[] {
  return entityIds(model).flatMap((id) => entityAccess(model, id));
}

/** The entities a component reads or writes. */
export function componentAccess(model: DatasetModel, componentId: string): AccessFacts[] {
  return allAccess(model).filter((access) => access.componentId === componentId);
}

/** Components that touch data, in dataset order. */
export function dataUsers(model: DatasetModel): string[] {
  const users = new Set(allAccess(model).map((access) => access.componentId));
  return [...model.components.keys()].filter((id) => users.has(id));
}

const RELAYS = new Set(['channel', 'broker']);

/**
 * Components that call or send to a component that reads or writes the entity, without
 * touching it themselves: the next ring out, for seeing who a change may reach. Channels and
 * brokers only pass messages on, so their senders count instead.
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
export function flowAccess(
  model: DatasetModel,
): { flowId: string; entityId: string; mode: Mode; components: string[]; via?: string }[] {
  const cells = new Map<
    string,
    { flowId: string; entityId: string; mode: Mode; components: string[]; via?: string }
  >();
  for (const entityId of entityIds(model)) {
    for (const { interaction, mode } of entityUsage(model, entityId)) {
      for (const flow of flowsUsing(model, interaction.id)) {
        const key = `${flow.id}|${entityId}`;
        const cell = cells.get(key);
        if (cell) {
          cell.mode = mergeMode(cell.mode, mode as Mode);
          if (!cell.components.includes(interaction.sourceId))
            cell.components.push(interaction.sourceId);
          if (cell.via && !flow.via) delete cell.via;
        } else {
          const created: {
            flowId: string;
            entityId: string;
            mode: Mode;
            components: string[];
            via?: string;
          } = {
            flowId: flow.id,
            entityId,
            mode: mode as Mode,
            components: [interaction.sourceId],
          };
          if (flow.via) created.via = flow.via;
          cells.set(key, created);
        }
      }
    }
  }
  return [...cells.values()];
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
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function fieldText(field: Field): string {
  return `${field.type}${field.nullable === false ? ', not null' : ''}${field.default ? `, default ${field.default}` : ''}`;
}

/** Links (foreign keys and relations) that start at one entity, merged across snapshots. */
function linksOf(model: DatasetModel, entityId: string): LinkFacts[] {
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
  return [...links.values()];
}

/** Every link between entities in the dataset. */
export function allLinks(model: DatasetModel): LinkFacts[] {
  return entityIds(model).flatMap((id) => linksOf(model, id));
}

function uniqueFieldSets(structure: EntityStructure): string[][] {
  return [
    ...(structure.keys ?? [])
      .filter((key) => key.kind === 'primary' || key.kind === 'unique')
      .map((key) => [...key.fields]),
    ...(structure.indexes ?? []).filter((index) => index.unique).map((index) => [...index.fields]),
  ];
}

/** Everything the prototypes show about one entity, taken from the dataset. */
export function describeEntity(model: DatasetModel, entityId: string): EntityFacts | undefined {
  const entry = model.dataEntities.get(entityId);
  if (!entry) return undefined;
  const { entity, store } = entry;
  const snapshots = (store.snapshots ?? []).map((snapshot) =>
    snapshotInfo(model, store.id, snapshot),
  );
  const structures = entityStructures(model, entityId);
  const describedIn = structures.map(({ snapshot }) => snapshot.id);

  // Fields in the order of the first snapshot, then those only other snapshots have.
  const fields: FieldFacts[] = [];
  for (const { snapshot, structure } of structures) {
    for (const field of structure.fields ?? []) {
      let facts = fields.find((known) => known.name === field.name);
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
    for (const index of structure.indexes ?? []) {
      const signature = indexSignature(index);
      const known = indexes.get(signature);
      if (known) {
        known.in.push(snapshot.id);
        continue;
      }
      const facts: IndexFacts = {
        name: index.name,
        fields: [...index.fields],
        unique: index.unique ?? false,
        in: [snapshot.id],
      };
      if (index.method) facts.method = index.method;
      if (index.description) facts.description = index.description;
      indexes.set(signature, facts);
    }
  }

  const links = linksOf(model, entityId);
  for (const field of fields) {
    field.primary = [...keys.values()].some(
      (key) => key.kind === 'primary' && key.fields.includes(field.name),
    );
    field.unique =
      [...keys.values()].some(
        (key) => key.kind === 'unique' && sameFields(key.fields, [field.name]),
      ) ||
      [...indexes.values()].some((index) => index.unique && sameFields(index.fields, [field.name]));
    field.indexed =
      field.primary ||
      [...keys.values()].some((key) => key.kind !== 'foreign' && key.fields.includes(field.name)) ||
      [...indexes.values()].some((index) => index.fields[0] === field.name);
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
    const changedIndexes = (other.structure.indexes ?? []).flatMap((index) => {
      const before = firstStructure.structure.indexes?.find((item) => item.name === index.name);
      if (!before || indexSignature(before) === indexSignature(index)) return [];
      const unique = index.unique ? ', unique' : before.unique ? ', not unique' : '';
      return [`Index ${index.name} is on (${index.fields.join(', ')})${unique}`];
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
    qualifiedName: qualifiedName(model, entityId),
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
    linkedFrom: allLinks(model).filter((link) => link.toEntityId === entityId),
    access: entityAccess(model, entityId),
    differences,
  };
  if (entity.namespace) facts.namespace = entity.namespace;
  if (entity.description) facts.description = entity.description;
  return facts;
}

/** "foreign (from_wallet_id) → wallets-table (wallet_id)" as "foreign key from_wallet_id → wallets". */
function readableKey(model: DatasetModel, signature: string): string {
  const match = /^(\w+) \(([^)]*)\)(?: → ([\w-]+) \(([^)]*)\))?$/.exec(signature);
  if (!match) return `key ${signature}`;
  const [, kind, fields, target, targetFields] = match;
  if (kind === 'foreign' && target) {
    return `foreign key ${fields} → ${entityName(model, target)}.${targetFields}`;
  }
  const kinds: Record<string, string> = {
    primary: 'primary key',
    unique: 'unique key',
    foreign: 'foreign key',
  };
  return `${kinds[kind ?? ''] ?? `${kind} key`} (${fields})`;
}

export interface StoreFacts {
  id: string;
  componentId: string;
  name: string;
  engine: string;
  description?: string;
  entities: string[];
  namespaces: { name: string; entities: string[] }[];
  snapshots: SnapshotInfo[];
  /** Components that read or write any of its entities. */
  users: { componentId: string; mode: Mode; entities: string[] }[];
}

export function describeStore(model: DatasetModel, storeId: string): StoreFacts | undefined {
  const store = model.dataStores.get(storeId);
  if (!store) return undefined;
  const namespaces: StoreFacts['namespaces'] = [];
  for (const entity of store.entities) {
    const name = entity.namespace ?? '';
    const group = namespaces.find((item) => item.name === name);
    if (group) group.entities.push(entity.id);
    else namespaces.push({ name, entities: [entity.id] });
  }
  const users = new Map<string, { componentId: string; mode: Mode; entities: string[] }>();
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
    snapshots: (store.snapshots ?? []).map((snapshot) => snapshotInfo(model, store.id, snapshot)),
    users: [...model.components.keys()].flatMap((id) => {
      const user = users.get(id);
      return user ? [user] : [];
    }),
  };
  if (store.description) facts.description = store.description;
  return facts;
}

/** The store that a data-store component holds, if any. */
export function storeOfComponent(model: DatasetModel, componentId: string): string | undefined {
  return [...model.dataStores.values()].find((store) => store.componentId === componentId)?.id;
}

export function modeText(mode: Mode): string {
  return mode === 'read' ? 'reads' : mode === 'write' ? 'writes' : 'reads and writes';
}

export function modeLetters(mode: Mode): string {
  return mode === 'read' ? 'R' : mode === 'write' ? 'W' : 'RW';
}
