import type { DeploymentResource, Interaction } from '@domain-map/core';
import { domains, model } from './data.ts';

/** The environments of the dataset, in dataset order. */
export const environments = [...model.environments.values()];

/** Where a component runs, as wide as it matters for a hybrid system. */
export type Site = 'cloud' | 'datacenter' | 'outside' | 'unplaced';

export const SITE_LABEL: Record<Site, string> = {
  cloud: 'Cloud account',
  datacenter: 'Data center',
  outside: 'Outside systems',
  unplaced: 'No recorded place',
};

/** How a component is hosted, from the kind of resource it is deployed to. */
export type Hosting = 'kubernetes' | 'managed' | 'machine' | 'outside' | 'unplaced';

export const HOSTING_LABEL: Record<Hosting, string> = {
  kubernetes: 'Kubernetes',
  managed: 'Managed service',
  machine: 'Virtual machine or host',
  outside: 'Outside system',
  unplaced: 'No recorded place',
};

const MANAGED = new Set([
  'bucket',
  'managed-gateway',
  'function',
  'managed-database',
  'managed-queue',
]);
const MACHINES = new Set(['vm', 'host']);

export function resource(id: string | undefined): DeploymentResource | undefined {
  return id === undefined ? undefined : model.deploymentResources.get(id);
}

/** The resources from the outermost one down to this one. */
export function resourcePath(id: string): DeploymentResource[] {
  const path: DeploymentResource[] = [];
  let current = resource(id);
  while (current) {
    path.unshift(current);
    current = resource(current.parentId);
  }
  return path;
}

/** The environment a resource belongs to: its own or its nearest parent's; none when shared. */
export function resourceEnvironment(id: string): string | undefined {
  return [...resourcePath(id)].reverse().find((item) => item.environmentId)?.environmentId;
}

export function siteOfResource(id: string): Site {
  const root = resourcePath(id)[0];
  if (!root) return 'unplaced';
  return root.provider === 'on-premise' ? 'datacenter' : 'cloud';
}

export interface Placement {
  resource: DeploymentResource;
  path: DeploymentResource[];
}

/** Where a component runs in an environment, if the dataset records it. */
export function placement(componentId: string, environmentId: string): Placement | undefined {
  const deployments = model.deploymentsByComponent.get(componentId) ?? [];
  const deployment =
    deployments.find((item) => item.environmentId === environmentId) ??
    deployments.find((item) => item.environmentId === undefined);
  const found = resource(deployment?.resourceId);
  return found ? { resource: found, path: resourcePath(found.id) } : undefined;
}

export function isOutside(componentId: string): boolean {
  return model.components.get(componentId)?.kind === 'external-system';
}

export function siteOf(componentId: string, environmentId: string): Site {
  if (isOutside(componentId)) return 'outside';
  const found = placement(componentId, environmentId);
  return found ? siteOfResource(found.resource.id) : 'unplaced';
}

export function hostingOf(componentId: string, environmentId: string): Hosting {
  if (isOutside(componentId)) return 'outside';
  const found = placement(componentId, environmentId);
  if (!found) return 'unplaced';
  const kind = found.resource.kind;
  if (MANAGED.has(kind)) return 'managed';
  if (MACHINES.has(kind)) return 'machine';
  return 'kubernetes';
}

/**
 * Whether a component takes part in an environment. A component with a recorded place takes
 * part where it is placed. One with no place anywhere, such as an outside system or a channel,
 * takes part where a placed component of that environment calls it or is called by it.
 */
export function runsIn(componentId: string, environmentId: string): boolean {
  if (placement(componentId, environmentId)) return true;
  if ((model.deploymentsByComponent.get(componentId) ?? []).length > 0) return false;
  return interactionsIn(environmentId).some((item) => {
    const other =
      item.sourceId === componentId
        ? item.targetId
        : item.targetId === componentId
          ? item.sourceId
          : undefined;
    return other !== undefined && placement(other, environmentId) !== undefined;
  });
}

/** The interactions that exist in an environment: those for every environment and its own. */
export function interactionsIn(environmentId: string): Interaction[] {
  return [...model.interactions.values()].filter((item) => {
    const only = item.environmentIds ?? [];
    return only.length === 0 || only.includes(environmentId);
  });
}

