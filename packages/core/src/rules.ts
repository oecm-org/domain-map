import type { Dataset, EntityStructure, Step } from '@domain-map/schema';
import { createDiagnostic, type Diagnostic } from './diagnostics.ts';
import { existsIn, type Presence } from './model/environments.ts';
import { checkPhases } from './model/phases.ts';
import { joinPointer } from './pointer.ts';
import type { Registry } from './registry.ts';
import { walkSteps } from './steps.ts';

/** Semantic rules beyond plain references: cycles, scoped uniqueness, data structures, hints. */
export function ruleDiagnostics(dataset: Dataset, registry: Registry): Diagnostic[] {
  return [
    ...parentCycles(dataset.domains, 'domains', 'domain'),
    ...parentCycles(dataset.components, 'components', 'component'),
    ...parentCycles(dataset.deploymentResources, 'deploymentResources', 'deployment resource'),
    ...subflowCycles(dataset),
    ...stepIds(dataset),
    ...phases(dataset),
    ...interactionHints(dataset),
    ...environments(dataset),
    ...uncoveredComponents(dataset),
    ...isolatedComponents(dataset),
    ...systems(dataset),
    ...conventions(dataset),
    ...dataStructures(dataset, registry),
    ...logSources(dataset),
  ];
}

/** A log source names each writer once, and each of its names says where it is in one way. */
function logSources(dataset: Dataset): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  dataset.logSources?.forEach((source, index) => {
    const path = joinPointer('', 'logSources', index);
    const writers = new Set<string>();
    source.writers.forEach((writer, writerIndex) => {
      if (writers.has(writer.componentId))
        diagnostics.push(
          createDiagnostic(
            'duplicate-entry',
            joinPointer(path, 'writers', writerIndex, 'componentId'),
            `log source '${source.id}' names component '${writer.componentId}' as a writer more than once`,
          ),
        );
      writers.add(writer.componentId);
    });
    source.names.forEach((name, nameIndex) => {
      if (!name.environmentIds?.length || !name.exceptEnvironmentIds?.length) return;
      diagnostics.push(
        createDiagnostic(
          'conflicting-environments',
          joinPointer(path, 'names', nameIndex, 'exceptEnvironmentIds'),
          `name '${name.name}' of log source '${source.id}' names the environments it is in and those it is not; give one of environmentIds and exceptEnvironmentIds`,
        ),
      );
    });
  });
  return diagnostics;
}

interface Parented {
  id: string;
  parentId?: string;
}

function parentCycles(
  items: readonly Parented[] | undefined,
  collection: string,
  label: string,
): Diagnostic[] {
  if (!items) return [];
  const parentOf = new Map(items.map((item) => [item.id, item.parentId]));
  const indexOf = new Map(items.map((item, index) => [item.id, index]));
  const reported = new Set<string>();
  const diagnostics: Diagnostic[] = [];

  for (const item of items) {
    const chain: string[] = [];
    let current: string | undefined = item.id;
    while (current !== undefined && !chain.includes(current)) {
      chain.push(current);
      current = parentOf.get(current);
    }
    if (current !== item.id) continue;
    const members = [...chain].sort();
    const key = members.join(' ');
    if (reported.has(key)) continue;
    reported.add(key);
    const first = members[0] ?? item.id;
    diagnostics.push(
      createDiagnostic(
        'parent-cycle',
        joinPointer('', collection, indexOf.get(first) ?? 0, 'parentId'),
        `the parents of ${label} '${first}' form a cycle: ${rotate(chain, first).join(' -> ')} -> ${first}`,
      ),
    );
  }
  return diagnostics;
}

function rotate(chain: string[], start: string): string[] {
  const index = chain.indexOf(start);
  return [...chain.slice(index), ...chain.slice(0, index)];
}

