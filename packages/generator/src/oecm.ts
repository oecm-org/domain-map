import type * as View from '@domain-map/core';
import type { Oecm } from '@domain-map/core';

/** The step members that every kind of step has. */
type StepBase = Pick<View.Step, 'id' | 'environmentIds' | 'exceptEnvironmentIds'>;

/**
 * Writes a model that the generator built in the shape of DomainMap's view model as an OECM 1.0
 * model, so that reading it gives the same views. Identifiers stay as they are, in the root
 * namespace; external systems become systems, the rest components.
 */
export function toOecm(dataset: View.Dataset): Oecm.OecmModel {
  const info = dataset.dataset;
  const model: Oecm.OecmModel = clean({
    oecm: '1.0',
    id: info.id,
    name: info.name,
    description: info.description,
    revision: info.revision,
    generatedAt: info.generatedAt,
    generator: info.generator && clean({ ...info.generator }),
    ...extensions(info),
    ...extensions(dataset),
  });

  const topics = new Map<string, string>();
  for (const term of dataset.glossary ?? [])
    for (const topic of term.topics ?? [])
      if (!topics.has(topic)) topics.set(topic, `topic-${slug(topic)}`);
  if (topics.size > 0)
    model.topics = Object.fromEntries([...topics].map(([name, id]) => [id, { name }]));
  model.terms = collection(dataset.glossary, (term) =>
    clean<Oecm.Term>({
      name: term.term,
      definition: term.definition,
      aliases: term.synonyms,
      about: term.relatedIds,
      topics: term.topics?.map((topic) => topics.get(topic) ?? `topic-${slug(topic)}`),
      scope: term.scope,
      level: term.level,
      formerIds: term.formerIds,
      ...extensions(term),
    }),
  );
  model.domains = collection(dataset.domains, (domain) =>
    clean<Oecm.Domain>({
      name: domain.name,
      description: domain.description,
      parent: domain.parentId,
      tags: domain.tags,
      formerIds: domain.formerIds,
      ...extensions(domain),
    }),
  );
  model.environments = collection(dataset.environments, (environment) =>
    clean<Oecm.Environment>({
      name: environment.name,
      kind: environment.kind,
      description: environment.description,
      formerIds: environment.formerIds,
      ...extensions(environment),
    }),
  );
  model.repositories = collection(dataset.repositories, (repository) =>
    clean<Oecm.Repository>({
      name: repository.name,
      url: repository.url,
      defaultBranch: repository.defaultBranch,
      description: repository.description,
      tags: repository.tags,
      formerIds: repository.formerIds,
      ...extensions(repository),
    }),
  );

  // An external system is an OECM system, unless it is peripheral, which only components are.
  const isExternal = (item: View.Component) => item.kind === 'external-system' && !item.peripheral;
  const external = (dataset.components ?? []).filter(isExternal);
  const components = (dataset.components ?? []).filter((item) => !isExternal(item));
  model.systems = collection(
    [
      ...(dataset.systems ?? []).map((system) =>
        clean<Oecm.System & { id: string }>({
          id: system.id,
          name: system.name,
          summary: system.purpose,
          description: system.description,
          domain: system.domainId,
          repositories: system.repositoryIds,
          aliases: system.aliases,
          citations: citations(system.sourceIds),
          links: links(system.links),
          tags: system.tags,
          formerIds: system.formerIds,
          ...extensions(system),
        }),
      ),
      ...external.map((component) =>
        clean<Oecm.System & { id: string }>({
          id: component.id,
          ...componentMembers(component),
          external: true,
        }),
      ),
    ],
    ({ id: _id, ...system }) => system,
  );
  model.components = collection(components, (component) =>
    clean<Oecm.Component>({
      ...componentMembers(component),
      kind: component.kind,
      system: component.systemId,
      parent: component.parentId,
      technologies: technologies(component.technology),
      responsibilities: component.responsibilities,
      infrastructureNames: component.infrastructureIds,
      peripheral: component.peripheral,
      codenames: component.codenames,
    }),
  );

  model.resources = collection(dataset.deploymentResources, (resource) =>
    clean<Oecm.Resource>({
      name: resource.name,
      kind: resource.kind,
      provider: resource.provider,
      parent: resource.parentId,
      environment: resource.environmentId,
      description: resource.description,
      infrastructureNames: resource.infrastructureIds,
      tags: resource.tags,
      formerIds: resource.formerIds,
      ...extensions(resource),
    }),
  );
  const systemIds = new Set(external.map((item) => item.id));
  model.deployments = collection(dataset.deployments, (deployment) =>
    clean<Oecm.Deployment>({
      [systemIds.has(deployment.componentId) ? 'system' : 'component']: deployment.componentId,
      resources: [deployment.resourceId],
      environment: deployment.environmentId,
      version: deployment.version,
      description: deployment.description,
      ...extensions(deployment),
    }),
  );
  model.logSources = collection(dataset.logSources, (source) =>
    clean<Oecm.LogSource>({
      platform: source.system,
      storage: source.kind,
      field: source.field,
      writers: source.writers.map((writer) =>
        clean<Oecm.LogWriter>({ subject: writer.componentId, value: writer.value }),
      ),
      locations: source.names.map((name) =>
        clean<Oecm.LogLocation>({
          name: name.name,
          environments: name.environmentIds,
          exceptEnvironments: name.exceptEnvironmentIds,
          url: name.url,
        }),
      ),
      description: source.description,
      links: links(source.links),
      formerIds: source.formerIds,
      ...extensions(source),
    }),
  );

  model.interactions = collection(dataset.interactions, (interaction) =>
    clean<Oecm.Interaction>({
      source: interaction.sourceId,
      target: interaction.targetId,
      name: interaction.name,
      description: interaction.description,
      protocol: interaction.protocol === 'unknown' ? undefined : interaction.protocol,
      pattern: interaction.pattern === 'unknown' ? undefined : interaction.pattern,
      dataFlow:
        interaction.direction === 'source-to-target'
          ? 'to-target'
          : interaction.direction === 'bidirectional'
            ? 'both'
            : undefined,
      documentation: locators(interaction.targets),
      environments: interaction.environmentIds,
      exceptEnvironments: interaction.exceptEnvironmentIds,
      correlatesWith: interaction.correlatesWith,
      dataAccess: interaction.dataAccess?.map((access) =>
        clean<Oecm.DataAccess>({
          table: access.entityId,
          mode: access.mode,
          description: access.description,
        }),
      ),
      tags: interaction.tags,
      formerIds: interaction.formerIds,
      ...extensions(interaction),
    }),
  );
  model.relationships = collection(dataset.relationships, (relationship) =>
    clean<Oecm.Relationship>({
      type: relationship.kind,
      source: relationship.sourceId,
      target: relationship.targetId,
      description: relationship.description,
      formerIds: relationship.formerIds,
      ...extensions(relationship),
    }),
  );
  model.flows = collection(dataset.flows, (flow) =>
    clean<Oecm.Flow>({
      name: flow.name,
      description: flow.description,
      trigger: flow.trigger,
      environments: flow.environmentIds,
      exceptEnvironments: flow.exceptEnvironmentIds,
      steps: flow.steps.map(step),
      phases: flow.phases?.map((phase) =>
        clean<Oecm.Phase>({
          id: phase.id,
          name: phase.name,
          description: phase.description,
          start: phase.startStepId,
          ...extensions(phase),
        }),
      ),
      tags: flow.tags,
      formerIds: flow.formerIds,
      ...extensions(flow),
    }),
  );
  model.documents = collection(dataset.documents, (document) =>
    clean<Oecm.Document>({
      name: document.name,
      format: document.format,
      formatVersion: document.formatVersion,
      version: document.documentVersion,
      mediaType: document.mediaType,
      content: document.content,
      citations: citations(document.sourceId === undefined ? undefined : [document.sourceId]),
      description: document.description,
      formerIds: document.formerIds,
      ...extensions(document),
    }),
  );

  const stores = dataset.dataStores ?? [];
  model.dataStores = collection(stores, (store) =>
    clean<Oecm.DataStore>({
      engine: store.engine,
      engineVersion: store.engineVersion,
      provider: store.componentId,
      description: store.description,
      formerIds: store.formerIds,
      ...extensions(store),
    }),
  );
  model.tables = collection(
    stores.flatMap((store) => store.entities.map((entity) => ({ store: store.id, entity }))),
    ({ store, entity }) =>
      clean<Oecm.Table>({
        store,
        name: entity.name,
        kind: entity.kind,
        schema: entity.namespace,
        description: entity.description,
        formerIds: entity.formerIds,
        ...extensions(entity),
      }),
    ({ entity }) => entity.id,
  );
  model.dataSnapshots = collection(
    stores.flatMap((store) =>
      (store.snapshots ?? []).map((snapshot) => ({ store: store.id, snapshot })),
    ),
    ({ store, snapshot }) => {
      const bases = new Map<View.Basis, string[]>();
      const tables = snapshot.structures.map((structure, at) => {
        structure.fields?.forEach((field, index) => {
          if (field.basis)
            bases.set(field.basis, [
              ...(bases.get(field.basis) ?? []),
              `/tables/${at}/columns/${index}`,
            ]);
        });
        let relation = 0;
        for (const key of structure.keys ?? []) if (key.kind === 'foreign') relation += 1;
        structure.relations?.forEach((item, index) => {
          if (item.basis)
            bases.set(item.basis, [
              ...(bases.get(item.basis) ?? []),
              `/tables/${at}/relations/${relation + index}`,
            ]);
        });
        return tableStructure(structure);
      });
      return clean<Oecm.DataSnapshot>({
        store,
        origin:
          snapshot.origin === 'migrations'
            ? 'expected'
            : snapshot.origin === 'export'
              ? 'captured'
              : snapshot.origin === 'inferred'
                ? 'inferred'
                : 'documented',
        environment: snapshot.environmentId,
        capturedAt: snapshot.capturedAt,
        description: snapshot.description,
        citations: [
          ...(citations(snapshot.sourceId === undefined ? undefined : [snapshot.sourceId]) ?? []),
          ...[...bases].map(([basis, about]) => ({ basis, about })),
        ],
        tables,
        ...extensions(snapshot),
      });
    },
    ({ snapshot }) => snapshot.id,
  );
  model.sources = collection(dataset.sources, (source) =>
    clean<Oecm.Source>({
      kind: source.kind === 'other' ? undefined : source.kind,
      repository: source.repositoryId,
      revision: source.commit,
      version: source.version,
      path: source.path,
      document: source.documentId,
      url: source.url,
      capturedAt: source.capturedAt,
      description: source.description,
      ...extensions(source),
    }),
  );
  return clean(model);
}

