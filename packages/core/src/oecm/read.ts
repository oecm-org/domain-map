import type * as Oecm from '@domain-map/schema';
import { createDiagnostic, type Diagnostic } from '../diagnostics.ts';
import { phasesLeft } from '../model/phases.ts';
import { joinPointer } from '../pointer.ts';
import type * as View from '../view/types.ts';
import type { EntityEntry, EntityIndex } from './entities.ts';
import { PointerMap } from './pointers.ts';

export interface ReadResult {
  /** The view model of the OECM model. */
  dataset: View.Dataset;
  /** Where each part of the view model comes from in the OECM model. */
  pointers: PointerMap;
  /** What the views cannot show as the model says it. */
  diagnostics: Diagnostic[];
}

/** Component kinds of OECM that DomainMap knows under another name. */
const KIND_ALIASES: Readonly<Record<string, string>> = {
  database: 'data-store',
  website: 'web-client',
  queue: 'channel',
  topic: 'channel',
};

const ENVIRONMENT_KINDS = new Set(['production', 'staging', 'test', 'development', 'other']);
const DOCUMENT_FORMATS = new Set([
  'openapi',
  'asyncapi',
  'json-schema',
  'avro',
  'graphql',
  'protobuf',
  'markdown',
]);
const MEDIA_TYPES = new Set([
  'application/json',
  'application/yaml',
  'text/markdown',
  'text/plain',
]);
const SNAPSHOT_ORIGINS: Readonly<Record<Oecm.SnapshotOrigin, View.DataSnapshot['origin']>> = {
  expected: 'migrations',
  captured: 'export',
  documented: 'documentation',
  inferred: 'inferred',
};
const TECHNOLOGY_KINDS = new Set(['language', 'runtime', 'framework', 'product']);

type Entities<T> = [EntityEntry, T][];

/**
 * Reads an OECM model that follows the schemas into the view model: the structure that the
 * views, the checks of DomainMap and its exports read. References are written as the qualified
 * identifiers of the entities they name. What the views have no place for is left out.
 */