function subflowCycles(dataset: Dataset): Diagnostic[] {
  const flows = dataset.flows ?? [];
  const calls = new Map<string, { flowId: string; path: string }[]>();
  flows.forEach((flow, index) => {
    const list: { flowId: string; path: string }[] = [];
    walkSteps(flow.steps, joinPointer('', 'flows', index, 'steps'), (step, path) => {
      if (step.type === 'subflow')
        list.push({ flowId: step.flowId, path: joinPointer(path, 'flowId') });
    });
    calls.set(flow.id, list);
  });

  const diagnostics: Diagnostic[] = [];
  const reported = new Set<string>();
  const visit = (flowId: string, trail: string[]) => {
    for (const call of calls.get(flowId) ?? []) {
      const start = trail.indexOf(call.flowId);
      if (start !== -1) {
        const cycle = trail.slice(start);
        const key = [...cycle].sort().join(' ');
        if (!reported.has(key)) {
          reported.add(key);
          diagnostics.push(
            createDiagnostic(
              'subflow-cycle',
              call.path,
              `flows call each other in a cycle: ${[...cycle, call.flowId].join(' -> ')}`,
            ),
          );
        }
      } else if (calls.has(call.flowId)) {
        visit(call.flowId, [...trail, call.flowId]);
      }
    }
  };
  for (const flow of flows) visit(flow.id, [flow.id]);
  return diagnostics;
}

function stepIds(dataset: Dataset): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  dataset.flows?.forEach((flow, index) => {
    const seen = new Map<string, string>();
    walkSteps(flow.steps, joinPointer('', 'flows', index, 'steps'), (step, path) => {
      const first = seen.get(step.id);
      if (first === undefined) {
        seen.set(step.id, path);
        return;
      }
      diagnostics.push(
        createDiagnostic(
          'duplicate-id',
          joinPointer(path, 'id'),
          `step ID '${step.id}' is used more than once in flow '${flow.id}'`,
          joinPointer(first, 'id'),
        ),
      );
    });
  });
  return diagnostics;
}

/** The phases of a flow: unique IDs, each starting with a step of its flow, in story order. */
function phases(dataset: Dataset): Diagnostic[] {
  return (dataset.flows ?? []).flatMap((flow, index) =>
    checkPhases(flow).problems.map((problem) =>
      createDiagnostic(
        problem.code,
        joinPointer('', 'flows', index, 'phases', problem.index, problem.property),
        problem.message,
      ),
    ),
  );
}

function interactionHints(dataset: Dataset): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  dataset.interactions?.forEach((interaction, index) => {
    if (interaction.sourceId !== interaction.targetId) return;
    diagnostics.push(
      createDiagnostic(
        'self-interaction',
        joinPointer('', 'interactions', index, 'targetId'),
        `interaction '${interaction.id}' starts and ends at '${interaction.sourceId}'; use an action step in a flow for internal work`,
      ),
    );
  });
  return diagnostics;
}

/**
 * Where elements exist: one says it either way, never both; an interaction exists only where both
 * of its components do, and a deployment only where its component does.
 */
