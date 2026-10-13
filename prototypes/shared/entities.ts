import { model } from './data.ts';
import * as logic from './datalogic.ts';

export type {
  AccessFacts,
  EntityFacts,
  FieldFacts,
  IndexFacts,
  KeyFacts,
  LinkFacts,
  Mode,
  SnapshotInfo,
  StoreFacts,
} from './datalogic.ts';
export { modeLetters, modeText, reads, writes } from './datalogic.ts';

/** The data structures of the demo dataset, bound to its model for the prototypes. */
export const stores = [...model.dataStores.values()].map((store) => {
  const facts = logic.describeStore(model, store.id);
  if (!facts) throw new Error(`Unknown store ${store.id}`);
  return facts;
});

export const entities = logic.entityIds(model).map((id) => {
  const facts = logic.describeEntity(model, id);
  if (!facts) throw new Error(`Unknown entity ${id}`);
  return facts;
});

const byId = new Map(entities.map((facts) => [facts.id, facts]));

export function entity(id: string): logic.EntityFacts | undefined {
  return byId.get(id);
}

export function store(id: string): logic.StoreFacts | undefined {
  return stores.find((item) => item.id === id);
}

export const links = logic.allLinks(model);
export const access = logic.allAccess(model);
export const dataUsers = logic.dataUsers(model);
export const entityName = (id: string) => logic.entityName(model, id);
export const qualifiedName = (id: string) => logic.qualifiedName(model, id);
export const componentAccess = (id: string) => logic.componentAccess(model, id);
export const entityReach = (id: string) => logic.entityReach(model, id);
export const flowAccess = logic.flowAccess(model);
export const storeOfComponent = (id: string) => logic.storeOfComponent(model, id);
export const componentName = (id: string) => model.components.get(id)?.name ?? id;

/** Every snapshot of every store, in dataset order. */
export const snapshots = stores.flatMap((item) => item.snapshots);