export function readModel(model: Oecm.OecmModel, index: EntityIndex): ReadResult {
  const pointers = new PointerMap();
  const diagnostics: Diagnostic[] = [];
  const dataset: View.Dataset = { dataset: datasetInfo(model, index, pointers) };

  /** The entities of a collection, in document order, with their index entries. */
  const entities = <T>(collection: keyof Oecm.OecmModel): Entities<T> => {
    const items = model[collection];
    if (items === undefined || items === null || typeof items !== 'object') return [];
    return Object.entries(items as Record<string, T>).flatMap(([key, value]) => {
      const entry = index.byId.get(index.qualify(key));
      return entry && entry.key === key && entry.collection === collection
        ? [[entry, value] as [EntityEntry, T]]
        : [];
    });
  };
  /** The qualified identifier a reference names. */
  const ref = (reference: string): string =>
    index.resolve(reference)?.id ?? index.target(reference);
  const refs = (list: readonly string[] | undefined): string[] | undefined =>
    list && list.length > 0 ? list.map(ref) : undefined;
  const typeOf = (reference: string): string | undefined => index.resolve(reference)?.type;

  const systems = entities<Oecm.System>('systems');
  const components = entities<Oecm.Component>('components');
  const systemById = new Map(systems.map(([entry, value]) => [entry.id, value]));
  const componentById = new Map(components.map(([entry, value]) => [entry.id, value]));
  const systemsWithComponents = new Set(
    components.flatMap(([, value]) => (value.system === undefined ? [] : [ref(value.system)])),
  );
  /** External systems without components are shown as components of kind external-system. */
  const asComponent = (system: string) => {
    const value = systemById.get(system);
    return value?.external === true && !systemsWithComponents.has(system);
  };
  /** The system of a component, through the components it is part of. */
  const systemOf = (id: string, seen = new Set<string>()): string | undefined => {
    const component = componentById.get(id);
    if (!component || seen.has(id)) return undefined;
    seen.add(id);
    if (component.system !== undefined) return ref(component.system);
    return component.parent === undefined ? undefined : systemOf(ref(component.parent), seen);
  };

  // Glossary.
  const topicNames = new Map(
    entities<Oecm.Topic>('topics').map(([entry, value]) => [entry.id, displayName(value, entry)]),
  );
  dataset.glossary = list(
    entities<Oecm.Term>('terms'),
    (entry, term, path) => {
      pointers.object(path, entry.path, {
        term: term.name === undefined ? 'title' : 'name',
        synonyms: 'aliases',
        relatedIds: 'about',
      });
      return compact<View.GlossaryTerm>({
        id: entry.id,
        term: displayName(term, entry),
        definition: term.definition ?? term.summary ?? '',
        synonyms: nonEmpty(term.aliases),
        relatedIds: refs(term.about),
        topics: nonEmpty(term.topics?.map((topic) => topicNames.get(ref(topic)) ?? topic)),
        scope: term.scope,
        level: term.level,
        formerIds: entry.formerIds.length > 0 ? [...entry.formerIds] : undefined,
        ...extensions(term),
      });
    },
    'glossary',
  );

  // Business.
  dataset.domains = list(
    entities<Oecm.Domain>('domains'),
    (entry, domain, path) => {
      pointers.object(path, entry.path, { ...nameRename(domain), parentId: 'parent' });
      return compact<View.Domain>({
        id: entry.id,
        name: displayName(domain, entry),
        description: domain.description,
        parentId: domain.parent === undefined ? undefined : ref(domain.parent),
        tags: nonEmpty(domain.tags),
        formerIds: formerIds(entry),
        ...extensions(domain),
      });
    },
    'domains',
  );

  // Deployment: environments.
  dataset.environments = list(
    entities<Oecm.Environment>('environments'),
    (entry, environment, path) => {
      pointers.object(path, entry.path, nameRename(environment));
      const kind =
        environment.kind === undefined
          ? undefined
          : ENVIRONMENT_KINDS.has(environment.kind)
            ? (environment.kind as View.Environment['kind'])
            : 'other';
      return compact<View.Environment>({
        id: entry.id,
        name: displayName(environment, entry),
        kind,
        description: environment.description,
        formerIds: formerIds(entry),
        ...extensions(environment),
      });
    },
    'environments',
  );

  // Source.
  dataset.repositories = list(
    entities<Oecm.Repository>('repositories'),
    (entry, repository, path) => {
      pointers.object(path, entry.path, nameRename(repository));
      return compact<View.Repository>({
        id: entry.id,
        name: displayName(repository, entry),
        url: repository.url,
        defaultBranch: repository.defaultBranch,
        description: repository.description,
        tags: nonEmpty(repository.tags),
        formerIds: formerIds(entry),
        ...extensions(repository),
      });
    },
    'repositories',
  );

  // Architecture: systems, then components, actors and external systems as components.
  dataset.systems = list(
    systems.filter(([entry]) => !asComponent(entry.id)),
    (entry, system, path) => {
      pointers.object(path, entry.path, {
        ...nameRename(system),
        ...entityRenames(),
        domainId: 'domain',
        repositoryIds: 'repositories',
      });
      return compact<View.System>({
        id: entry.id,
        name: displayName(system, entry),
        purpose: system.summary,
        description: system.description,
        domainId: system.domain === undefined ? undefined : ref(system.domain),
        repositoryIds: refs(system.repositories),
        aliases: nonEmpty(system.aliases),
        sourceIds: citedSources(system, ref),
        links: links(system.links),
        tags: nonEmpty(system.tags),
        formerIds: formerIds(entry),
        ...extensions(system),
      });
    },
    'systems',
  );

  // The documentation of an interface describes its provider.
  const providedDocs = new Map<string, Oecm.DocumentLocator[]>();
  for (const [, item] of entities<Oecm.Interface>('interfaces')) {
    const provider = ref(item.provider);
    if (item.documentation?.length)
      providedDocs.set(provider, [...(providedDocs.get(provider) ?? []), ...item.documentation]);
  }

  const documents = entities<Oecm.Document>('documents');
  const shownDocuments = new Set(
    documents.filter(([, value]) => value.content !== undefined).map(([entry]) => entry.id),
  );
  const docTargets = (locators: readonly Oecm.DocumentLocator[] | undefined) => {
    const shown = (locators ?? []).filter((locator) => shownDocuments.has(ref(locator.document)));
    return shown.length === 0
      ? undefined
      : shown.map((locator) =>
          compact<View.DocTarget>({
            documentId: ref(locator.document),
            operationId: locator.operationId,
            method: locator.method,
            path: locator.path,
            channel: locator.channel,
            message: locator.message,
            pointer: locator.pointer,
            label: locator.label,
          }),
        );
  };
  /** Maps document locators, which keep their positions only when all of them are shown. */
  const mapLocators = (
    viewPath: string,
    modelPath: string,
    locators: readonly Oecm.DocumentLocator[] | undefined,
    member = 'documentation',
  ) => {
    let position = 0;
    (locators ?? []).forEach((locator, at) => {
      if (!shownDocuments.has(ref(locator.document))) return;
      pointers.object(
        joinPointer(viewPath, member, position),
        joinPointer(modelPath, 'documentation', at),
        {
          documentId: 'document',
        },
      );
      position += 1;
    });
  };

  const viewComponents: View.Component[] = [];
  const addComponent = (
    component: View.Component,
    path: string,
    renames: Record<string, string>,
  ) => {
    pointers.object(joinPointer('', 'components', viewComponents.length), path, renames);
    viewComponents.push(component);
  };
  for (const [entry, component] of components) {
    const system = systemOf(entry.id);
    const domain =
      component.domain === undefined
        ? system === undefined
          ? undefined
          : systemById.get(system)?.domain
        : component.domain;
    const viewPath = joinPointer('', 'components', viewComponents.length);
    addComponent(
      compact<View.Component>({
        id: entry.id,
        name: displayName(component, entry),
        kind: componentKind(component.kind),
        purpose: component.summary,
        description: component.description,
        responsibilities: nonEmpty(component.responsibilities),
        technology: technology(component.technologies),
        domainId: domain === undefined ? undefined : ref(domain),
        systemId: component.system === undefined ? undefined : ref(component.system),
        parentId: component.parent === undefined ? undefined : ref(component.parent),
        repositoryIds: unique([
          ...(component.source ? [ref(component.source.repository)] : []),
          ...(refs(component.repositories) ?? []),
        ]),
        aliases: nonEmpty(component.aliases),
        codenames: nonEmpty(component.codenames),
        infrastructureIds: nonEmpty(component.infrastructureNames),
        coverage: component.coverage?.level,
        coverageNote: component.coverage?.note,
        lifecycle: lifecycle(component.lifecycle),
        peripheral: component.peripheral,
        environmentIds: refs(component.environments),
        exceptEnvironmentIds: refs(component.exceptEnvironments),
        sourceIds: citedSources(component, ref),
        documentation: docTargets([
          ...(component.documentation ?? []),
          ...(providedDocs.get(entry.id) ?? []),
        ]),
        links: links(component.links),
        tags: nonEmpty(component.tags),
        formerIds: formerIds(entry),
        ...extensions(component),
      }),
      entry.path,
      {
        ...nameRename(component),
        ...entityRenames(),
        domainId: component.domain === undefined ? 'system' : 'domain',
        systemId: 'system',
        parentId: 'parent',
        technology: 'technologies',
        infrastructureIds: 'infrastructureNames',
        repositoryIds: 'repositories',
      },
    );
    mapLocators(viewPath, entry.path, component.documentation);
  }
  for (const [entry, actor] of entities<Oecm.Actor>('actors'))
    addComponent(
      compact<View.Component>({
        id: entry.id,
        name: displayName(actor, entry),
        kind: 'actor',
        purpose: actor.summary,
        description: actor.description,
        aliases: nonEmpty(actor.aliases),
        coverage: actor.coverage?.level,
        coverageNote: actor.coverage?.note,
        environmentIds: refs(actor.environments),
        exceptEnvironmentIds: refs(actor.exceptEnvironments),
        sourceIds: citedSources(actor, ref),
        links: links(actor.links),
        tags: nonEmpty(actor.tags),
        formerIds: formerIds(entry),
        ...extensions(actor),
      }),
      entry.path,
      { ...nameRename(actor), ...entityRenames() },
    );
  for (const [entry, system] of systems.filter(([item]) => asComponent(item.id))) {
    addComponent(
      compact<View.Component>({
        id: entry.id,
        name: displayName(system, entry),
        kind: 'external-system',
        purpose: system.summary,
        description: system.description,
        domainId: system.domain === undefined ? undefined : ref(system.domain),
        repositoryIds: refs(system.repositories),
        aliases: nonEmpty(system.aliases),
        coverage: system.coverage?.level,
        coverageNote: system.coverage?.note,
        lifecycle: lifecycle(system.lifecycle),
        environmentIds: refs(system.environments),
        exceptEnvironmentIds: refs(system.exceptEnvironments),
        sourceIds: citedSources(system, ref),
        documentation: docTargets([
          ...(system.documentation ?? []),
          ...(providedDocs.get(entry.id) ?? []),
        ]),
        links: links(system.links),
        tags: nonEmpty(system.tags),
        formerIds: formerIds(entry),
        ...extensions(system),
      }),
      entry.path,
      {
        ...nameRename(system),
        ...entityRenames(),
        domainId: 'domain',
        repositoryIds: 'repositories',
      },
    );
    mapLocators(
      joinPointer('', 'components', viewComponents.length - 1),
      entry.path,
      system.documentation,
    );
  }

  // Data stores whose provider is not a component get a component of their own.
  const dataStores = entities<Oecm.DataStore>('dataStores');
  const storeComponent = new Map<string, string>();
  for (const [entry, store] of dataStores) {
    if (store.provider !== undefined && typeOf(store.provider) === 'component') {
      storeComponent.set(entry.id, ref(store.provider));
      continue;
    }
    const id = `${entry.id}~component`;
    storeComponent.set(entry.id, id);
    const system =
      store.provider !== undefined && typeOf(store.provider) === 'system'
        ? ref(store.provider)
        : undefined;
    const domain = system === undefined ? undefined : systemById.get(system)?.domain;
    addComponent(
      compact<View.Component>({
        id,
        name: displayName(store, entry),
        kind: 'data-store',
        purpose: store.summary,
        description: store.description,
        technology: store.engine === undefined ? undefined : { product: store.engine },
        systemId: system,
        domainId: domain === undefined ? undefined : ref(domain),
        coverage: store.coverage?.level,
        coverageNote: store.coverage?.note,
        lifecycle: lifecycle(store.lifecycle),
        environmentIds: refs(store.environments),
        exceptEnvironmentIds: refs(store.exceptEnvironments),
        sourceIds: citedSources(store, ref),
        links: links(store.links),
        tags: nonEmpty(store.tags),
      }),
      entry.path,
      { ...nameRename(store), ...entityRenames(), systemId: 'provider', technology: 'engine' },
    );
  }
  if (viewComponents.length > 0) dataset.components = viewComponents;
  const componentIds = new Set(viewComponents.map((component) => component.id));

  // Deployment: resources and deployments.
  const resources = entities<Oecm.Resource>('resources');
  const resourceEnvironment = new Map(
    resources.map(([entry, value]) => [
      entry.id,
      value.environment === undefined ? undefined : ref(value.environment),
    ]),
  );
  dataset.deploymentResources = list(
    resources,
    (entry, resource, path) => {
      pointers.object(path, entry.path, {
        ...nameRename(resource),
        parentId: 'parent',
        environmentId: 'environment',
        infrastructureIds: 'infrastructureNames',
      });
      return compact<View.DeploymentResource>({
        id: entry.id,
        name: displayName(resource, entry),
        kind: resource.kind ?? 'other',
        provider: resource.provider,
        parentId: resource.parent === undefined ? undefined : ref(resource.parent),
        environmentId: resource.environment === undefined ? undefined : ref(resource.environment),
        description: resource.description,
        infrastructureIds: nonEmpty(resource.infrastructureNames),
        tags: nonEmpty(resource.tags),
        formerIds: formerIds(entry),
        ...extensions(resource),
      });
    },
    'deploymentResources',
  );

  const deployments = entities<Oecm.Deployment>('deployments');
  const deploymentComponent = new Map<string, string>();
  const viewDeployments: View.Deployment[] = [];
  for (const [entry, deployment] of deployments) {
    const deployed =
      deployment.component !== undefined
        ? [ref(deployment.component)]
        : deployment.system !== undefined && asComponent(ref(deployment.system))
          ? [ref(deployment.system)]
          : deployment.system !== undefined
            ? viewComponents
                .filter((component) => component.systemId === ref(deployment.system ?? ''))
                .map((component) => component.id)
            : [];
    if (deployed.length === 1 && deployed[0] !== undefined)
      deploymentComponent.set(entry.id, deployed[0]);
    const pairs = deployed.flatMap((component) =>
      (deployment.resources ?? []).map((resource, at) => ({
        component,
        resource: ref(resource),
        at,
      })),
    );
    pairs.forEach((pair, position) => {
      const environment =
        deployment.environment === undefined
          ? resourceEnvironment.get(pair.resource)
          : ref(deployment.environment);
      pointers.object(joinPointer('', 'deployments', viewDeployments.length), entry.path, {
        componentId: deployment.component === undefined ? 'system' : 'component',
        resourceId: joinPointer('', 'resources', pair.at),
        environmentId: deployment.environment === undefined ? 'resources' : 'environment',
      });
      viewDeployments.push(
        compact<View.Deployment>({
          id: pairs.length === 1 ? entry.id : `${entry.id}~${position + 1}`,
          componentId: pair.component,
          resourceId: pair.resource,
          environmentId: environment,
          version: deployment.version,
          description: deployment.description,
        }),
      );
    });
  }
  if (viewDeployments.length > 0) dataset.deployments = viewDeployments;

  // Operations.
  dataset.logSources = list(
    entities<Oecm.LogSource>('logSources'),
    (entry, source, path) => {
      pointers.object(path, entry.path, {
        system: 'platform',
        kind: 'storage',
        names: 'locations',
      });
      (source.writers ?? []).forEach((_, at) =>
        pointers.object(joinPointer(path, 'writers', at), joinPointer(entry.path, 'writers', at), {
          componentId: 'subject',
        }),
      );
      (source.locations ?? []).forEach((_, at) =>
        pointers.object(joinPointer(path, 'names', at), joinPointer(entry.path, 'locations', at), {
          environmentIds: 'environments',
          exceptEnvironmentIds: 'exceptEnvironments',
        }),
      );
      const names = (source.locations ?? []).map((location) =>
        compact<View.LogName>({
          name: location.name,
          environmentIds: refs(location.environments),
          exceptEnvironmentIds: refs(location.exceptEnvironments),
          url: location.url,
        }),
      );
      return compact<View.LogSource>({
        id: entry.id,
        system: source.platform ?? 'other',
        kind: source.storage ?? 'other',
        field: source.field,
        writers: source.writers.map((writer) =>
          compact<View.LogWriter>({
            componentId: deploymentComponent.get(ref(writer.subject)) ?? ref(writer.subject),
            value: writer.value,
          }),
        ) as View.LogSource['writers'],
        names: (names.length > 0
          ? names
          : [{ name: displayName(source, entry) }]) as View.LogSource['names'],
        description: source.description,
        links: links(source.links),
        formerIds: formerIds(entry),
        ...extensions(source),
      });
    },
    'logSources',
  );

  // Interactions: their ends are components; an interface stands for its provider.
  const interfaces = new Map(
    entities<Oecm.Interface>('interfaces').map(([entry, value]) => [entry.id, ref(value.provider)]),
  );
  const endOf = (reference: string): string | undefined => {
    const id = ref(reference);
    const end = interfaces.get(id) ?? id;
    return componentIds.has(end) ? end : undefined;
  };
  /** The interactions that are not drawn, with where the model says why, and the flows they leave. */
  const dropped = new Map<string, { path: string; reason: string; flows: Set<string> }>();
  const viewInteractions: View.Interaction[] = [];
  for (const [entry, interaction] of entities<Oecm.Interaction>('interactions')) {
    const source = endOf(interaction.source);
    const target = endOf(interaction.target);
    const shownAs = (reference: string) => {
      const id = interfaces.get(ref(reference)) ?? ref(reference);
      return index.byId.get(id)?.type === 'system' ? id : undefined;
    };
    if (source === undefined || target === undefined) {
      const system =
        source === undefined ? shownAs(interaction.source) : shownAs(interaction.target);
      if (system !== undefined) {
        const end = source === undefined ? 'source' : 'target';
        dropped.set(entry.id, {
          path: joinPointer(entry.path, end),
          reason: `its ${end} is system '${system}'`,
          flows: new Set(),
        });
        continue;
      }
    }
    const viewPath = joinPointer('', 'interactions', viewInteractions.length);
    pointers.object(viewPath, entry.path, {
      ...entityRenames(),
      name:
        interaction.title !== undefined
          ? 'title'
          : interaction.name !== undefined
            ? 'name'
            : 'summary',
      sourceId: 'source',
      targetId: 'target',
      direction: 'dataFlow',
      targets: 'documentation',
    });
    mapLocators(viewPath, entry.path, interaction.documentation, 'targets');
    (interaction.dataAccess ?? []).forEach((_, at) =>
      pointers.object(
        joinPointer(viewPath, 'dataAccess', at),
        joinPointer(entry.path, 'dataAccess', at),
        {
          entityId: 'table',
        },
      ),
    );
    viewInteractions.push(
      compact<View.Interaction>({
        id: entry.id,
        sourceId: source ?? ref(interaction.source),
        targetId: target ?? ref(interaction.target),
        name: interaction.title ?? interaction.name ?? interaction.summary,
        description: interaction.description,
        protocol: protocol(interaction.protocol),
        pattern: interaction.pattern ?? 'unknown',
        direction:
          interaction.dataFlow === undefined
            ? undefined
            : interaction.dataFlow === 'to-target'
              ? 'source-to-target'
              : interaction.dataFlow === 'both'
                ? 'bidirectional'
                : 'unknown',
        targets: docTargets(interaction.documentation),
        environmentIds: refs(interaction.environments),
        exceptEnvironmentIds: refs(interaction.exceptEnvironments),
        correlatesWith:
          interaction.correlatesWith === undefined ? undefined : ref(interaction.correlatesWith),
        dataAccess: interaction.dataAccess?.length
          ? interaction.dataAccess.map((access) =>
              compact<View.DataAccess>({
                entityId: ref(access.table),
                mode: access.mode,
                description: access.description,
              }),
            )
          : undefined,
        tags: nonEmpty(interaction.tags),
        formerIds: formerIds(entry),
        ...extensions(interaction),
      }),
    );
  }
  if (viewInteractions.length > 0) dataset.interactions = viewInteractions;

  // Relationships.
  dataset.relationships = list(
    entities<Oecm.Relationship>('relationships'),
    (entry, relationship, path) => {
      pointers.object(path, entry.path, { kind: 'type', sourceId: 'source', targetId: 'target' });
      return compact<View.Relationship>({
        id: entry.id,
        kind: relationship.type,
        sourceId: storeComponent.get(ref(relationship.source)) ?? ref(relationship.source),
        targetId: storeComponent.get(ref(relationship.target)) ?? ref(relationship.target),
        description: relationship.description ?? relationship.summary,
        formerIds: formerIds(entry),
        ...extensions(relationship),
      });
    },
    'relationships',
  );

  // Flows.
  dataset.flows = list(
    entities<Oecm.Flow>('flows'),
    (entry, flow, path) => {
      pointers.object(path, entry.path, { ...nameRename(flow), ...presenceRenames() });
      const taken = new Set<string>();
      const collect = (steps: readonly Oecm.Step[]) => {
        for (const step of steps) {
          if (step.id !== undefined) taken.add(step.id);
          if (step.kind === 'choice' || step.kind === 'parallel')
            for (const branch of step.branches) collect(branch.steps ?? []);
          if ('onFailure' in step && step.onFailure) collect(step.onFailure.steps);
          if (step.kind === 'wait' && step.onTimeout) collect(step.onTimeout.steps);
        }
      };
      collect(flow.steps);
      let counter = 0;
      const nextId = () => {
        let id: string;
        do {
          counter += 1;
          id = `step-${counter}`;
        } while (taken.has(id));
        taken.add(id);
        return id;
      };
      // The steps in reading order, for the phases: also those left out, which phases can name.
      const order: string[] = [];
      const left = new Set<string>();
      const leaveOut = (step: Oecm.Step): void => {
        if (step.id !== undefined) order.push(step.id);
        if ('onFailure' in step) step.onFailure?.steps.forEach(leaveOut);
      };
      const steps = (
        list: readonly Oecm.Step[],
        viewPath: string,
        modelPath: string,
      ): View.Step[] => {
        const result: View.Step[] = [];
        list.forEach((step, at) => {
          const hidden =
            step.kind === 'interaction' ? dropped.get(ref(step.interaction)) : undefined;
          if (hidden) {
            hidden.flows.add(entry.id);
            leaveOut(step);
            return;
          }
          const stepView = joinPointer(viewPath, result.length);
          const stepModel = joinPointer(modelPath, at);
          const converted = convertStep(step, stepView, stepModel);
          if (converted) result.push(converted);
        });
        return result;
      };
      const failure = (
        path: Oecm.FailurePath | undefined,
        viewPath: string,
        modelPath: string,
      ): View.FailurePath | undefined => {
        if (path === undefined) return undefined;
        const shown = steps(
          path.steps,
          joinPointer(viewPath, 'steps'),
          joinPointer(modelPath, 'steps'),
        );
        if (shown.length === 0) return undefined;
        return compact<View.FailurePath>({
          description: path.description,
          steps: shown as View.FailurePath['steps'],
        });
      };
      const convertStep = (
        step: Oecm.Step,
        viewPath: string,
        modelPath: string,
      ): View.Step | undefined => {
        pointers.object(viewPath, modelPath, { type: 'kind', ...presenceRenames() });
        const common = {
          id: step.id ?? nextId(),
          environmentIds: refs(step.environments),
          exceptEnvironmentIds: refs(step.exceptEnvironments),
          ...extensions(step),
        };
        order.push(common.id);
        left.add(common.id);
        switch (step.kind) {
          case 'interaction':
            pointers.set(
              joinPointer(viewPath, 'interactionId'),
              joinPointer(modelPath, 'interaction'),
            );
            return compact<View.InteractionStep>({
              type: 'interaction',
              ...common,
              interactionId: ref(step.interaction),
              leg: step.leg,
              description: step.description,
              asyncBoundary: step.asyncBoundary,
              retry: step.retry && compact<View.RetryPolicy>({ ...step.retry }),
              onFailure: failure(
                step.onFailure,
                joinPointer(viewPath, 'onFailure'),
                joinPointer(modelPath, 'onFailure'),
              ),
            });
          case 'action':
            pointers.set(joinPointer(viewPath, 'componentId'), joinPointer(modelPath, 'performer'));
            return compact<View.ActionStep>({
              type: 'action',
              ...common,
              componentId: ref(step.performer),
              description: step.description ?? '',
              asyncBoundary: step.asyncBoundary,
              retry: step.retry && compact<View.RetryPolicy>({ ...step.retry }),
              onFailure: failure(
                step.onFailure,
                joinPointer(viewPath, 'onFailure'),
                joinPointer(modelPath, 'onFailure'),
              ),
            });
          case 'choice':
            return compact<View.ChoiceStep>({
              type: 'choice',
              ...common,
              description: step.description,
              branches: step.branches.map((branch, at) => ({
                condition: branch.condition,
                steps: steps(
                  branch.steps ?? [],
                  joinPointer(viewPath, 'branches', at, 'steps'),
                  joinPointer(modelPath, 'branches', at, 'steps'),
                ),
              })) as View.ChoiceStep['branches'],
            });
          case 'parallel': {
            const branches: { name?: string; steps: View.Step[] }[] = [];
            step.branches.forEach((branch, at) => {
              const branchView = joinPointer(viewPath, 'branches', branches.length);
              const branchModel = joinPointer(modelPath, 'branches', at);
              pointers.set(branchView, branchModel);
              const shown = steps(
                branch.steps,
                joinPointer(branchView, 'steps'),
                joinPointer(branchModel, 'steps'),
              );
              if (shown.length > 0) branches.push(compact({ name: branch.name, steps: shown }));
            });
            return compact<View.ParallelStep>({
              type: 'parallel',
              ...common,
              description: step.description,
              branches: branches as View.ParallelStep['branches'],
            });
          }
          case 'wait':
            pointers.set(joinPointer(viewPath, 'onFailure'), joinPointer(modelPath, 'onTimeout'));
            return compact<View.WaitStep>({
              type: 'wait',
              ...common,
              description: step.description ?? '',
              timeout: step.timeout,
              onFailure: failure(
                step.onTimeout,
                joinPointer(viewPath, 'onFailure'),
                joinPointer(modelPath, 'onTimeout'),
              ),
            });
          case 'subflow':
            pointers.set(joinPointer(viewPath, 'flowId'), joinPointer(modelPath, 'flow'));
            return compact<View.SubflowStep>({
              type: 'subflow',
              ...common,
              flowId: ref(step.flow),
              description: step.description,
            });
          case 'end':
            return compact<View.EndStep>({
              type: 'end',
              ...common,
              outcome: step.outcome,
              description: step.description,
            });
          default:
            left.delete(common.id);
            return undefined;
        }
      };
      const viewSteps = steps(
        flow.steps,
        joinPointer(path, 'steps'),
        joinPointer(entry.path, 'steps'),
      );
      const phases = phasesLeft(
        (flow.phases ?? []).map((phase, at) => ({ phase, at, startStepId: phase.start })),
        order,
        left,
      );
      phases.forEach(({ phase, at }, index) =>
        pointers.object(joinPointer(path, 'phases', index), joinPointer(entry.path, 'phases', at), {
          ...nameRename(phase),
          startStepId: 'start',
        }),
      );
      return compact<View.Flow>({
        id: entry.id,
        name: displayName(flow, entry),
        description: flow.description ?? flow.summary,
        trigger: flow.trigger,
        environmentIds: refs(flow.environments),
        exceptEnvironmentIds: refs(flow.exceptEnvironments),
        steps: viewSteps as View.Flow['steps'],
        phases: phases.length
          ? (phases.map(({ phase, startStepId }) =>
              compact<View.Phase>({
                id: phase.id,
                name: phase.title ?? phase.name,
                description: phase.description,
                startStepId,
              }),
            ) as View.Flow['phases'])
          : undefined,
        tags: nonEmpty(flow.tags),
        formerIds: formerIds(entry),
        ...extensions(flow),
      });
    },
    'flows',
  );
  for (const [id, { path, reason, flows }] of dropped) {
    const names = [...flows].map((flow) => `'${flow}'`).join(', ');
    const steps =
      flows.size === 0 ? '' : `, nor are its steps in flow${flows.size > 1 ? 's' : ''} ${names}`;
    diagnostics.push(
      createDiagnostic(
        'system-interaction',
        path,
        `interaction '${id}' is not shown${steps}: ${reason}, and DomainMap draws the interactions of a system's components; name the component, or an interface of one`,
      ),
    );
  }

  // Documents: those with their content; the views show nothing of the others.
  dataset.documents = list(
    documents.filter(([entry]) => shownDocuments.has(entry.id)),
    (entry, document, path) => {
      pointers.object(path, entry.path, {
        ...nameRename(document),
        documentVersion: 'version',
        sourceId: 'citations',
      });
      return compact<View.Document>({
        id: entry.id,
        name: displayName(document, entry),
        format:
          document.format !== undefined && DOCUMENT_FORMATS.has(document.format)
            ? (document.format as View.Document['format'])
            : 'other',
        formatVersion: document.formatVersion,
        documentVersion: document.version,
        mediaType:
          document.mediaType !== undefined && MEDIA_TYPES.has(document.mediaType)
            ? (document.mediaType as View.Document['mediaType'])
            : undefined,
        content: document.content ?? '',
        sourceId: citedSources(document, ref)?.[0],
        description: document.description ?? document.summary,
        formerIds: formerIds(entry),
        ...extensions(document),
      });
    },
    'documents',
  );

  // Data: stores with their tables, the structure of the tables, and snapshots.
  const tables = entities<Oecm.Table>('tables');
  const snapshots = entities<Oecm.DataSnapshot>('dataSnapshots');
  dataset.dataStores = list(
    dataStores,
    (entry, store, path) => {
      pointers.object(path, entry.path, { componentId: 'provider' });
      const own = tables.filter(([, table]) => ref(table.store) === entry.id);
      const ownTables = new Map(own.map(([tableEntry, table]) => [tableEntry.id, table]));
      const entities = own.map(([tableEntry, table], at) => {
        pointers.object(joinPointer(path, 'entities', at), tableEntry.path, {
          namespace: 'schema',
        });
        return compact<View.DataEntity>({
          id: tableEntry.id,
          name: table.name ?? local(tableEntry.id),
          kind: table.kind ?? 'table',
          namespace: table.schema,
          description: table.description ?? table.summary,
          formerIds: formerIds(tableEntry),
          ...extensions(table),
        });
      });
      const viewSnapshots: View.DataSnapshot[] = [];
      const described = own.filter(([, table]) => hasStructure(table));
      if (described.length > 0) {
        const snapshotPath = joinPointer(path, 'snapshots', viewSnapshots.length);
        pointers.object(snapshotPath, entry.path);
        viewSnapshots.push({
          id: `${entry.id}~model`,
          origin: 'model',
          structures: described.map(([tableEntry, table], at) => {
            const structurePath = joinPointer(snapshotPath, 'structures', at);
            pointers.object(structurePath, tableEntry.path, { entityId: '' });
            return structure(tableEntry.id, table, structurePath, tableEntry.path, basisOf(table));
          }),
        });
      }
      for (const [snapshotEntry, snapshot] of snapshots) {
        if (ref(snapshot.store) !== entry.id) continue;
        const snapshotPath = joinPointer(path, 'snapshots', viewSnapshots.length);
        pointers.object(snapshotPath, snapshotEntry.path, {
          environmentId: 'environment',
          sourceId: 'citations',
          structures: 'tables',
        });
        const structures: View.EntityStructure[] = [];
        (snapshot.tables ?? []).forEach((item, at) => {
          const table =
            item.table !== undefined
              ? ref(item.table)
              : own.find(
                  ([, candidate]) =>
                    candidate.name === item.name &&
                    (item.schema === undefined || candidate.schema === item.schema),
                )?.[0].id;
          if (table === undefined) return;
          const structurePath = joinPointer(snapshotPath, 'structures', structures.length);
          const tablePath = joinPointer(snapshotEntry.path, 'tables', at);
          pointers.object(structurePath, tablePath, { entityId: 'table' });
          structures.push(
            structure(
              table,
              item,
              structurePath,
              tablePath,
              basisOf(snapshot, `/tables/${at}`),
              ownTables.get(table),
            ),
          );
        });
        viewSnapshots.push(
          compact<View.DataSnapshot>({
            id: snapshotEntry.id,
            origin: SNAPSHOT_ORIGINS[snapshot.origin],
            environmentId:
              snapshot.environment === undefined ? undefined : ref(snapshot.environment),
            capturedAt: snapshot.capturedAt,
            sourceId: citedSources(snapshot, ref)?.[0],
            description: snapshot.description ?? snapshot.summary,
            structures,
            ...extensions(snapshot),
          }),
        );
      }
      return compact<View.DataStore>({
        id: entry.id,
        componentId: storeComponent.get(entry.id) ?? `${entry.id}~component`,
        engine: store.engine ?? 'unknown',
        engineVersion: store.engineVersion,
        description: store.description,
        entities,
        snapshots: viewSnapshots.length > 0 ? viewSnapshots : undefined,
        formerIds: formerIds(entry),
        ...extensions(store),
      });
    },
    'dataStores',
  );

  /** The structure of one table, as a table or a snapshot gives it. */
  function structure(
    entityId: string,
    source: Oecm.Structure,
    viewPath: string,
    modelPath: string,
    basis: (pointer: string) => View.Basis | undefined,
    model?: Oecm.Table,
  ): View.EntityStructure {
    const keys: View.Key[] = [];
    const key = (
      value: View.Key,
      from: string,
      renames: Record<string, string> = { fields: 'columns' },
    ) => {
      pointers.object(
        joinPointer(viewPath, 'keys', keys.length),
        joinPointer(modelPath, ...from.split('/').filter(Boolean)),
        renames,
      );
      keys.push(value);
    };
    if (source.primaryKey)
      key(
        compact<View.Key>({
          name: source.primaryKey.name,
          kind: 'primary',
          fields: source.primaryKey.columns as View.Key['fields'],
          description: source.primaryKey.description,
        }),
        '/primaryKey',
      );
    (source.uniqueKeys ?? []).forEach((unique, at) =>
      key(
        compact<View.Key>({
          name: unique.name,
          kind: 'unique',
          fields: unique.columns as View.Key['fields'],
          description: unique.description,
        }),
        `/uniqueKeys/${at}`,
      ),
    );
    (source.columns ?? []).forEach((column, at) => {
      if (column.unique === true)
        key({ kind: 'unique', fields: [column.name] }, `/columns/${at}`, { fields: 'unique' });
    });
    /** The columns of the target table that a relation points to: its primary key by default. */
    const targetColumns = (relation: Oecm.Relation): string[] => {
      if (relation.targetColumns?.length) return relation.targetColumns;
      const target = index.resolve(relation.table);
      const table = tables.find(([candidate]) => candidate === target)?.[1];
      return table?.primaryKey?.columns ?? relation.columns;
    };
    const relations: View.Relation[] = [];
    (source.relations ?? []).forEach((relation, at) => {
      const reference: View.EntityReference = {
        entityId: ref(relation.table),
        fields: targetColumns(relation) as View.EntityReference['fields'],
      };
      if (relation.enforced !== false) {
        key(
          compact<View.Key>({
            name: relation.name,
            kind: 'foreign',
            fields: relation.columns as View.Key['fields'],
            references: reference,
            description: relation.description,
          }),
          `/relations/${at}`,
          {
            fields: 'columns',
            '/references/entityId': 'table',
            '/references/fields': 'targetColumns',
          },
        );
        return;
      }
      pointers.object(
        joinPointer(viewPath, 'relations', relations.length),
        joinPointer(modelPath, 'relations', at),
        {
          fields: 'columns',
          '/references/entityId': 'table',
          '/references/fields': 'targetColumns',
        },
      );
      relations.push(
        compact<View.Relation>({
          name: relation.name,
          fields: relation.columns as View.Relation['fields'],
          references: reference,
          cardinality: relation.cardinality,
          basis: basis(`/relations/${at}`),
          description: relation.description,
        }),
      );
    });
    pointers.set(joinPointer(viewPath, 'fields'), joinPointer(modelPath, 'columns'));
    return compact<View.EntityStructure>({
      entityId,
      fields: source.columns?.map((column, at) =>
        compact<View.Field>({
          name: column.name,
          type: column.type,
          nullable: column.nullable,
          default:
            column.default === undefined || column.default === null
              ? column.defaultExpression
              : String(column.default),
          description:
            column.description ??
            model?.columns?.find((item) => item.name === column.name)?.description,
          basis: basis(`/columns/${at}`),
        }),
      ),
      keys: keys.length > 0 ? keys : undefined,
      indexes: source.indexes?.length
        ? source.indexes.map((item, at) => {
            pointers.object(
              joinPointer(viewPath, 'indexes', at),
              joinPointer(modelPath, 'indexes', at),
              {
                fields: 'columns',
                method: 'type',
              },
            );
            return compact<View.Index>({
              name: item.name ?? '',
              fields: item.columns.map((part) =>
                typeof part === 'string' ? part : (part.column ?? part.expression ?? ''),
              ) as View.Index['fields'],
              unique: item.unique,
              method: item.type,
              description: item.description,
            });
          })
        : undefined,
      relations: relations.length > 0 ? relations : undefined,
    });
  }

  // Knowledge.
  dataset.sources = list(
    entities<Oecm.Source>('sources'),
    (entry, source, path) => {
      pointers.object(path, entry.path, {
        repositoryId: 'repository',
        commit: 'revision',
        documentId: 'document',
      });
      return compact<View.Source>({
        id: entry.id,
        kind:
          source.kind === 'repository'
            ? 'repository'
            : source.kind === 'document'
              ? 'document'
              : 'other',
        repositoryId: source.repository === undefined ? undefined : ref(source.repository),
        commit: source.revision,
        version: source.version,
        path: source.path,
        documentId: source.document === undefined ? undefined : ref(source.document),
        url: source.url,
        capturedAt: source.capturedAt,
        description: source.description ?? source.summary,
        ...extensions(source),
      });
    },
    'sources',
  );

  for (const key of Object.keys(dataset) as (keyof View.Dataset)[])
    if (dataset[key] === undefined) delete dataset[key];
  return { dataset, pointers, diagnostics };

  /** Converts the entities of a collection into a list of the view model, or undefined. */
  function list<T, V>(
    items: Entities<T>,
    convert: (entry: EntityEntry, value: T, path: string) => V,
    collection: string,
  ): V[] | undefined {
    if (items.length === 0) return undefined;
    return items.map(([entry, value], at) =>
      convert(entry, value, joinPointer('', collection, at)),
    );
  }
}

