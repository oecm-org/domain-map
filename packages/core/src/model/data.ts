import type { Basis, DataSnapshot, EntityStructure, Field, Interaction } from '../view/types.ts';
import type { DatasetModel } from './model.ts';

/** What a snapshot's origin says about how its structure is known. */
export const ORIGIN_BASIS: Record<DataSnapshot['origin'], Basis> = {
  model: 'documented',
  migrations: 'declared',
  export: 'observed',
  documentation: 'documented',
  inferred: 'inferred',
};

/** The structure of one data entity in every snapshot that describes it. */
export function entityStructures(
  model: DatasetModel,
  entityId: string,
): { snapshot: DataSnapshot; structure: EntityStructure }[] {
  const store = model.dataEntities.get(entityId)?.store;
  return (store?.snapshots ?? []).flatMap((snapshot) =>
    snapshot.structures
      .filter((structure) => structure.entityId === entityId)
      .map((structure) => ({ snapshot, structure })),
  );
}

/** Interactions that read or write a data entity, with the access mode. */
export function entityUsage(
  model: DatasetModel,
  entityId: string,
): { interaction: Interaction; mode: string }[] {
  return [...model.interactions.values()].flatMap((interaction) =>
    (interaction.dataAccess ?? [])
      .filter((access) => access.entityId === entityId)
      .map((access) => ({ interaction, mode: access.mode })),
  );
}

export interface StructureDifference {
  fieldsOnlyInFirst: string[];
  fieldsOnlyInSecond: string[];
  changedFields: { name: string; first: Field; second: Field }[];
  indexesOnlyInFirst: string[];
  indexesOnlyInSecond: string[];
  keysOnlyInFirst: string[];
  keysOnlyInSecond: string[];
}

/**
 * Compares two structures of the same entity, for example the expected state from
 * migrations and the captured state of an environment. Names are compared exactly.
 */
export function compareStructures(
  first: EntityStructure,
  second: EntityStructure,
): StructureDifference {
  const fields = (structure: EntityStructure) =>
    new Map((structure.fields ?? []).map((field) => [field.name, field]));
  const firstFields = fields(first);
  const secondFields = fields(second);
  const changedFields = [...firstFields].flatMap(([name, field]) => {
    const other = secondFields.get(name);
    if (!other) return [];
    const same =
      field.type === other.type &&
      (field.nullable ?? true) === (other.nullable ?? true) &&
      field.default === other.default;
    return same ? [] : [{ name, first: field, second: other }];
  });
  const indexNames = (structure: EntityStructure) =>
    new Set((structure.indexes ?? []).map((index) => index.name));
  const keySignatures = (structure: EntityStructure) =>
    new Set(
      (structure.keys ?? []).map(
        (key) =>
          `${key.kind} (${key.fields.join(', ')})${key.references ? ` → ${key.references.entityId} (${key.references.fields.join(', ')})` : ''}`,
      ),
    );
  return {
    fieldsOnlyInFirst: onlyIn(new Set(firstFields.keys()), new Set(secondFields.keys())),
    fieldsOnlyInSecond: onlyIn(new Set(secondFields.keys()), new Set(firstFields.keys())),
    changedFields,
    indexesOnlyInFirst: onlyIn(indexNames(first), indexNames(second)),
    indexesOnlyInSecond: onlyIn(indexNames(second), indexNames(first)),
    keysOnlyInFirst: onlyIn(keySignatures(first), keySignatures(second)),
    keysOnlyInSecond: onlyIn(keySignatures(second), keySignatures(first)),
  };
}

export function hasDifferences(difference: StructureDifference): boolean {
  return Object.values(difference).some((list) => list.length > 0);
}

function onlyIn(set: ReadonlySet<string>, other: ReadonlySet<string>): string[] {
  return [...set].filter((value) => !other.has(value));
}