function componentMembers(component: View.Component) {
  return {
    name: component.name,
    summary: component.purpose,
    description: component.description,
    domain: component.domainId,
    repositories: component.repositoryIds,
    aliases: component.aliases,
    coverage:
      component.coverage === undefined && component.coverageNote === undefined
        ? undefined
        : clean<Oecm.Coverage>({ level: component.coverage, note: component.coverageNote }),
    lifecycle: component.lifecycle,
    environments: component.environmentIds,
    exceptEnvironments: component.exceptEnvironmentIds,
    citations: citations(component.sourceIds),
    documentation: locators(component.documentation),
    links: links(component.links),
    tags: component.tags,
    formerIds: component.formerIds,
    ...extensions(component),
  };
}

function step(item: View.Step): Oecm.Step {
  const base = (value: StepBase) =>
    clean({
      id: value.id,
      environments: value.environmentIds,
      exceptEnvironments: value.exceptEnvironmentIds,
      ...extensions(value),
    });
  const failure = (path: View.FailurePath | undefined): Oecm.FailurePath | undefined =>
    path && clean({ description: path.description, steps: path.steps.map(step) });
  switch (item.type) {
    case 'interaction':
      return clean<Oecm.InteractionStep>({
        kind: 'interaction',
        ...base(item),
        interaction: item.interactionId,
        leg: item.leg,
        description: item.description,
        asyncBoundary: item.asyncBoundary,
        retry: item.retry && clean({ ...item.retry }),
        onFailure: failure(item.onFailure),
      });
    case 'action':
      return clean<Oecm.ActionStep>({
        kind: 'action',
        ...base(item),
        performer: item.componentId,
        description: item.description,
        asyncBoundary: item.asyncBoundary,
        retry: item.retry && clean({ ...item.retry }),
        onFailure: failure(item.onFailure),
      });
    case 'choice':
      return clean<Oecm.ChoiceStep>({
        kind: 'choice',
        ...base(item),
        description: item.description,
        branches: item.branches.map((branch) => ({
          condition: branch.condition,
          steps: branch.steps.map(step),
        })),
      });
    case 'parallel':
      return clean<Oecm.ParallelStep>({
        kind: 'parallel',
        ...base(item),
        description: item.description,
        branches: item.branches.map((branch) =>
          clean({ name: branch.name, steps: branch.steps.map(step) }),
        ),
      });
    case 'wait':
      return clean<Oecm.WaitStep>({
        kind: 'wait',
        ...base(item),
        description: item.description,
        timeout: item.timeout,
        onTimeout: failure(item.onFailure),
      });
    case 'subflow':
      return clean<Oecm.SubflowStep>({
        kind: 'subflow',
        ...base(item),
        flow: item.flowId,
        description: item.description,
      });
    case 'end':
      return clean<Oecm.EndStep>({
        kind: 'end',
        ...base(item),
        outcome: item.outcome,
        description: item.description,
      });
  }
}

