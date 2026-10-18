import type { Dataset, EntityStructure } from '@domain-map/schema';
import { createDiagnostic, type Diagnostic } from './diagnostics.ts';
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
    ...uncoveredComponents(dataset),
    ...dataStructures(dataset, registry),
  ];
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

/** The trial extension x-phases: each phase starts with a step of its flow, in story order. */
function phases(dataset: Dataset): Diagnostic[] {
  return (dataset.flows ?? []).flatMap((flow, index) =>
    checkPhases(flow).problems.map((problem) =>
      createDiagnostic(
        problem.code,
        joinPointer(
          '',
          'flows',
          index,
          'x-phases',
          ...(problem.index === undefined ? [] : [problem.index]),
          ...(problem.property === undefined ? [] : [problem.property]),
        ),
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
