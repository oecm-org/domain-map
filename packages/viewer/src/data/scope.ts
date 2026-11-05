import {
  allDataAccess,
  allDataLinks,
  componentDataAccess,
  componentFits,
  dataUsers,
  describeEntity,
  describeStore,
  entityQualifiedName,
  entityReach,
  filtersInteractions,
  flowDataAccess,
  flowsUsing,
  interactionTouches,
  storeOfComponent,
  type AccessFacts,
  type AccessMode,
  type DatasetModel,
  type EntityFacts,
  type FilterContext,
  type FlowAccessFacts,
  type FlowUse,
  type LinkFacts,
  type SnapshotFacts,
  type StoreFacts,
} from '@domain-map/core';
import { hasActiveFilter, useFilterContext } from '../app/filters.ts';
import { domainSlot } from '../diagram/colors.ts';
import type { DataSelection } from './renderer.ts';

/**
 * The data facts of one model, worked out once and shared by every data view: the stores and
 * tables with their fields, links and users, by ID.
 */
export interface DataScope {
  model: DatasetModel;
  stores: readonly StoreFacts[];
  entities: readonly EntityFacts[];
  links: readonly LinkFacts[];
  access: readonly AccessFacts[];
  /** Components that read or write data, in dataset order. */
  users: readonly string[];
  /** Every snapshot of every store, in dataset order. */
  snapshots: readonly SnapshotFacts[];
  flowAccess: readonly FlowAccessFacts[];
  entity(id: string): EntityFacts | undefined;
  store(id: string): StoreFacts | undefined;
  componentAccess(id: string): readonly AccessFacts[];
  entityReach(id: string): { componentId: string; through: string[] }[];
  storeOfComponent(id: string): string | undefined;
  entityName(id: string): string;
  qualifiedName(id: string): string;
  componentName(id: string): string;
  /** The names of the projects (repositories) a component is built from, none when unknown. */
  projectsOf(componentId: string): string[];
  /** The domain color slot of a component (0 without a domain). */
  slotOf(componentId: string): number;
}

const scopes = new WeakMap<DatasetModel, DataScope>();

export function dataScope(model: DatasetModel): DataScope {
  const known = scopes.get(model);
  if (known) return known;
  const stores = [...model.dataStores.keys()].flatMap((id) => {
    const facts = describeStore(model, id);
    return facts ? [facts] : [];
  });
  const entities = [...model.dataEntities.keys()].flatMap((id) => {
    const facts = describeEntity(model, id);
    return facts ? [facts] : [];
  });
  const byEntity = new Map(entities.map((facts) => [facts.id, facts]));
  const byStore = new Map(stores.map((facts) => [facts.id, facts]));
  let flowAccess: readonly FlowAccessFacts[] | undefined;
  const scope: DataScope = {
    model,
    stores,
    entities,
    links: allDataLinks(model),
    access: allDataAccess(model),
    users: dataUsers(model),
    snapshots: stores.flatMap((store) => store.snapshots),
    get flowAccess() {
      flowAccess ??= flowDataAccess(model);
      return flowAccess;
    },
    entity: (id) => byEntity.get(id),
    store: (id) => byStore.get(id),
    componentAccess: (id) => componentDataAccess(model, id),
    entityReach: (id) => entityReach(model, id),
    storeOfComponent: (id) => storeOfComponent(model, id),
    entityName: (id) => model.dataEntities.get(id)?.entity.name ?? id,
    qualifiedName: (id) => entityQualifiedName(model, id),
    componentName: (id) => model.components.get(id)?.name ?? id,
    projectsOf: (id) =>
      (model.components.get(id)?.repositoryIds ?? []).map(
        (repositoryId) => model.repositories.get(repositoryId)?.name ?? repositoryId,
      ),
    slotOf: (id) => domainSlot(model, model.components.get(id)?.domainId),
  };
  scopes.set(model, scope);
  return scope;
}

/** The data scope with the filters of the address applied: what every data view shows. */
export function useDataScope(): DataScope {
  return filteredDataScope(useFilterContext());
}

const filtered = new WeakMap<FilterContext, DataScope>();

/**
 * The data scope narrowed by the filters. An access counts when one of its interactions fits the
 * environment and protocol criteria and the component or the store fits the domain, kind,
 * technology and coverage criteria. The lists hold the stores with such an access, and those whose
 * own component fits when the filter says nothing about interactions; the lookups answer for
 * every store and table, with only the accesses that count. Without a filter it is the whole
 * scope.
 */