function tableStructure(structure: View.EntityStructure): Oecm.TableStructure {
  const primary = structure.keys?.find((key) => key.kind === 'primary');
  const unique = (structure.keys ?? []).filter((key) => key.kind === 'unique');
  const foreign = (structure.keys ?? []).filter((key) => key.kind === 'foreign');
  return clean<Oecm.TableStructure>({
    table: structure.entityId,
    columns: structure.fields?.map((field) =>
      clean<Oecm.Column>({
        name: field.name,
        type: field.type,
        nullable: field.nullable,
        defaultExpression: field.default,
        description: field.description,
      }),
    ),
    primaryKey:
      primary &&
      clean<Oecm.PrimaryKey>({
        name: primary.name,
        columns: primary.fields,
        description: primary.description,
      }),
    uniqueKeys: unique.length
      ? unique.map((key) =>
          clean<Oecm.UniqueKey>({
            name: key.name,
            columns: key.fields,
            description: key.description,
          }),
        )
      : undefined,
    indexes: structure.indexes?.map((index) =>
      clean<Oecm.Index>({
        name: index.name,
        columns: index.fields,
        unique: index.unique,
        type: index.method,
        description: index.description,
      }),
    ),
    relations: [
      ...foreign.map((key) =>
        clean<Oecm.Relation>({
          name: key.name,
          columns: key.fields,
          table: key.references?.entityId ?? structure.entityId,
          targetColumns: key.references?.fields,
          description: key.description,
        }),
      ),
      ...(structure.relations ?? []).map((relation) =>
        clean<Oecm.Relation>({
          name: relation.name,
          columns: relation.fields,
          table: relation.references.entityId,
          targetColumns: relation.references.fields,
          cardinality: relation.cardinality,
          enforced: false,
          description: relation.description,
        }),
      ),
    ],
  });
}