function environments(dataset: Dataset): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const both = (element: Presence & { id: string }, path: string) => {
    if (!element.environmentIds?.length || !element.exceptEnvironmentIds?.length) return;
    diagnostics.push(
      createDiagnostic(
        'conflicting-environments',
        joinPointer(path, 'exceptEnvironmentIds'),
        `'${element.id}' names the environments it exists in and those it does not; give one of environmentIds and exceptEnvironmentIds`,
      ),
    );
  };
  dataset.components?.forEach((component, index) =>
    both(component, joinPointer('', 'components', index)),
  );
  dataset.interactions?.forEach((interaction, index) =>
    both(interaction, joinPointer('', 'interactions', index)),
  );
  dataset.flows?.forEach((flow, index) => {
    both(flow, joinPointer('', 'flows', index));
    walkSteps(flow.steps, joinPointer('', 'flows', index, 'steps'), (step, path) =>
      both(step, path),
    );
  });

  const components = new Map((dataset.components ?? []).map((item) => [item.id, item]));
  const environmentIds = (dataset.environments ?? []).map((item) => item.id);
  const missing = (componentId: string, environmentId: string) => {
    const component = components.get(componentId);
    return component !== undefined && !existsIn(component, environmentId);
  };
  dataset.interactions?.forEach((interaction, index) => {
    for (const environmentId of environmentIds) {
      if (!existsIn(interaction, environmentId)) continue;
      const absent = [interaction.sourceId, interaction.targetId].find((id) =>
        missing(id, environmentId),
      );
      if (absent === undefined) continue;
      diagnostics.push(
        createDiagnostic(
          'environment-mismatch',
          joinPointer('', 'interactions', index),
          `interaction '${interaction.id}' exists in '${environmentId}', where component '${absent}' does not; say where the interaction exists`,
        ),
      );
      break;
    }
  });
  dataset.deployments?.forEach((deployment, index) => {
    if (deployment.environmentId === undefined) return;
    if (!missing(deployment.componentId, deployment.environmentId)) return;
    diagnostics.push(
      createDiagnostic(
        'environment-mismatch',
        joinPointer('', 'deployments', index, 'environmentId'),
        `component '${deployment.componentId}' is deployed in '${deployment.environmentId}', where it does not exist`,
      ),
    );
  });

  // A step happens where it, the steps around it and its flow say; what it uses must exist there.
  const interactions = new Map((dataset.interactions ?? []).map((item) => [item.id, item]));
  const steps = (list: readonly Step[], path: string, where: readonly string[]) =>
    list.forEach((step, index) => {
      const stepPath = joinPointer(path, index);
      const here = where.filter((environmentId) => existsIn(step, environmentId));
      const used =
        step.type === 'interaction'
          ? {
              what: 'interaction',
              id: step.interactionId,
              element: interactions.get(step.interactionId),
            }
          : step.type === 'action'
            ? { what: 'component', id: step.componentId, element: components.get(step.componentId) }
            : undefined;
      const element = used?.element;
      const absent = element && here.find((environmentId) => !existsIn(element, environmentId));
      if (used && absent !== undefined) {
        diagnostics.push(
          createDiagnostic(
            'environment-mismatch',
            stepPath,
            `step '${step.id}' happens in '${absent}', where ${used.what} '${used.id}' does not exist; say where the step happens`,
          ),
        );
      }
      if (step.type === 'choice' || step.type === 'parallel') {
        step.branches.forEach((branch, branchIndex) =>
          steps(branch.steps, joinPointer(stepPath, 'branches', branchIndex, 'steps'), here),
        );
      }
      if ('onFailure' in step && step.onFailure) {
        steps(step.onFailure.steps, joinPointer(stepPath, 'onFailure', 'steps'), here);
      }
    });
  dataset.flows?.forEach((flow, index) =>
    steps(
      flow.steps,
      joinPointer('', 'flows', index, 'steps'),
      environmentIds.filter((environmentId) => existsIn(flow, environmentId)),
    ),
  );
  return diagnostics;
}

function uncoveredComponents(dataset: Dataset): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  dataset.components?.forEach((component, index) => {
    if (component.coverage !== 'uncovered') return;
    const note = component.coverageNote ? `: ${component.coverageNote}` : '';
    diagnostics.push(
      createDiagnostic(
        'uncovered-component',
        joinPointer('', 'components', index),
        `component '${component.id}' is known to exist but not covered yet${note}`,
      ),
    );
  });
  return diagnostics;
}

/** Kinds that may stand outside every domain: shared messaging, outside systems, the unknown. */
const WITHOUT_DOMAIN = new Set(['broker', 'channel', 'external-system', 'unknown']);
/** Document formats that describe operations or messages an interaction can point at. */
/**
 * Systems and their components: a system serves one domain, which its components share; a
 * system without components says nothing. A component with parts that run on their own, as a
 * dataset of 0.5 wrote an application, is better a system: a note says how.
 */
