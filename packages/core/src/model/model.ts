import type {
  Component,
  DataEntity,
  DataStore,
  Dataset,
  Deployment,
  LogSource,
  DeploymentResource,
  Document,
  Domain,
  Environment,
  Flow,
  GlossaryTerm,
  Interaction,
  Repository,
  Source,
  System,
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
  readonly systems: ReadonlyMap<string, System>;
  readonly deploymentResources: ReadonlyMap<string, DeploymentResource>;
  readonly documents: ReadonlyMap<string, Document>;
  readonly flows: ReadonlyMap<string, Flow>;
  readonly dataStores: ReadonlyMap<string, DataStore>;
  readonly dataEntities: ReadonlyMap<string, { entity: DataEntity; store: DataStore }>;
  readonly glossary: ReadonlyMap<string, GlossaryTerm>;
  readonly sources: ReadonlyMap<string, Source>;
  /** Interactions sent by each component, in dataset order. */
  readonly outgoing: ReadonlyMap<string, readonly Interaction[]>;
  /** Interactions received by each component, in dataset order. */
  readonly incoming: ReadonlyMap<string, readonly Interaction[]>;
  /** The components of each system, in dataset order. */
  readonly componentsBySystem: ReadonlyMap<string, readonly string[]>;
  /** Logical children of each component (by parentId). */
  readonly childComponents: ReadonlyMap<string, readonly string[]>;
  /** Nested deployment resources (by parentId). */
  readonly childResources: ReadonlyMap<string, readonly string[]>;
  readonly deploymentsByComponent: ReadonlyMap<string, readonly Deployment[]>;
  readonly deploymentsByResource: ReadonlyMap<string, readonly Deployment[]>;
  readonly logSources: ReadonlyMap<string, LogSource>;
  /** The log sources each component writes to, in dataset order. */
  readonly logSourcesByComponent: ReadonlyMap<string, readonly LogSource[]>;
  /** The components whose documentation names each document, in dataset order. */
  readonly documentedBy: ReadonlyMap<string, readonly string[]>;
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
  const componentsBySystem = new Map<string, string[]>();
  for (const component of dataset.components ?? []) {
    if (component.parentId) push(childComponents, component.parentId, component.id);
    if (component.systemId) push(componentsBySystem, component.systemId, component.id);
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

  const logSourcesByComponent = new Map<string, LogSource[]>();
  for (const source of dataset.logSources ?? []) {
    for (const componentId of new Set(source.writers.map((writer) => writer.componentId)))
      push(logSourcesByComponent, componentId, source);
  }

  const documentedBy = new Map<string, string[]>();
  for (const component of dataset.components ?? []) {
    for (const documentId of new Set(component.documentation?.map((item) => item.documentId)))
      push(documentedBy, documentId, component.id);
  }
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
    systems: byId(dataset.systems),
    deploymentResources: byId(dataset.deploymentResources),
    documents: byId(dataset.documents),
    flows: byId(dataset.flows),
    dataStores: byId(dataset.dataStores),
    dataEntities,
    glossary: byId(dataset.glossary),
    sources: byId(dataset.sources),
    outgoing,
    incoming,
    componentsBySystem,
    childComponents,
    childResources,
    deploymentsByComponent,
    deploymentsByResource,
    logSources: byId(dataset.logSources),
    logSourcesByComponent,
    documentedBy,
    termsBySubject,
  };
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}
