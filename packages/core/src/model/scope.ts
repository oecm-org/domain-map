import type { DatasetModel } from './model.ts';

/** What a scope picked by hand holds, and the IDs in it that name nothing it can hold. */
export interface PickedScope {
  componentIds: Set<string>;
  unknown: string[];
}

/**
 * The components a scope picked by hand holds: each component named with the parts that hang
 * from it, every component of a system named, and every component of a domain named or of its
 * subdomains. Any other ID is returned as unknown.
 */
export function pickedComponents(model: DatasetModel, ids: readonly string[]): PickedScope {
  const componentIds = new Set<string>();
  const unknown: string[] = [];
  const domains = new Set<string>();
  const addWithParts = (id: string) => {
    if (componentIds.has(id)) return;
    componentIds.add(id);
    for (const child of model.childComponents.get(id) ?? []) addWithParts(child);
  };
  for (const id of ids) {
    if (model.components.has(id)) addWithParts(id);
    else if (model.systems.has(id))
      for (const part of model.componentsBySystem.get(id) ?? []) addWithParts(part);
    else if (model.domains.has(id)) domains.add(id);
    else unknown.push(id);
  }
  if (domains.size > 0) {
    // Subdomains in any depth; a parent cycle is reported elsewhere and stops here.
    for (let grew = true; grew;) {
      grew = false;
      for (const domain of model.domains.values())
        if (
          domain.parentId !== undefined &&
          domains.has(domain.parentId) &&
          !domains.has(domain.id)
        ) {
          domains.add(domain.id);
          grew = true;
        }
    }
    for (const component of model.components.values())
      if (component.domainId !== undefined && domains.has(component.domainId))
        addWithParts(component.id);
  }
  return { componentIds, unknown };
}

/** The components one interaction away from a set, in either direction, outside it. */
export function neighborsOf(model: DatasetModel, componentIds: ReadonlySet<string>): Set<string> {
  const result = new Set<string>();
  for (const id of componentIds) {
    for (const interaction of model.outgoing.get(id) ?? [])
      if (!componentIds.has(interaction.targetId)) result.add(interaction.targetId);
    for (const interaction of model.incoming.get(id) ?? [])
      if (!componentIds.has(interaction.sourceId)) result.add(interaction.sourceId);
  }
  return result;
}