function systems(dataset: Dataset): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const systems = new Map((dataset.systems ?? []).map((item) => [item.id, item]));
  const used = new Set<string>();
  dataset.components?.forEach((component, index) => {
    if (component.systemId === undefined) return;
    used.add(component.systemId);
    const system = systems.get(component.systemId);
    if (system?.domainId === undefined || component.domainId === system.domainId) return;
    diagnostics.push(
      createDiagnostic(
        'system-domain-mismatch',
        joinPointer('', 'components', index, component.domainId ? 'domainId' : 'systemId'),
        component.domainId
          ? `component '${component.id}' serves domain '${component.domainId}', but its system '${system.id}' serves '${system.domainId}'; a system and its components serve one domain`
          : `component '${component.id}' has no domain, but its system '${system.id}' serves '${system.domainId}'; give the component the same domainId`,
      ),
    );
  });
  dataset.systems?.forEach((system, index) => {
    if (used.has(system.id)) return;
    diagnostics.push(
      createDiagnostic(
        'empty-system',
        joinPointer('', 'systems', index),
        `system '${system.id}' has no components; name it in the systemId of the components it is made of`,
      ),
    );
  });

  const components = dataset.components ?? [];
  const involved = new Set(
    (dataset.interactions ?? []).flatMap((item) => [item.sourceId, item.targetId]),
  );
  const parts = new Map<string, string[]>();
  for (const component of components)
    if (component.parentId !== undefined)
      parts.set(component.parentId, [...(parts.get(component.parentId) ?? []), component.id]);
  const kindOf = new Map(components.map((item) => [item.id, item.kind]));
  components.forEach((component, index) => {
    const own = parts.get(component.id);
    // A broker holds its channels; that is what parentId is for.
    if (!own || component.kind === 'broker' || involved.has(component.id)) return;
    if (own.every((id) => kindOf.get(id) === 'channel')) return;
    diagnostics.push(
      createDiagnostic(
        'system-candidate',
        joinPointer('', 'components', index),
        `component '${component.id}' takes part in no interaction, while its parts (${own.join(', ')}) do; if they run on their own, make '${component.id}' a system: move it to systems and give its parts systemId '${component.id}' instead of parentId`,
      ),
    );
  });
  return diagnostics;
}

/**
 * Components that take part in no interaction, neither themselves nor through their parts or the
 * component they are part of: the map draws no line to them. Relationships and descriptions are
 * not drawn, so connections written only there are an easy slip to make. A dataset without any
 * interaction yet is left alone, as every component would be reported.
 */
function isolatedComponents(dataset: Dataset): Diagnostic[] {
  if (!dataset.interactions?.length) return [];
  const components = dataset.components ?? [];
  const parentOf = new Map(components.map((item) => [item.id, item.parentId]));
  const ancestors = (id: string) => {
    const found: string[] = [];
    for (let at = parentOf.get(id); at !== undefined && !found.includes(at); at = parentOf.get(at))
      found.push(at);
    return found;
  };
  const known = new Map<string, string>();
  for (const component of components) known.set(component.id, component.id);
  for (const component of components)
    for (const former of component.formerIds ?? [])
      if (!known.has(former)) known.set(former, component.id);
  const ends = dataset.interactions.flatMap((item) => [item.sourceId, item.targetId]);
  // An end that names no component may be meant for one of them; that reference comes first.
  if (ends.some((id) => !known.has(id))) return [];
  const involved = new Set(ends.map((id) => known.get(id) ?? id));
  // A component takes part through its parts: what is involved counts for its ancestors too.
  const reached = new Set([...involved].flatMap((id) => [id, ...ancestors(id)]));
  const diagnostics: Diagnostic[] = [];
  components.forEach((component, index) => {
    if (reached.has(component.id)) return;
    if (ancestors(component.id).some((id) => involved.has(id))) return;
    const related = (dataset.relationships ?? []).flatMap((item) =>
      item.sourceId === component.id
        ? [`${item.kind} '${item.targetId}'`]
        : item.targetId === component.id
          ? [`${item.kind} from '${item.sourceId}'`]
          : [],
    );
    const where = related.length
      ? `, only in relationships (${related.join(', ')}), which the map does not draw`
      : ', so the map draws no line to it';
    diagnostics.push(
      createDiagnostic(
        'isolated-component',
        joinPointer('', 'components', index),
        `component '${component.id}' takes part in no interaction${where}; record the calls and messages it sends or receives as interactions`,
      ),
    );
  });
  return diagnostics;
}

