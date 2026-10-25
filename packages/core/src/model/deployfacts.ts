import type { DeploymentResource, Environment, Interaction } from '@domain-map/schema';
import type { DatasetModel } from './model.ts';

/** Where a component runs, as wide as it matters for a hybrid system. */
export type DeploymentSite = 'cloud' | 'datacenter' | 'outside' | 'unplaced';

export const DEPLOYMENT_SITE_LABEL: Record<DeploymentSite, string> = {
  cloud: 'Cloud',
  datacenter: 'On-premise',
  outside: 'Outside systems',
  unplaced: 'No recorded place',
};

/** How a component is hosted, from the kind of resource it is deployed to. */
export type DeploymentHosting = 'cluster' | 'managed' | 'machine' | 'outside' | 'unplaced';

export const DEPLOYMENT_HOSTING_LABEL: Record<DeploymentHosting, string> = {
  cluster: 'Cluster or container platform',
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

export interface DeploymentPlacement {
  resource: DeploymentResource;
  /** The resources from the outermost one down to this one. */
  path: DeploymentResource[];
}

/** An interaction whose two ends run in different places. */
export interface DeploymentCrossing {
  interaction: Interaction;
  from: DeploymentSite;
  to: DeploymentSite;
}

export interface DeploymentResourceNode {
  resource: DeploymentResource;
  children: DeploymentResourceNode[];
  /** Components deployed directly to this resource in the environment. */
  components: string[];
}

/** One environment as the deployment views show it. */
export interface EnvironmentDeployment {
  /** The environment, or undefined for a dataset without environments. */
  environment: Environment | undefined;
  /** The interactions that exist in it: those for every environment and its own. */
  interactions: Interaction[];
  /** Where each placed component runs. */
  placements: ReadonlyMap<string, DeploymentPlacement>;
  /** Components that take part: placed ones, and those without a place that a placed one uses. */
  running: ReadonlySet<string>;
  crossings: DeploymentCrossing[];
  /** The resources of the environment as a tree; those of other environments are left out. */
  tree: DeploymentResourceNode[];
}

export interface DeploymentRow {
  componentId: string;
  /** Where the component runs in each environment, by environment id ("" without any). */
  cells: Record<string, DeploymentPlacement | undefined>;
  /** What differs between the environments, in plain words. */
  notes: string[];
}

export interface DeploymentFacts {
  /** The environments in dataset order. */
  environments: Environment[];
  /** One environment; an unknown or missing id means the first one. */
  environment(id: string | undefined): EnvironmentDeployment;
  resourcePath(id: string): DeploymentResource[];
  /** The environment a resource belongs to: its own or its nearest parent's; none when shared. */
  resourceEnvironment(id: string): string | undefined;
  siteOfResource(id: string): DeploymentSite;
  site(componentId: string, environmentId: string | undefined): DeploymentSite;
  hosting(componentId: string, environmentId: string | undefined): DeploymentHosting;
  /** Every component against every environment, with what differs between them. */
  rows(): DeploymentRow[];
  /**
   * Networks with nothing deployed to them and nothing inside, such as a VPN: the links between
   * places that a dataset records.
   */
  links: DeploymentResource[];
}

const facts = new WeakMap<DatasetModel, DeploymentFacts>();

/** Where everything runs, worked out once per model. */
export function describeDeployment(model: DatasetModel): DeploymentFacts {
  const known = facts.get(model);
  if (known) return known;
  const environments = [...model.environments.values()];
  const paths = new Map<string, DeploymentResource[]>();
  const resourcePath = (id: string): DeploymentResource[] => {
    const cached = paths.get(id);
    if (cached) return cached;
    const resource = model.deploymentResources.get(id);
    if (!resource) return [];
    const seen = new Set([id]);
    const path = [resource];
    let parent = resource.parentId;
    // A cycle is reported by validation; stop at it here.
    while (parent !== undefined && !seen.has(parent)) {
      const next = model.deploymentResources.get(parent);
      if (!next) break;
      seen.add(parent);
      path.unshift(next);
      parent = next.parentId;
    }
    paths.set(id, path);
    return path;
  };
  const resourceEnvironment = (id: string) =>
    [...resourcePath(id)].reverse().find((item) => item.environmentId)?.environmentId;
  const siteOfResource = (id: string): DeploymentSite => {
    const root = resourcePath(id)[0];
    if (!root) return 'unplaced';
    return root.provider === 'on-premise' ? 'datacenter' : 'cloud';
  };
  const isOutside = (componentId: string) =>
    model.components.get(componentId)?.kind === 'external-system';

  const placementIn = (
    componentId: string,
    environmentId: string | undefined,
  ): DeploymentPlacement | undefined => {
    const deployments = model.deploymentsByComponent.get(componentId) ?? [];
    const deployment =
      (environmentId === undefined
        ? undefined
        : deployments.find((item) => item.environmentId === environmentId)) ??
      deployments.find((item) => item.environmentId === undefined);
    const resource =
      deployment === undefined ? undefined : model.deploymentResources.get(deployment.resourceId);
    return resource ? { resource, path: resourcePath(resource.id) } : undefined;
  };

  const byEnvironment = new Map<string, EnvironmentDeployment>();
  const environment = (wanted: string | undefined): EnvironmentDeployment => {
    const chosen =
      (wanted === undefined ? undefined : model.environments.get(wanted)) ?? environments[0];
    const key = chosen?.id ?? '';
    const cached = byEnvironment.get(key);
    if (cached) return cached;
    const id = chosen?.id;
    const interactions = [...model.interactions.values()].filter((item) => {
      const only = item.environmentIds ?? [];
      return id === undefined || only.length === 0 || only.includes(id);
    });
    const placements = new Map<string, DeploymentPlacement>();
    for (const component of model.components.values()) {
      const found = placementIn(component.id, id);
      if (found) placements.set(component.id, found);
    }
    // A component with deployments of its own runs only where they are; one without any, such
    // as an outside system or a channel, takes part where a placed component uses it.
    const running = new Set(placements.keys());
    const placeless = (componentId: string) =>
      (model.deploymentsByComponent.get(componentId) ?? []).length === 0;
    for (const interaction of interactions) {
      if (placements.has(interaction.sourceId) && placeless(interaction.targetId))
        running.add(interaction.targetId);
      if (placements.has(interaction.targetId) && placeless(interaction.sourceId))
        running.add(interaction.sourceId);
    }
    const siteIn = (componentId: string): DeploymentSite => {
      if (isOutside(componentId)) return 'outside';
      const found = placements.get(componentId);
      return found ? siteOfResource(found.resource.id) : 'unplaced';
    };
    const crossings = interactions
      .filter((item) => running.has(item.sourceId) && running.has(item.targetId))
      .map((interaction) => ({
        interaction,
        from: siteIn(interaction.sourceId),
        to: siteIn(interaction.targetId),
      }))
      .filter((item) => item.from !== item.to);

    const visible = [...model.deploymentResources.values()].filter((item) => {
      const owner = resourceEnvironment(item.id);
      return owner === undefined || id === undefined || owner === id;
    });
    const visibleIds = new Set(visible.map((item) => item.id));
    const deployed = new Map<string, string[]>();
    for (const [componentId, found] of placements) {
      const list = deployed.get(found.resource.id);
      if (list) list.push(componentId);
      else deployed.set(found.resource.id, [componentId]);
    }
    const children = new Map<string, DeploymentResource[]>();
    const roots: DeploymentResource[] = [];
    for (const item of visible) {
      if (item.parentId !== undefined && visibleIds.has(item.parentId)) {
        const list = children.get(item.parentId);
        if (list) list.push(item);
        else children.set(item.parentId, [item]);
      } else roots.push(item);
    }
    const build = (item: DeploymentResource, seen: Set<string>): DeploymentResourceNode => ({
      resource: item,
      children: (children.get(item.id) ?? [])
        .filter((child) => !seen.has(child.id))
        .map((child) => build(child, new Set([...seen, child.id]))),
      components: deployed.get(item.id) ?? [],
    });
    const result: EnvironmentDeployment = {
      environment: chosen,
      interactions,
      placements,
      running,
      crossings,
      tree: roots.map((item) => build(item, new Set([item.id]))),
    };
    byEnvironment.set(key, result);
    return result;
  };

  let rows: DeploymentRow[] | undefined;
  const result: DeploymentFacts = {
    environments,
    environment,
    resourcePath,
    resourceEnvironment,
    siteOfResource,
    site: (componentId, environmentId) => {
      if (isOutside(componentId)) return 'outside';
      const found = environment(environmentId).placements.get(componentId);
      return found ? siteOfResource(found.resource.id) : 'unplaced';
    },
    hosting: (componentId, environmentId) => {
      if (isOutside(componentId)) return 'outside';
      const found = environment(environmentId).placements.get(componentId);
      if (!found) return 'unplaced';
      if (MANAGED.has(found.resource.kind)) return 'managed';
      if (MACHINES.has(found.resource.kind)) return 'machine';
      return 'cluster';
    },
    rows: () => (rows ??= deploymentRows(model, environments, environment, isOutside)),
    links: [...model.deploymentResources.values()].filter(
      (item) =>
        item.kind === 'network' &&
        (model.deploymentsByResource.get(item.id) ?? []).length === 0 &&
        (model.childResources.get(item.id) ?? []).length === 0,
    ),
  };
  facts.set(model, result);
  return result;
}

function deploymentRows(
  model: DatasetModel,
  environments: readonly Environment[],
  environment: (id: string | undefined) => EnvironmentDeployment,
  isOutside: (componentId: string) => boolean,
): DeploymentRow[] {
  const name = (id: string) => (model.environments.get(id)?.name ?? id).toLowerCase();
  // Calls that exist in some environments only, by the component that makes them.
  const partial = new Map<string, string[]>();
  for (const interaction of model.interactions.values()) {
    const only = interaction.environmentIds ?? [];
    if (only.length === 0 || only.length >= environments.length) continue;
    const target = model.components.get(interaction.targetId)?.name ?? interaction.targetId;
    const note = `Only in ${only.map(name).join(', ')}: ${interaction.name ?? interaction.id} → ${target}.`;
    const list = partial.get(interaction.sourceId);
    if (list) list.push(note);
    else partial.set(interaction.sourceId, [note]);
  }
  const order = new Map([...model.domains.keys()].map((id, index) => [id, index]));
  // A dataset without environments has one column, keyed "".
  const columns = environments.length > 0 ? environments.map((item) => item.id) : [undefined];
  const placements = columns.map((id) => environment(id).placements);
  return [...model.components.values()]
    .sort(
      (a, b) =>
        (order.get(a.domainId ?? '') ?? order.size) - (order.get(b.domainId ?? '') ?? order.size) ||
        a.name.localeCompare(b.name),
    )
    .map((component) => {
      const cells: Record<string, DeploymentPlacement | undefined> = {};
      columns.forEach((id, index) => {
        cells[id ?? ''] = placements[index]?.get(component.id);
      });
      const placed = columns.filter((id) => cells[id ?? '']);
      const notes: string[] = [];
      if (isOutside(component.id)) notes.push('Outside: run by someone else.');
      else if (placed.length === 0) notes.push('The dataset records no place where it runs.');
      else if (placed.length < columns.length)
        notes.push(`Runs only in ${placed.map((id) => name(id ?? '')).join(' and ')}.`);
      else {
        const places = new Set(placed.map((id) => cells[id ?? '']?.resource.id));
        if (places.size > 1) notes.push('Runs on different resources in each environment.');
      }
      notes.push(...(partial.get(component.id) ?? []));
      return { componentId: component.id, cells, notes };
    });
}

/** "payments · Wallet cluster": the resource and the one that holds it, as a short label. */
/** A place a component runs in, and the environments where it runs there. */
export interface ComponentPlace {
  site: 'cloud' | 'datacenter';
  /** For the cloud: the provider of the outermost resource above it, when it names one. */
  provider?: string;
  /** By ID, in dataset order; empty in a dataset without environments. */
  environmentIds: string[];
}

const PROVIDER_NAMES: Record<string, string> = {
  aws: 'AWS',
  azure: 'Azure',
  gcp: 'Google Cloud',
  google: 'Google Cloud',
  oci: 'Oracle Cloud',
  oracle: 'Oracle Cloud',
  ibm: 'IBM Cloud',
  alibaba: 'Alibaba Cloud',
  digitalocean: 'DigitalOcean',
  hetzner: 'Hetzner',
};

/** A cloud provider as people name it: "AWS" for aws; others as the dataset writes them. */
export function providerName(provider: string): string {
  return PROVIDER_NAMES[provider.toLowerCase()] ?? provider;
}

/**
 * Where a component runs, on-premise or in the cloud of a provider: in one environment, or in
 * each of them with the environments of each place. A system that runs in several clouds has a
 * place for each. Outside systems and components without a recorded place have none.
 */
export function componentPlaces(
  model: DatasetModel,
  componentId: string,
  environmentId?: string,
): ComponentPlace[] {
  const facts = describeDeployment(model);
  const environments =
    environmentId !== undefined
      ? [environmentId]
      : facts.environments.length > 0
        ? facts.environments.map((item) => item.id)
        : [undefined];
  const places: ComponentPlace[] = [];
  for (const id of environments) {
    const site = facts.site(componentId, id);
    if (site !== 'cloud' && site !== 'datacenter') continue;
    const found = facts.environment(id).placements.get(componentId);
    const root = found ? facts.resourcePath(found.resource.id)[0] : undefined;
    const provider = site === 'cloud' ? root?.provider : undefined;
    let place = places.find((item) => item.site === site && item.provider === provider);
    if (!place) {
      place = { site, ...(provider !== undefined ? { provider } : {}), environmentIds: [] };
      places.push(place);
    }
    if (id !== undefined) place.environmentIds.push(id);
  }
  return places;
}

export function placementLabel(found: DeploymentPlacement | undefined): string {
  if (!found) return '';
  const parent = found.path.at(-2);
  return parent ? `${found.resource.name} · ${parent.name}` : found.resource.name;
}

/** The name of the boundary a crossing goes over, the same both ways. */
export function boundaryOf(crossing: { from: DeploymentSite; to: DeploymentSite }): string {
  return [crossing.from, crossing.to]
    .sort()
    .map((site) => DEPLOYMENT_SITE_LABEL[site])
    .join(' ↔ ');
}