function datasetInfo(
  model: Oecm.OecmModel,
  index: EntityIndex,
  pointers: PointerMap,
): View.DatasetInfo {
  const name = model.title ?? model.name;
  const id = model.id ?? slug(name ?? '') ?? index.namespace ?? 'model';
  pointers.object('/dataset', '', { name: model.title === undefined ? 'name' : 'title' });
  return compact<View.DatasetInfo>({
    id,
    name: name ?? id,
    description: model.description,
    revision: model.revision,
    generatedAt: model.generatedAt,
    generator:
      model.generator && compact({ name: model.generator.name, version: model.generator.version }),
    ...extensions(model),
  });
}

/** The name the views show: the title in English, the name, or the local identifier. */
function displayName(value: Oecm.Named, entry: EntityEntry): string {
  return value.title ?? value.name ?? local(entry.id);
}

function nameRename(value: Oecm.Named): Record<string, string> {
  return { name: value.title !== undefined ? 'title' : 'name' };
}

function presenceRenames(): Record<string, string> {
  return { environmentIds: 'environments', exceptEnvironmentIds: 'exceptEnvironments' };
}

function entityRenames(): Record<string, string> {
  return {
    ...presenceRenames(),
    purpose: 'summary',
    sourceIds: 'citations',
    coverage: '/coverage/level',
    coverageNote: '/coverage/note',
  };
}