const API_FORMATS = new Set(['openapi', 'asyncapi', 'graphql', 'protobuf']);
/** Ways of talking in which the receiver answers, and so offers an API. */
const ANSWERED = new Set(['request-response', 'callback', 'polling', 'streaming']);
/** Kinds that keep or carry data, or are run by others, rather than offer an API of their own. */
const WITHOUT_API = new Set(['data-store', 'cache', 'channel', 'broker', 'external-system']);
/** Flows longer than this many steps get phases, for an outline before the steps. */
const PHASES_FROM = 10;

/**
 * The conventions of the producer guide that a dataset can be checked against: which components
 * have a domain, interactions that point at the operations or messages a document describes, and
 * phases for long flows.
 */
function conventions(dataset: Dataset): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const components = new Map((dataset.components ?? []).map((item) => [item.id, item]));
  const documents = new Map((dataset.documents ?? []).map((item) => [item.id, item]));

  if ((dataset.domains ?? []).length > 0)
    dataset.components?.forEach((component, index) => {
      if (component.domainId !== undefined || WITHOUT_DOMAIN.has(component.kind)) return;
      diagnostics.push(
        createDiagnostic(
          'missing-domain',
          joinPointer('', 'components', index),
          `component '${component.id}' (${component.kind}) has no domain; only brokers, shared channels, external systems and unknown dependencies stand outside every domain`,
        ),
      );
    });

  const interactions = dataset.interactions ?? [];
  const isChannel = (id: string) => components.get(id)?.kind === 'channel';
  const targeted = (predicate: (item: (typeof interactions)[number]) => boolean) =>
    interactions.some((item) => predicate(item) && (item.targets ?? []).length > 0);
  interactions.forEach((interaction, index) => {
    if ((interaction.targets ?? []).length > 0) return;
    let reason: string | undefined;
    if (
      isChannel(interaction.sourceId) &&
      targeted((item) => item.targetId === interaction.sourceId)
    )
      reason = `what is sent to channel '${interaction.sourceId}' names its message; name it here too`;
    else if (
      isChannel(interaction.targetId) &&
      targeted((item) => item.sourceId === interaction.targetId)
    )
      reason = `what is received from channel '${interaction.targetId}' names its message; name it here too`;
    else if (interaction.pattern === 'request-response' && interaction.protocol !== 'sql') {
      const documented = (components.get(interaction.targetId)?.documentation ?? []).find((item) =>
        API_FORMATS.has(documents.get(item.documentId)?.format ?? ''),
      );
      if (documented)
        reason = `component '${interaction.targetId}' documents its API in '${documented.documentId}'; point at the operation it uses`;
    }
    if (reason)
      diagnostics.push(
        createDiagnostic(
          'missing-targets',
          joinPointer('', 'interactions', index),
          `interaction '${interaction.id}' has no targets: ${reason}`,
        ),
      );
  });

  // A component whose own code was read and that answers calls offers an API: a contract says
  // what it offers, and the calls point at its operations. Calls that point at an operation have
  // their contract, such as those a gateway passes on to the services behind it.
  dataset.components?.forEach((component, index) => {
    if (component.coverage !== 'covered' || (component.documentation ?? []).length > 0) return;
    if (WITHOUT_API.has(component.kind)) return;
    const calls = interactions.filter(
      (item) =>
        item.targetId === component.id &&
        ANSWERED.has(item.pattern) &&
        item.protocol !== 'sql' &&
        !isChannel(item.sourceId) &&
        (item.targets ?? []).length === 0,
    );
    if (calls.length === 0) return;
    const protocols = [...new Set(calls.map((item) => item.protocol))].join(', ');
    diagnostics.push(
      createDiagnostic(
        'missing-contract',
        joinPointer('', 'components', index),
        `component '${component.id}' is covered and answers ${calls.length} call${calls.length === 1 ? '' : 's'} (${protocols}) that no contract describes: embed its OpenAPI, AsyncAPI or protobuf document, or write one from its routes, name it in documentation, and point the calls at its operations`,
      ),
    );
  });

  dataset.flows?.forEach((flow, index) => {
    if (flow.phases?.length) return;
    let steps = 0;
    walkSteps(flow.steps, '', () => {
      steps += 1;
    });
    if (steps > PHASES_FROM)
      diagnostics.push(
        createDiagnostic(
          'flow-without-phases',
          joinPointer('', 'flows', index),
          `flow '${flow.id}' has ${steps} steps and no phases; name its main stages for an outline`,
        ),
      );
  });
  return diagnostics;
}