function technologies(technology: View.Technology | undefined): Oecm.Technology[] | undefined {
  if (!technology) return undefined;
  const result: { name: string; kind: string; version?: string }[] = [];
  for (const kind of ['language', 'runtime', 'framework', 'product'] as const) {
    const name = technology[kind];
    if (name !== undefined) result.push({ name, kind });
  }
  // The version is that of the product, else of the runtime, the language or the framework.
  const versioned = ['product', 'runtime', 'language', 'framework']
    .map((kind) => result.find((item) => item.kind === kind))
    .find((item) => item !== undefined);
  if (technology.version !== undefined && versioned) versioned.version = technology.version;
  return result.length > 0 ? result : undefined;
}

function locators(
  targets: readonly View.DocTarget[] | undefined,
): Oecm.DocumentLocator[] | undefined {
  return targets?.map(({ documentId, ...rest }) => clean({ document: documentId, ...rest }));
}

function citations(sources: readonly string[] | undefined): Oecm.Citation[] | undefined {
  return sources?.length ? sources.map((source) => ({ source })) : undefined;
}

function links(list: readonly View.Link[] | undefined): Oecm.Link[] | undefined {
  return list?.map((link) => ({ title: link.label, url: link.url }));
}

function collection<T, R>(
  items: readonly T[] | undefined,
  convert: (item: T) => R,
  key: (item: T) => string = (item) => (item as { id: string }).id,
): Record<string, R> | undefined {
  if (!items?.length) return undefined;
  return Object.fromEntries(items.map((item) => [key(item), convert(item)]));
}

function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'topic'
  );
}

function extensions(value: object): Record<`x-${string}`, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([key]) => key.startsWith('x-')));
}

/** Drops members that are undefined or empty lists. */
function clean<T>(value: T): T {
  return Object.fromEntries(
    Object.entries(value as object).filter(
      ([, item]) => item !== undefined && !(Array.isArray(item) && item.length === 0),
    ),
  ) as T;
}
