import type { Coverage } from './coverage.ts';
import { describeContracts } from './contractfacts.ts';
import { environmentsOf } from './environments.ts';
import type { DatasetModel } from './model.ts';
import { componentLabel } from './navigation.ts';

/** What the dataset knows about one component, as a row of the inventory. */
export interface InventoryRow {
  id: string;
  name: string;
  purpose: string;
  domainId?: string;
  kind: string;
  /** Language, runtime, framework and product, as the cards show them. */
  technology: string;
  coverage?: Coverage;
  lifecycle: 'active' | 'deprecated' | 'retired';
  peripheral: boolean;
  /** The environments it exists in, by ID: every one, unless it says otherwise. */
  presentIn: string[];
  /**
   * The environments a deployment places it in, by ID; one without an environment places it in
   * all of them. Empty when no deployment places it.
   */
  environments: string[];
  /** The protocols of its interactions, either way, the most used first. */
  protocols: string[];
  /** The contract documents that describe what it offers, by ID. */
  documents: string[];
  /** How many interactions reach it that no contract describes. */
  gaps: number;
}

/** Every component of a dataset with what is known about it, in dataset order. */
export function componentInventory(model: DatasetModel): InventoryRow[] {
  const contracts = describeContracts(model);
  const documents = new Map<string, Set<string>>();
  for (const document of contracts.documents)
    for (const id of [...document.providers, ...document.documentedOn])
      documents.set(id, (documents.get(id) ?? new Set()).add(document.id));
  const gaps = new Map<string, number>();
  for (const gap of contracts.gaps) gaps.set(gap.provider, (gaps.get(gap.provider) ?? 0) + 1);
  const everywhere = [...model.environments.keys()];

  return [...model.components.values()].map((component) => {
    const label = componentLabel(model, component.id);
    const protocols = new Map<string, number>();
    for (const interaction of [
      ...(model.incoming.get(component.id) ?? []),
      ...(model.outgoing.get(component.id) ?? []),
    ])
      protocols.set(interaction.protocol, (protocols.get(interaction.protocol) ?? 0) + 1);
    const environments = new Set<string>();
    for (const deployment of model.deploymentsByComponent.get(component.id) ?? [])
      for (const id of deployment.environmentId === undefined
        ? everywhere
        : [deployment.environmentId])
        environments.add(id);
    const row: InventoryRow = {
      id: component.id,
      name: component.name,
      purpose: label.purpose,
      kind: component.kind,
      technology: label.technology,
      lifecycle: component.lifecycle ?? 'active',
      peripheral: component.peripheral === true,
      presentIn: environmentsOf(model, component),
      environments: everywhere.filter((id) => environments.has(id)),
      protocols: [...protocols]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([protocol]) => protocol),
      documents: [...(documents.get(component.id) ?? [])],
      gaps: gaps.get(component.id) ?? 0,
    };
    if (component.domainId !== undefined) row.domainId = component.domainId;
    if (component.coverage !== undefined) row.coverage = component.coverage;
    return row;
  });
}