function dataStructures(dataset: Dataset, registry: Registry): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];

  dataset.dataStores?.forEach((store, storeIndex) => {
    store.snapshots?.forEach((snapshot, snapshotIndex) => {
      const snapshotPath = joinPointer('', 'dataStores', storeIndex, 'snapshots', snapshotIndex);
      const structures = new Map<string, EntityStructure>();

      snapshot.structures.forEach((structure, structureIndex) => {
        const path = joinPointer(snapshotPath, 'structures', structureIndex);
        const owner = registry.byId.get(structure.entityId);
        if (owner?.type === 'dataEntity' && owner.ownerId !== store.id) {
          diagnostics.push(
            createDiagnostic(
              'wrong-reference-type',
              joinPointer(path, 'entityId'),
              `data entity '${structure.entityId}' belongs to data store '${owner.ownerId}', not '${store.id}'`,
              owner.path,
            ),
          );
        }
        if (structures.has(structure.entityId)) {
          diagnostics.push(
            createDiagnostic(
              'duplicate-entry',
              joinPointer(path, 'entityId'),
              `snapshot '${snapshot.id}' describes data entity '${structure.entityId}' more than once`,
            ),
          );
        } else {
          structures.set(structure.entityId, structure);
        }

        const fieldNames = new Set<string>();
        structure.fields?.forEach((field, fieldIndex) => {
          if (fieldNames.has(field.name)) {
            diagnostics.push(
              createDiagnostic(
                'duplicate-entry',
                joinPointer(path, 'fields', fieldIndex, 'name'),
                `field '${field.name}' is defined more than once`,
              ),
            );
          }
          fieldNames.add(field.name);
        });
      });

      // Field references are checked after all structures of the snapshot are known.
      snapshot.structures.forEach((structure, structureIndex) => {
        const path = joinPointer(snapshotPath, 'structures', structureIndex);
        const checkLocal = (fields: readonly string[], fieldsPath: string) =>
          checkFields(diagnostics, structure, fields, fieldsPath);
        const checkRemote = (entityId: string, fields: readonly string[], fieldsPath: string) => {
          const target = structures.get(entityId);
          if (target) checkFields(diagnostics, target, fields, fieldsPath);
        };
        structure.keys?.forEach((key, index) => {
          checkLocal(key.fields, joinPointer(path, 'keys', index, 'fields'));
          if (key.references) {
            const referencePath = joinPointer(path, 'keys', index, 'references', 'fields');
            checkRemote(key.references.entityId, key.references.fields, referencePath);
          }
        });
        structure.indexes?.forEach((index, indexPosition) =>
          checkLocal(index.fields, joinPointer(path, 'indexes', indexPosition, 'fields')),
        );
        structure.relations?.forEach((relation, index) => {
          checkLocal(relation.fields, joinPointer(path, 'relations', index, 'fields'));
          const referencePath = joinPointer(path, 'relations', index, 'references', 'fields');
          checkRemote(relation.references.entityId, relation.references.fields, referencePath);
        });
      });
    });
  });

  return diagnostics;
}

/** Fields can only be checked when the structure lists its fields. */
function checkFields(
  diagnostics: Diagnostic[],
  structure: EntityStructure,
  fields: readonly string[],
  path: string,
): void {
  if (!structure.fields) return;
  const known = new Set(structure.fields.map((field) => field.name));
  fields.forEach((name, index) => {
    if (known.has(name)) return;
    diagnostics.push(
      createDiagnostic(
        'unknown-field',
        joinPointer(path, index),
        `field '${name}' is not defined in the structure of '${structure.entityId}'`,
      ),
    );
  });
}
