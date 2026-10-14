import {
  allDataAccess,
  allDataLinks,
  componentDataAccess,
  dataUsers,
  describeEntity,
  describeStore,
  entityQualifiedName,
  entityReach,
  flowDataAccess,
  storeOfComponent,
  type AccessFacts,
  type AccessMode,
  type DatasetModel,
  type EntityFacts,
  type FlowAccessFacts,
  type LinkFacts,
  type SnapshotFacts,
  type StoreFacts,
} from '@domain-map/core';
import { useModel } from '../app/dataset.tsx';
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
    slotOf: (id) => domainSlot(model, model.components.get(id)?.domainId),
  };
  scopes.set(model, scope);
  return scope;
}

export function useDataScope(): DataScope {
  const { model } = useModel();
  return dataScope(model);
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
