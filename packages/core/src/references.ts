import type { Dataset } from '@domain-map/schema';
import { createDiagnostic, type Diagnostic } from './diagnostics.ts';
import type { Presence } from './model/environments.ts';
import { joinPointer } from './pointer.ts';
import { entityLabelWithArticle, type EntityType, type Registry } from './registry.ts';
import { walkSteps } from './steps.ts';

type Expected = readonly EntityType[] | 'any';

/** Reports references to IDs that do not exist or point at the wrong kind of object. */
export function referenceDiagnostics(dataset: Dataset, registry: Registry): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];

  const check = (id: string | undefined, path: string, expected: Expected) => {
    if (id === undefined) return;
    const entry = registry.byId.get(id);
    if (!entry) {
      const renamed = registry.byFormerId.get(id);
      const hint = renamed ? `; it was renamed to '${renamed.id}'` : '';
      diagnostics.push(
        createDiagnostic(
          'unknown-reference',
          path,
          `unknown ID '${id}'${describe(expected)}${hint}`,
        ),
      );
    } else if (expected !== 'any' && !expected.includes(entry.type)) {
      diagnostics.push(
        createDiagnostic(
          'wrong-reference-type',
          path,
          `'${id}' is ${entityLabelWithArticle(entry.type)}${describe(expected)}`,
          entry.path,
        ),
      );
    }
  };
  const checkAll = (ids: readonly string[] | undefined, path: string, expected: Expected) =>
    ids?.forEach((id, index) => check(id, joinPointer(path, index), expected));
  // The environments an element exists in, or does not.
  const checkPresence = (element: Presence, path: string) => {
    checkAll(element.environmentIds, joinPointer(path, 'environmentIds'), ['environment']);
    checkAll(element.exceptEnvironmentIds, joinPointer(path, 'exceptEnvironmentIds'), [
      'environment',
    ]);
  };

  dataset.glossary?.forEach((term, index) =>
    checkAll(term.relatedIds, joinPointer('', 'glossary', index, 'relatedIds'), 'any'),
  );
  dataset.domains?.forEach((domain, index) =>
    check(domain.parentId, joinPointer('', 'domains', index, 'parentId'), ['domain']),
  );
  dataset.systems?.forEach((system, index) => {
    const path = joinPointer('', 'systems', index);
    check(system.domainId, joinPointer(path, 'domainId'), ['domain']);
    checkAll(system.repositoryIds, joinPointer(path, 'repositoryIds'), ['repository']);
    checkAll(system.sourceIds, joinPointer(path, 'sourceIds'), ['source']);
  });
  dataset.components?.forEach((component, index) => {
    const path = joinPointer('', 'components', index);
    check(component.domainId, joinPointer(path, 'domainId'), ['domain']);
    check(component.systemId, joinPointer(path, 'systemId'), ['system']);
    check(component.parentId, joinPointer(path, 'parentId'), ['component']);
    checkAll(component.repositoryIds, joinPointer(path, 'repositoryIds'), ['repository']);
    checkPresence(component, path);
    checkAll(component.sourceIds, joinPointer(path, 'sourceIds'), ['source']);
    component.documentation?.forEach((target, targetIndex) =>
      check(target.documentId, joinPointer(path, 'documentation', targetIndex, 'documentId'), [
        'document',
      ]),
    );
  });
  dataset.deploymentResources?.forEach((resource, index) => {
    const path = joinPointer('', 'deploymentResources', index);
    check(resource.parentId, joinPointer(path, 'parentId'), ['deploymentResource']);
    check(resource.environmentId, joinPointer(path, 'environmentId'), ['environment']);
  });
  dataset.deployments?.forEach((deployment, index) => {
    const path = joinPointer('', 'deployments', index);
    check(deployment.componentId, joinPointer(path, 'componentId'), ['component']);
    check(deployment.resourceId, joinPointer(path, 'resourceId'), ['deploymentResource']);
    check(deployment.environmentId, joinPointer(path, 'environmentId'), ['environment']);
  });
  dataset.logSources?.forEach((source, index) => {
    const path = joinPointer('', 'logSources', index);
    source.writers.forEach((writer, writerIndex) =>
      check(writer.componentId, joinPointer(path, 'writers', writerIndex, 'componentId'), [
        'component',
      ]),
    );
    source.names.forEach((name, nameIndex) =>
      checkPresence(name, joinPointer(path, 'names', nameIndex)),
    );
  });
  dataset.interactions?.forEach((interaction, index) => {
    const path = joinPointer('', 'interactions', index);
    check(interaction.sourceId, joinPointer(path, 'sourceId'), ['component']);
    check(interaction.targetId, joinPointer(path, 'targetId'), ['component']);
    interaction.targets?.forEach((target, targetIndex) =>
      check(target.documentId, joinPointer(path, 'targets', targetIndex, 'documentId'), [
        'document',
      ]),
    );
    checkPresence(interaction, path);
    check(interaction.correlatesWith, joinPointer(path, 'correlatesWith'), ['interaction']);
    interaction.dataAccess?.forEach((access, accessIndex) =>
      check(access.entityId, joinPointer(path, 'dataAccess', accessIndex, 'entityId'), [
        'dataEntity',
      ]),
    );
  });
  dataset.relationships?.forEach((relationship, index) => {
    const path = joinPointer('', 'relationships', index);
    check(relationship.sourceId, joinPointer(path, 'sourceId'), 'any');
    check(relationship.targetId, joinPointer(path, 'targetId'), 'any');
  });
  dataset.flows?.forEach((flow, index) => {
    checkPresence(flow, joinPointer('', 'flows', index));
    walkSteps(flow.steps, joinPointer('', 'flows', index, 'steps'), (step, path) => {
      checkPresence(step, path);
      if (step.type === 'interaction') {
        check(step.interactionId, joinPointer(path, 'interactionId'), ['interaction']);
      } else if (step.type === 'action') {
        check(step.componentId, joinPointer(path, 'componentId'), ['component']);
      } else if (step.type === 'subflow') {
        check(step.flowId, joinPointer(path, 'flowId'), ['flow']);
      }
    });
  });
  dataset.documents?.forEach((document, index) =>
    check(document.sourceId, joinPointer('', 'documents', index, 'sourceId'), ['source']),
  );
  dataset.dataStores?.forEach((store, index) => {
    const path = joinPointer('', 'dataStores', index);
    check(store.componentId, joinPointer(path, 'componentId'), ['component']);
    store.snapshots?.forEach((snapshot, snapshotIndex) => {
      const snapshotPath = joinPointer(path, 'snapshots', snapshotIndex);
      check(snapshot.environmentId, joinPointer(snapshotPath, 'environmentId'), ['environment']);
      check(snapshot.sourceId, joinPointer(snapshotPath, 'sourceId'), ['source']);
      snapshot.structures.forEach((structure, structureIndex) => {
        const structurePath = joinPointer(snapshotPath, 'structures', structureIndex);
        check(structure.entityId, joinPointer(structurePath, 'entityId'), ['dataEntity']);
        structure.keys?.forEach((key, keyIndex) =>
          check(
            key.references?.entityId,
            joinPointer(structurePath, 'keys', keyIndex, 'references', 'entityId'),
            ['dataEntity'],
          ),
        );
        structure.relations?.forEach((relation, relationIndex) =>
          check(
            relation.references.entityId,
            joinPointer(structurePath, 'relations', relationIndex, 'references', 'entityId'),
            ['dataEntity'],
          ),
        );
      });
    });
  });
  dataset.sources?.forEach((source, index) => {
    const path = joinPointer('', 'sources', index);
    check(source.repositoryId, joinPointer(path, 'repositoryId'), ['repository']);
    check(source.documentId, joinPointer(path, 'documentId'), ['document']);
  });

  return diagnostics;
}

function describe(expected: Expected): string {
  if (expected === 'any') return '';
  return ` (expected ${expected.map(entityLabelWithArticle).join(' or ')})`;
}