export interface Crossing {
  interaction: Interaction;
  from: Site;
  to: Site;
}

/** Interactions whose two ends run in different places, such as the cloud and the data center. */
export function crossings(environmentId: string): Crossing[] {
  return interactionsIn(environmentId)
    .filter(
      (interaction) =>
        runsIn(interaction.sourceId, environmentId) && runsIn(interaction.targetId, environmentId),
    )
    .map((interaction) => ({
      interaction,
      from: siteOf(interaction.sourceId, environmentId),
      to: siteOf(interaction.targetId, environmentId),
    }))
    .filter((item) => item.from !== item.to);
}

/** The name of the boundary a crossing goes over, the same both ways. */
export function boundaryOf(crossing: { from: Site; to: Site }): string {
  return [crossing.from, crossing.to]
    .sort()
    .map((site) => SITE_LABEL[site])
    .join(' ↔ ');
}

export interface ResourceNode {
  resource: DeploymentResource;
  children: ResourceNode[];
  /** Components deployed directly to this resource in the environment. */
  components: string[];
}

/** The resources of an environment as a tree; resources of other environments are left out. */
export function resourceTree(environmentId: string): ResourceNode[] {
  const visible = [...model.deploymentResources.values()].filter((item) => {
    const owner = resourceEnvironment(item.id);
    return owner === undefined || owner === environmentId;
  });
  const deployed = new Map<string, string[]>();
  for (const component of model.components.values()) {
    const found = placement(component.id, environmentId);
    if (!found) continue;
    deployed.set(found.resource.id, [...(deployed.get(found.resource.id) ?? []), component.id]);
  }
  const build = (item: DeploymentResource): ResourceNode => ({
    resource: item,
    children: visible.filter((child) => child.parentId === item.id).map(build),
    components: deployed.get(item.id) ?? [],
  });
  return visible.filter((item) => !item.parentId).map(build);
}

export interface MatrixRow {
  componentId: string;
  /** Where the component runs in each environment, by environment id. */
  cells: Record<string, Placement | undefined>;
  /** What differs between the environments, in plain words. */
  notes: string[];
}

/** Every component against every environment, with what differs between them. */
export function matrix(): MatrixRow[] {
  const order = new Map(domains.map((domain, index) => [domain.id, index]));
  return [...model.components.values()]
    .sort(
      (a, b) =>
        (order.get(a.domainId ?? '') ?? 99) - (order.get(b.domainId ?? '') ?? 99) ||
        a.name.localeCompare(b.name),
    )
    .map((component) => {
      const cells: Record<string, Placement | undefined> = {};
      for (const environment of environments)
        cells[environment.id] = placement(component.id, environment.id);
      const placed = environments.filter((environment) => cells[environment.id]);
      const notes: string[] = [];
      if (isOutside(component.id)) notes.push('Outside: run by someone else.');
      else if (placed.length === 0) notes.push('The dataset records no place where it runs.');
      else if (placed.length < environments.length)
        notes.push(
          `Runs only in ${placed.map((environment) => environment.name.toLowerCase()).join(' and ')}.`,
        );
      else {
        const places = new Set(placed.map((environment) => cells[environment.id]?.resource.id));
        if (places.size > 1) notes.push('Runs on different resources in each environment.');
      }
      for (const interaction of model.interactions.values()) {
        const only = interaction.environmentIds ?? [];
        if (only.length === 0 || only.length === environments.length) continue;
        if (interaction.sourceId !== component.id) continue;
        const target = model.components.get(interaction.targetId)?.name ?? interaction.targetId;
        const names = only.map((id) => model.environments.get(id)?.name ?? id).join(', ');
        notes.push(
          `Only in ${names.toLowerCase()}: ${interaction.name ?? interaction.id} → ${target}.`,
        );
      }
      return { componentId: component.id, cells, notes };
    });
}

/** "payments · Wallet cluster": the resource and the one that holds it, as a short label. */
export function placementLabel(found: Placement | undefined): string {
  if (!found) return '';
  const parent = found.path.at(-2);
  return parent ? `${found.resource.name} · ${parent.name}` : found.resource.name;
}
