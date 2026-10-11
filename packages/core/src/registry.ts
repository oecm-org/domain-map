import type { Dataset } from '@domain-map/schema';
import { createDiagnostic, type Diagnostic } from './diagnostics.ts';
import { joinPointer } from './pointer.ts';

/** Top-level collections whose items carry dataset-wide unique IDs, with their entity type. */
export const COLLECTIONS = {
  glossary: 'glossaryTerm',
  domains: 'domain',
  environments: 'environment',
  repositories: 'repository',
  components: 'component',
  deploymentResources: 'deploymentResource',
  deployments: 'deployment',
  interactions: 'interaction',
  relationships: 'relationship',
  flows: 'flow',
  documents: 'document',
  dataStores: 'dataStore',
  sources: 'source',
  discoveryRuns: 'discoveryRun',
  evidence: 'evidence',
  contradictions: 'contradiction',
} as const;

export type CollectionKey = keyof typeof COLLECTIONS;

function isCollectionKey(key: string): key is CollectionKey {
  return Object.hasOwn(COLLECTIONS, key);
}
export type EntityType = (typeof COLLECTIONS)[CollectionKey] | 'dataEntity' | 'dataSnapshot';

const LABELS: Record<EntityType, string> = {
  glossaryTerm: 'glossary term',
  domain: 'domain',
  environment: 'environment',
  repository: 'repository',
  component: 'component',
  deploymentResource: 'deployment resource',
  deployment: 'deployment',
  interaction: 'interaction',
  relationship: 'relationship',
  flow: 'flow',
  document: 'document',
  dataStore: 'data store',
  dataEntity: 'data entity',
  dataSnapshot: 'data snapshot',
  source: 'source',
  discoveryRun: 'discovery run',
  evidence: 'evidence record',
  contradiction: 'contradiction',
};

export function entityLabel(type: EntityType): string {
  return LABELS[type];
}

/** The label with an indefinite article, for example "an environment". */
export function entityLabelWithArticle(type: EntityType): string {
  const label = LABELS[type];
  return /^[aeiou]/.test(label) ? `an ${label}` : `a ${label}`;
}

export interface RegistryEntry {
  id: string;
  type: EntityType;
  /** JSON Pointer of the object. */
  path: string;
  formerIds: readonly string[];
  /** For data entities and snapshots, the data store they belong to. */
  ownerId?: string;
}

export interface Registry {
  byId: ReadonlyMap<string, RegistryEntry>;
  /** Maps each former ID to the object that now carries it. */
  byFormerId: ReadonlyMap<string, RegistryEntry>;
}

interface Identified {
  id: string;
  formerIds?: string[];
}

/** Collects all dataset-wide IDs and reports duplicates and conflicting former IDs. */
export function buildRegistry(dataset: Dataset): { registry: Registry; diagnostics: Diagnostic[] } {
  const byId = new Map<string, RegistryEntry>();
  const byFormerId = new Map<string, RegistryEntry>();
  const diagnostics: Diagnostic[] = [];

  const add = (item: Identified, type: EntityType, path: string, ownerId?: string) => {
    const entry: RegistryEntry = { id: item.id, type, path, formerIds: item.formerIds ?? [] };
    if (ownerId !== undefined) entry.ownerId = ownerId;
    const existing = byId.get(item.id);
    if (existing) {
      diagnostics.push(
        createDiagnostic(
          'duplicate-id',
          joinPointer(path, 'id'),
          `ID '${item.id}' is already used by the ${entityLabel(existing.type)} at ${existing.path}`,
          joinPointer(existing.path, 'id'),
        ),
      );
      return;
    }
    byId.set(item.id, entry);
  };

  // Objects are visited in document order, so the later of two duplicates is reported.
  for (const key of Object.keys(dataset).filter(isCollectionKey)) {
    if (key === 'dataStores') {
      dataset.dataStores?.forEach((store, storeIndex) => {
        const storePath = joinPointer('', 'dataStores', storeIndex);
        add(store, 'dataStore', storePath);
        store.entities.forEach((entity, index) =>
          add(entity, 'dataEntity', joinPointer(storePath, 'entities', index), store.id),
        );
        store.snapshots?.forEach((snapshot, index) =>
          add(snapshot, 'dataSnapshot', joinPointer(storePath, 'snapshots', index), store.id),
        );
      });
      continue;
    }
    const items = (dataset[key] ?? []) as readonly Identified[];
    items.forEach((item, index) => add(item, COLLECTIONS[key], joinPointer('', key, index)));
  }

  for (const entry of byId.values()) {
    entry.formerIds.forEach((formerId, index) => {
      const path = joinPointer(entry.path, 'formerIds', index);
      const live = byId.get(formerId);
      const claimed = byFormerId.get(formerId);
      if (live) {
        diagnostics.push(
          createDiagnostic(
            'former-id-conflict',
            path,
            `former ID '${formerId}' is still used by the ${entityLabel(live.type)} at ${live.path}`,
            joinPointer(live.path, 'id'),
          ),
        );
      } else if (claimed && claimed !== entry) {
        diagnostics.push(
          createDiagnostic(
            'former-id-conflict',
            path,
            `former ID '${formerId}' is also listed by the ${entityLabel(claimed.type)} at ${claimed.path}`,
            claimed.path,
          ),
        );
      } else {
        byFormerId.set(formerId, entry);
      }
    });
  }

  return { registry: { byId, byFormerId }, diagnostics };
}