export function filteredDataScope(context: FilterContext): DataScope {
  const whole = dataScope(context.model);
  if (!hasActiveFilter(context.filter)) return whole;
  const known = filtered.get(context);
  if (known) return known;
  const { model } = context;

  const narrow = (access: AccessFacts): AccessFacts | undefined => {
    const store = whole.entity(access.entityId)?.storeComponentId ?? '';
    const interactions = access.interactions.filter((item) => {
      const interaction = model.interactions.get(item.id);
      return (
        interaction !== undefined &&
        interactionTouches(interaction, [access.componentId, store], context)
      );
    });
    if (interactions.length === 0) return undefined;
    if (interactions.length === access.interactions.length) return access;
    const flows = new Map<string, FlowUse>();
    for (const item of interactions)
      for (const flow of flowsUsing(model, item.id))
        if (!flows.has(flow.id)) flows.set(flow.id, flow);
    return {
      ...access,
      mode: interactions.map((item) => item.mode).reduce(mergeMode),
      interactions,
      flows: [...flows.values()],
    };
  };
  const access = whole.access.flatMap((item) => narrow(item) ?? []);
  const narrowed = new Map(access.map((item) => [`${item.componentId} ${item.entityId}`, item]));
  const kept = (item: { componentId: string; entityId: string }) =>
    narrowed.get(`${item.componentId} ${item.entityId}`);

  const used = new Set(access.map((item) => whole.entity(item.entityId)?.storeId));
  const ownFits = (store: StoreFacts) =>
    !filtersInteractions(context.filter) && componentFits(store.componentId, context);
  const shown = new Set(
    whole.stores.filter((store) => used.has(store.id) || ownFits(store)).map((store) => store.id),
  );

  const entityFacts = new Map<string, EntityFacts>();
  const entity = (id: string): EntityFacts | undefined => {
    const known = entityFacts.get(id);
    if (known) return known;
    const facts = whole.entity(id);
    if (!facts) return undefined;
    const visible = (link: LinkFacts) =>
      shownEntity(link.fromEntityId) && shownEntity(link.toEntityId);
    const result: EntityFacts = {
      ...facts,
      access: facts.access.flatMap((item) => kept(item) ?? []),
      links: facts.links.filter(visible),
      linkedFrom: facts.linkedFrom.filter(visible),
    };
    entityFacts.set(id, result);
    return result;
  };
  const shownEntity = (id: string) => shown.has(whole.entity(id)?.storeId ?? '');

  const storeFacts = new Map<string, StoreFacts>();
  const store = (id: string): StoreFacts | undefined => {
    const known = storeFacts.get(id);
    if (known) return known;
    const facts = whole.store(id);
    if (!facts) return undefined;
    const users = new Map<string, { componentId: string; mode: AccessMode; entities: string[] }>();
    for (const entityId of facts.entities)
      for (const item of entity(entityId)?.access ?? []) {
        const user = users.get(item.componentId);
        if (user) {
          user.mode = mergeMode(user.mode, item.mode);
          user.entities.push(entityId);
        } else
          users.set(item.componentId, {
            componentId: item.componentId,
            mode: item.mode,
            entities: [entityId],
          });
      }
    const result: StoreFacts = {
      ...facts,
      users: facts.users.flatMap((user) => users.get(user.componentId) ?? []),
    };
    storeFacts.set(id, result);
    return result;
  };

  const stores = whole.stores
    .filter((item) => shown.has(item.id))
    .flatMap((item) => store(item.id) ?? []);
  const scope: DataScope = {
    ...whole,
    stores,
    entities: whole.entities
      .filter((item) => shown.has(item.storeId))
      .flatMap((item) => entity(item.id) ?? []),
    links: whole.links.filter(
      (link) => shownEntity(link.fromEntityId) && shownEntity(link.toEntityId),
    ),
    access,
    users: whole.users.filter((id) => access.some((item) => item.componentId === id)),
    snapshots: stores.flatMap((item) => item.snapshots),
    get flowAccess() {
      return whole.flowAccess.flatMap((item) => {
        const components = item.components.filter((id) =>
          kept({ componentId: id, entityId: item.entityId }),
        );
        return components.length > 0 ? [{ ...item, components }] : [];
      });
    },
    entity,
    store,
    componentAccess: (id) => whole.componentAccess(id).flatMap((item) => kept(item) ?? []),
    entityReach: (id) =>
      whole.entityReach(id).flatMap((item) => {
        const through = item.through.filter((user) => kept({ componentId: user, entityId: id }));
        return through.length > 0 ? [{ ...item, through }] : [];
      }),
  };
  filtered.set(context, scope);
  return scope;
}

/** What is left of the stores of the whole dataset under the filters, for the page to say. */
export function hiddenStores(context: FilterContext): { shown: number; total: number } {
  return {
    shown: filteredDataScope(context).stores.length,
    total: dataScope(context.model).stores.length,
  };
}

function mergeMode(a: AccessMode, b: AccessMode): AccessMode {
  return a === b ? a : 'read-write';
}

/** A click on a data-store component shows its store; other components show themselves. */
export function dataSelectionFor(scope: DataScope, componentId: string): DataSelection {
  const storeId = scope.storeOfComponent(componentId);
  return storeId ? { type: 'store', id: storeId } : { type: 'component', id: componentId };
}

/** The store a selection belongs to, if any. */
export function storeOfSelection(
  scope: DataScope,
  selection: DataSelection | undefined,
): string | undefined {
  if (selection?.type === 'store') return selection.id;
  if (selection?.type === 'entity') return scope.entity(selection.id)?.storeId;
  return undefined;
}

export function modeText(mode: AccessMode): string {
  return mode === 'read' ? 'reads' : mode === 'write' ? 'writes' : 'reads and writes';
}

export function modeLetters(mode: AccessMode): string {
  return mode === 'read' ? 'R' : mode === 'write' ? 'W' : 'RW';
}
