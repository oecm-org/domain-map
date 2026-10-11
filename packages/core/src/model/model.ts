import type {
  Component,
  Contradiction,
  DataEntity,
  DataStore,
  Dataset,
  Deployment,
  DeploymentResource,
  Document,
  Domain,
  Environment,
  Evidence,
  Flow,
  GlossaryTerm,
  Interaction,
  Repository,
} from '@domain-map/schema';

/**
 * A read-only, indexed view of a validated dataset. Every view in the viewer is derived from
 * this model; nothing in it is invented beyond what the dataset records.
 */
export interface DatasetModel {
  readonly dataset: Dataset;
  readonly components: ReadonlyMap<string, Component>;
  readonly interactions: ReadonlyMap<string, Interaction>;
  readonly domains: ReadonlyMap<string, Domain>;
  readonly environments: ReadonlyMap<string, Environment>;
  readonly repositories: ReadonlyMap<string, Repository>;
  readonly deploymentResources: ReadonlyMap<string, DeploymentResource>;
  readonly documents: ReadonlyMap<string, Document>;
  readonly flows: ReadonlyMap<string, Flow>;
  readonly dataStores: ReadonlyMap<string, DataStore>;
  readonly dataEntities: ReadonlyMap<string, { entity: DataEntity; store: DataStore }>;
  readonly glossary: ReadonlyMap<string, GlossaryTerm>;
  /** Interactions sent by each component, in dataset order. */
  readonly outgoing: ReadonlyMap<string, readonly Interaction[]>;
  /** Interactions received by each component, in dataset order. */
  readonly incoming: ReadonlyMap<string, readonly Interaction[]>;
  /** Logical children of each component (by parentId). */
  readonly childComponents: ReadonlyMap<string, readonly string[]>;
  /** Nested deployment resources (by parentId). */
  readonly childResources: ReadonlyMap<string, readonly string[]>;
  readonly deploymentsByComponent: ReadonlyMap<string, readonly Deployment[]>;
  readonly deploymentsByResource: ReadonlyMap<string, readonly Deployment[]>;
  readonly evidenceBySubject: ReadonlyMap<string, readonly Evidence[]>;
  readonly contradictionsBySubject: ReadonlyMap<string, readonly Contradiction[]>;
  /** Glossary terms that mention each object. */
  readonly termsBySubject: ReadonlyMap<string, readonly GlossaryTerm[]>;
}

export function buildModel(dataset: Dataset): DatasetModel {
  const byId = <T extends { id: string }>(items: readonly T[] | undefined) =>
    new Map((items ?? []).map((item) => [item.id, item]));

  const outgoing = new Map<string, Interaction[]>();
  const incoming = new Map<string, Interaction[]>();
  for (const interaction of dataset.interactions ?? []) {
    push(outgoing, interaction.sourceId, interaction);
    push(incoming, interaction.targetId, interaction);
  }

  const childComponents = new Map<string, string[]>();
  for (const component of dataset.components ?? []) {
    if (component.parentId) push(childComponents, component.parentId, component.id);
  }
  const childResources = new Map<string, string[]>();
  for (const resource of dataset.deploymentResources ?? []) {
    if (resource.parentId) push(childResources, resource.parentId, resource.id);
  }

  const deploymentsByComponent = new Map<string, Deployment[]>();
  const deploymentsByResource = new Map<string, Deployment[]>();
  for (const deployment of dataset.deployments ?? []) {
    push(deploymentsByComponent, deployment.componentId, deployment);
    push(deploymentsByResource, deployment.resourceId, deployment);
  }

  const evidenceBySubject = new Map<string, Evidence[]>();
  for (const evidence of dataset.evidence ?? [])
    push(evidenceBySubject, evidence.subjectId, evidence);
  const contradictionsBySubject = new Map<string, Contradiction[]>();
  for (const item of dataset.contradictions ?? [])
    push(contradictionsBySubject, item.subjectId, item);
  const termsBySubject = new Map<string, GlossaryTerm[]>();
  for (const term of dataset.glossary ?? []) {
    for (const id of term.relatedIds ?? []) push(termsBySubject, id, term);
  }

  const dataEntities = new Map<string, { entity: DataEntity; store: DataStore }>();
  for (const store of dataset.dataStores ?? []) {
    for (const entity of store.entities) dataEntities.set(entity.id, { entity, store });
  }

  return {
    dataset,
    components: byId(dataset.components),
    interactions: byId(dataset.interactions),
    domains: byId(dataset.domains),
    environments: byId(dataset.environments),
    repositories: byId(dataset.repositories),
    deploymentResources: byId(dataset.deploymentResources),
    documents: byId(dataset.documents),
    flows: byId(dataset.flows),
    dataStores: byId(dataset.dataStores),
    dataEntities,
    glossary: byId(dataset.glossary),
    outgoing,
    incoming,
    childComponents,
    childResources,
    deploymentsByComponent,
    deploymentsByResource,
    evidenceBySubject,
    contradictionsBySubject,
    termsBySubject,
  };
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