function local(id: string): string {
  return id.slice(id.lastIndexOf('/') + 1);
}

function slug(text: string): string | undefined {
  const value = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return value === '' ? undefined : value;
}

function formerIds(entry: EntityEntry): string[] | undefined {
  return entry.formerIds.length > 0 ? [...entry.formerIds] : undefined;
}

function nonEmpty<T>(list: readonly T[] | undefined): T[] | undefined {
  return list && list.length > 0 ? [...list] : undefined;
}

function unique(list: readonly string[]): string[] | undefined {
  const result = [...new Set(list)];
  return result.length > 0 ? result : undefined;
}

function links(list: readonly Oecm.Link[] | undefined): View.Link[] | undefined {
  return list?.length
    ? list.map((link) => ({ label: link.title ?? link.url, url: link.url }))
    : undefined;
}

/** The sources that the citations of an entity name. */
function citedSources(
  value: Oecm.Entity,
  ref: (reference: string) => string,
): string[] | undefined {
  const found = (value.citations ?? []).flatMap((citation) =>
    citation.source === undefined ? [] : [ref(citation.source)],
  );
  return unique(found);
}

/** How a member of a table is known, from the citations that name it in `about`. */
function basisOf(entity: Oecm.Entity, prefix = ''): (pointer: string) => View.Basis | undefined {
  return (pointer) => {
    const member = prefix + pointer;
    return entity.citations?.find((citation) =>
      citation.about?.some((about) => about === member || about.startsWith(`${member}/`)),
    )?.basis;
  };
}

function hasStructure(table: Oecm.Structure): boolean {
  return (
    table.columns !== undefined ||
    table.primaryKey !== undefined ||
    (table.uniqueKeys?.length ?? 0) > 0 ||
    (table.indexes?.length ?? 0) > 0 ||
    (table.relations?.length ?? 0) > 0
  );
}

function componentKind(kind: string | undefined): string {
  if (kind === undefined) return 'unknown';
  return KIND_ALIASES[kind] ?? kind;
}

function lifecycle(value: string | undefined): View.Component['lifecycle'] {
  if (value === 'deprecated' || value === 'retired') return value;
  return value === undefined ? undefined : 'active';
}

function protocol(value: string | undefined): string {
  if (value === undefined) return 'unknown';
  const lower = value.toLowerCase();
  return lower === 'https' ? 'http' : lower;
}

/**
 * What a component is built with, from its technologies: the first of each kind the view model
 * knows, with the version of the product, else of the runtime, the language or the framework.
 * Technologies of other kinds, or of none, are named together as the product.
 */
function technology(list: readonly Oecm.Technology[] | undefined): View.Technology | undefined {
  if (!list?.length) return undefined;
  const result: View.Technology = {};
  const versions = new Map<string, string>();
  const others: string[] = [];
  for (const item of list) {
    const name = typeof item === 'string' ? item : item.name;
    const kind = typeof item === 'string' ? undefined : item.kind;
    const version = typeof item === 'string' ? undefined : item.version;
    if (kind === 'library') continue;
    if (kind !== undefined && TECHNOLOGY_KINDS.has(kind)) {
      const field = kind as 'language' | 'runtime' | 'framework' | 'product';
      if (result[field] === undefined) {
        result[field] = name;
        if (version !== undefined) versions.set(field, version);
        continue;
      }
    }
    others.push(version === undefined ? name : `${name} ${version}`);
  }
  if (others.length > 0)
    result.product = [...(result.product === undefined ? [] : [result.product]), ...others].join(
      ', ',
    );
  const version = ['product', 'runtime', 'language', 'framework']
    .map((field) => versions.get(field))
    .find((item) => item !== undefined);
  if (version !== undefined) result.version = version;
  return Object.keys(result).length > 0 ? result : undefined;
}

/** The extension members of an object, which the views read where they know them. */
function extensions(value: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([key]) => key.startsWith('x-')));
}

/** Drops members whose value is undefined, so that the view model has no empty members. */
function compact<T>(value: { [K in keyof T]: T[K] | undefined } & Record<string, unknown>): T {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T;
}
