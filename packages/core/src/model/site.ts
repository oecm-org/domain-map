import type { Interaction } from '@domain-map/schema';
import { flattenSteps, flowsInvolving, stepComponents } from './flows.ts';
import type { DatasetModel } from './model.ts';

/** The five families of pages a reader moves between. */
export type SiteFamily = 'architecture' | 'flows' | 'data' | 'contracts' | 'deployment';

export type SitePageKind =
  | 'home'
  | 'section'
  | 'domain'
  | 'system'
  | 'component'
  | 'flow'
  | 'store'
  | 'entity'
  | 'contract'
  | 'resource';

/** One page of the explorer, with its place in the tree of pages. */
export interface SitePage {
  /** A stable key, such as "component/wallet-service". */
  key: string;
  kind: SitePageKind;
  id: string;
  title: string;
  /** What it is, in words: "Flow", "Table in Wallet database"; empty for components. */
  label: string;
  summary: string;
  family?: SiteFamily;
  parent?: string;
  children: string[];
  /** The component kind, for a component page. */
  componentKind?: string;
  /** The domain whose color the page takes. */
  domainId?: string;
}

export interface SiteLinkGroup {
  title: string;
  links: { key: string; note?: string }[];
}

export const SITE_FAMILIES: readonly { family: SiteFamily; title: string; blurb: string }[] = [
  {
    family: 'architecture',
    title: 'Architecture',
    blurb: 'Domains, components and how they talk to each other.',
  },
  { family: 'flows', title: 'Flows', blurb: 'Business scenarios, step by step.' },
  {
    family: 'data',
    title: 'Data',
    blurb: 'Data stores, their tables and who reads or writes them.',
  },
  {
    family: 'contracts',
    title: 'Contracts',
    blurb: 'API and message contracts: operations, channels and formats.',
  },
  {
    family: 'deployment',
    title: 'Deployment',
    blurb: 'Where everything runs, from cloud accounts to namespaces.',
  },
];

/** The key of the group of components that belong to no domain. */
export const NO_DOMAIN_PAGE = 'domain/-';

const FORMATS: Record<string, string> = {
  openapi: 'OpenAPI',
  asyncapi: 'AsyncAPI',
  protobuf: 'Protocol Buffers',
  markdown: 'Document',
  'json-schema': 'JSON Schema',
  avro: 'Avro',
  graphql: 'GraphQL',
};

export interface SiteFacts {
  pages: ReadonlyMap<string, SitePage>;
  page(key: string): SitePage | undefined;
  /** The pages from the home page down to this one. */
  trail(key: string): SitePage[];
  /** The pages a page leads to, grouped by why. */
  related(key: string): SiteLinkGroup[];
  /** The components of a domain page, or of the group without a domain. */
  componentsIn(domainPageKey: string): string[];
}

const facts = new WeakMap<DatasetModel, SiteFacts>();

/** The pages of the explorer and the links between them, worked out once per model. */
export function describeSite(model: DatasetModel): SiteFacts {
  const known = facts.get(model);
  if (known) return known;

  const pages = new Map<string, SitePage>();
  const add = (page: Omit<SitePage, 'children'>) => {
    const full: SitePage = { ...page, children: [] };
    pages.set(full.key, full);
    if (full.parent) pages.get(full.parent)?.children.push(full.key);
    return full;
  };
  const info = model.dataset.dataset;
  add({
    key: 'home',
    kind: 'home',
    id: 'home',
    title: info.name,
    label: 'Home',
    summary: info.description ?? 'Everything the dataset records, in five families.',
  });
  for (const { family, title, blurb } of SITE_FAMILIES) {
    add({
      key: `section/${family}`,
      kind: 'section',
      id: family,
      title,
      label: 'Section',
      summary: blurb,
      family,
      parent: 'home',
    });
  }

  // Architecture: the domains, then the components without a domain as a group of their own.
  for (const domain of model.domains.values()) {
    add({
      key: `domain/${domain.id}`,
      kind: 'domain',
      id: domain.id,
      title: domain.name,
      label: 'Domain',
      summary: domain.description ?? '',
      family: 'architecture',
      parent: 'section/architecture',
      domainId: domain.id,
    });
  }
  const members = new Map<string, string[]>();
  const domainKeyOf = (domainId: string | undefined) =>
    domainId !== undefined && model.domains.has(domainId) ? `domain/${domainId}` : NO_DOMAIN_PAGE;
  for (const component of model.components.values()) {
    const domainKey = domainKeyOf(component.domainId);
    const list = members.get(domainKey);
    if (list) list.push(component.id);
    else members.set(domainKey, [component.id]);
  }
  // A system stands in its own domain, or else in that of its first component.
  const systemParent = new Map<string, string>();
  for (const system of model.systems.values()) {
    const first = model.componentsBySystem.get(system.id)?.[0];
    systemParent.set(
      system.id,
      domainKeyOf(
        system.domainId ??
          (first === undefined ? undefined : model.components.get(first)?.domainId),
      ),
    );
  }
  if (members.has(NO_DOMAIN_PAGE) || [...systemParent.values()].includes(NO_DOMAIN_PAGE)) {
    add({
      key: NO_DOMAIN_PAGE,
      kind: 'domain',
      id: '-',
      title: 'Without a domain',
      label: 'Group',
      summary: 'Channels, brokers and outside systems that belong to no domain.',
      family: 'architecture',
      parent: 'section/architecture',
    });
  }
  for (const system of model.systems.values()) {
    const domainId = system.domainId ?? undefined;
    add({
      key: `system/${system.id}`,
      kind: 'system',
      id: system.id,
      title: system.name,
      label: 'System',
      summary: system.purpose ?? system.description ?? '',
      family: 'architecture',
      parent: systemParent.get(system.id) ?? NO_DOMAIN_PAGE,
      ...(domainId !== undefined ? { domainId } : {}),
    });
  }
  for (const [domainKey, ids] of members) {
    for (const id of ids) {
      const component = model.components.get(id);
      if (!component) continue;
      // A component of a system stands under its system.
      const systemKey =
        component.systemId !== undefined && model.systems.has(component.systemId)
          ? `system/${component.systemId}`
          : undefined;
      add({
        key: `component/${id}`,
        kind: 'component',
        id,
        title: component.name,
        label: '',
        summary: component.purpose ?? '',
        family: 'architecture',
        parent: systemKey ?? domainKey,
        componentKind: component.kind,
        ...(component.domainId !== undefined ? { domainId: component.domainId } : {}),
      });
    }
  }

  for (const flow of model.flows.values()) {
    add({
      key: `flow/${flow.id}`,
      kind: 'flow',
      id: flow.id,
      title: flow.name,
      label: 'Flow',
      summary: flow.trigger ? `Starts when ${lowerFirst(flow.trigger)}` : (flow.description ?? ''),
      family: 'flows',
      parent: 'section/flows',
    });
  }

  for (const store of model.dataStores.values()) {
    const component = model.components.get(store.componentId);
    const domainId = component?.domainId;
    add({
      key: `store/${store.id}`,
      kind: 'store',
      id: store.id,
      title: component?.name ?? store.id,
      label: `Data store · ${store.engine}`,
      summary: store.description ?? component?.purpose ?? '',
      family: 'data',
      parent: 'section/data',
      ...(domainId !== undefined ? { domainId } : {}),
    });
    for (const entity of store.entities) {
      add({
        key: `entity/${entity.id}`,
        kind: 'entity',
        id: entity.id,
        title: entity.namespace ? `${entity.namespace}.${entity.name}` : entity.name,
        label: `${capitalize(entity.kind ?? 'entity')} in ${component?.name ?? store.id}`,
        summary: entity.description ?? '',
        family: 'data',
        parent: `store/${store.id}`,
        ...(domainId !== undefined ? { domainId } : {}),
      });
    }
  }

  // Who offers and who uses each document, from the targets of the interactions.
  const providers = new Map<string, Set<string>>();
  const users = new Map<string, Set<string>>();
  const put = (map: Map<string, Set<string>>, key: string, value: string) => {
    const set = map.get(key);
    if (set) set.add(value);
    else map.set(key, new Set([value]));
  };
  const access = new Map<string, { componentId: string; mode: string }[]>();
  for (const interaction of model.interactions.values()) {
    for (const documentId of documentsOf(interaction)) {
      put(providers, documentId, interaction.targetId);
      put(users, documentId, interaction.sourceId);
    }
    for (const item of interaction.dataAccess ?? []) {
      const list = access.get(item.entityId) ?? [];
      if (
        !list.some(
          (other) => other.componentId === interaction.sourceId && other.mode === item.mode,
        )
      )
        list.push({ componentId: interaction.sourceId, mode: item.mode });
      access.set(item.entityId, list);
    }
  }
  const name = (id: string) => model.components.get(id)?.name ?? id;
  for (const document of model.documents.values()) {
    const offered = [...(providers.get(document.id) ?? [])];
    add({
      key: `contract/${document.id}`,
      kind: 'contract',
      id: document.id,
      title: document.name,
      label: `${FORMATS[document.format] ?? document.format}${document.documentVersion ? ` · ${document.documentVersion}` : ''}`,
      summary: offered.length > 0 ? `Offered by ${offered.map(name).join(', ')}.` : '',
      family: 'contracts',
      parent: 'section/contracts',
    });
  }

  // Parents first, so that every resource finds the page of its parent; dataset order otherwise.
  const depth = (id: string | undefined, seen = new Set<string>()): number => {
    if (id === undefined || seen.has(id)) return 0;
    seen.add(id);
    return 1 + depth(model.deploymentResources.get(id)?.parentId, seen);
  };
  const resources = [...model.deploymentResources.values()]
    .map((resource, index) => ({ resource, index, depth: depth(resource.id) }))
    .sort((a, b) => a.depth - b.depth || a.index - b.index);
  for (const { resource } of resources) {
    const environment = resource.environmentId
      ? model.environments.get(resource.environmentId)?.name
      : undefined;
    const parent =
      resource.parentId && pages.has(`resource/${resource.parentId}`)
        ? `resource/${resource.parentId}`
        : 'section/deployment';
    add({
      key: `resource/${resource.id}`,
      kind: 'resource',
      id: resource.id,
      title: resource.name,
      label: `${capitalize(resource.kind.replace(/-/g, ' '))}${environment ? ` · ${environment}` : ''}`,
      summary: resource.description ?? '',
      family: 'deployment',
      parent,
    });
  }
  const order = new Map(resources.map(({ resource, index }) => [`resource/${resource.id}`, index]));
  for (const page of pages.values()) {
    if (page.kind === 'resource' || page.key === 'section/deployment')
      page.children.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
  }

  // Flows are few; their interactions and components are worked out when first asked for.
  const flowInteractionsCache = new Map<string, Interaction[]>();
  const flowInteractions = (flowId: string): Interaction[] => {
    const cached = flowInteractionsCache.get(flowId);
    if (cached) return cached;
    const flow = model.flows.get(flowId);
    const result = flow
      ? flattenSteps(flow.steps).flatMap(({ step }) => {
          const interaction =
            step.type === 'interaction' ? model.interactions.get(step.interactionId) : undefined;
          return interaction ? [interaction] : [];
        })
      : [];
    flowInteractionsCache.set(flowId, result);
    return result;
  };
  const flowComponentsCache = new Map<string, string[]>();
  const flowComponents = (flowId: string): string[] => {
    const cached = flowComponentsCache.get(flowId);
    if (cached) return cached;
    const flow = model.flows.get(flowId);
    const ids: string[] = [];
    for (const { step } of flow ? flattenSteps(flow.steps) : []) {
      for (const id of stepComponents(model, step)) if (!ids.includes(id)) ids.push(id);
    }
    flowComponentsCache.set(flowId, ids);
    return ids;
  };
  const contractsOffered = (componentId: string) => [
    ...new Set((model.incoming.get(componentId) ?? []).flatMap(documentsOf)),
  ];

  const related = (key: string): SiteLinkGroup[] => {
    const current = pages.get(key);
    if (!current) return [];
    const groups: SiteLinkGroup[] = [];
    const group = (title: string, links: SiteLinkGroup['links']) => {
      const seen = new Set<string>();
      const unique = links.filter((link) => {
        if (link.key === key || !pages.has(link.key) || seen.has(link.key)) return false;
        seen.add(link.key);
        return true;
      });
      if (unique.length > 0) groups.push({ title, links: unique });
    };
    const components = (ids: Iterable<string>) =>
      [...ids].map((id) => ({ key: `component/${id}` }));
    const flowKeys = (test: (flowId: string) => boolean) =>
      [...model.flows.keys()].filter(test).map((id) => ({ key: `flow/${id}` }));

    switch (current.kind) {
      case 'home':
      case 'section':
        group(
          'In this section',
          current.children.map((child) => ({ key: child })),
        );
        break;
      case 'domain': {
        const ids = members.get(key) ?? [];
        const inside = new Set(ids);
        group(
          'Systems',
          current.children
            .filter((child) => child.startsWith('system/'))
            .map((child) => ({ key: child })),
        );
        group('Components', components(ids));
        group(
          'Flows',
          flowKeys((flowId) => flowComponents(flowId).some((id) => inside.has(id))),
        );
        group(
          'Data stores',
          [...model.dataStores.values()]
            .filter((store) => inside.has(store.componentId))
            .map((store) => ({ key: `store/${store.id}` })),
        );
        group(
          'Contracts',
          ids.flatMap(contractsOffered).map((id) => ({ key: `contract/${id}` })),
        );
        break;
      }
      case 'system': {
        const ids = model.componentsBySystem.get(current.id) ?? [];
        const inside = new Set(ids);
        group('Domain', current.parent ? [{ key: current.parent }] : []);
        group('Components', components(ids));
        group(
          'Calls or sends to',
          ids.flatMap((id) =>
            (model.outgoing.get(id) ?? [])
              .filter((item) => !inside.has(item.targetId))
              .map((item) => ({ key: `component/${item.targetId}`, note: item.protocol })),
          ),
        );
        group(
          'Called by or receives from',
          ids.flatMap((id) =>
            (model.incoming.get(id) ?? [])
              .filter((item) => !inside.has(item.sourceId))
              .map((item) => ({ key: `component/${item.sourceId}`, note: item.protocol })),
          ),
        );
        group(
          'Takes part in',
          flowKeys((flowId) => flowComponents(flowId).some((id) => inside.has(id))),
        );
        group(
          'Data stores',
          [...model.dataStores.values()]
            .filter((store) => inside.has(store.componentId))
            .map((store) => ({ key: `store/${store.id}` })),
        );
        group(
          'Contracts',
          ids.flatMap(contractsOffered).map((id) => ({ key: `contract/${id}` })),
        );
        break;
      }
      case 'component': {
        const component = model.components.get(current.id);
        const inSystem = current.parent?.startsWith('system/') === true;
        if (inSystem) group('System', current.parent ? [{ key: current.parent }] : []);
        group(
          'Domain',
          inSystem
            ? [{ key: domainKeyOf(component?.domainId) }]
            : current.parent
              ? [{ key: current.parent }]
              : [],
        );
        group(
          'Calls or sends to',
          (model.outgoing.get(current.id) ?? []).map((item) => ({
            key: `component/${item.targetId}`,
            note: item.protocol,
          })),
        );
        group(
          'Called by or receives from',
          (model.incoming.get(current.id) ?? []).map((item) => ({
            key: `component/${item.sourceId}`,
            note: item.protocol,
          })),
        );
        group(
          'Takes part in',
          flowsInvolving(model, current.id).map((flow) => ({ key: `flow/${flow.id}` })),
        );
        const stores = [...model.dataStores.values()].filter(
          (item) => item.componentId === current.id,
        );
        group('Data', [
          ...stores.map((store) => ({ key: `store/${store.id}`, note: 'holds' })),
          ...(model.outgoing.get(current.id) ?? []).flatMap((item) =>
            (item.dataAccess ?? []).map((entry) => ({
              key: `entity/${entry.entityId}`,
              note: entry.mode,
            })),
          ),
        ]);
        group(
          'Contracts it offers',
          contractsOffered(current.id).map((id) => ({ key: `contract/${id}` })),
        );
        group(
          'Contracts it uses',
          (model.outgoing.get(current.id) ?? [])
            .flatMap(documentsOf)
            .map((id) => ({ key: `contract/${id}` })),
        );
        group(
          'Runs on',
          (model.deploymentsByComponent.get(current.id) ?? []).map((deployment) => {
            const environment = deployment.environmentId
              ? model.environments.get(deployment.environmentId)?.name
              : undefined;
            return {
              key: `resource/${deployment.resourceId}`,
              ...(environment ? { note: environment } : {}),
            };
          }),
        );
        break;
      }
      case 'flow': {
        group('Components, in order of appearance', components(flowComponents(current.id)));
        const interactions = flowInteractions(current.id);
        group(
          'Contracts used',
          interactions.flatMap(documentsOf).map((id) => ({ key: `contract/${id}` })),
        );
        group(
          'Data touched',
          interactions.flatMap((item) =>
            (item.dataAccess ?? []).map((entry) => ({
              key: `entity/${entry.entityId}`,
              note: entry.mode,
            })),
          ),
        );
        const flow = model.flows.get(current.id);
        const subflows = flow
          ? flattenSteps(flow.steps).flatMap(({ step }) =>
              step.type === 'subflow' ? [{ key: `flow/${step.flowId}`, note: 'runs' }] : [],
            )
          : [];
        const callers = [...model.flows.values()]
          .filter((other) =>
            flattenSteps(other.steps).some(
              ({ step }) => step.type === 'subflow' && step.flowId === current.id,
            ),
          )
          .map((other) => ({ key: `flow/${other.id}`, note: 'run by' }));
        group('Other flows', [...subflows, ...callers]);
        break;
      }
      case 'store': {
        const store = model.dataStores.get(current.id);
        if (!store) break;
        group(
          'Tables',
          current.children.map((child) => ({ key: child })),
        );
        group('Component', [{ key: `component/${store.componentId}` }]);
        group(
          'Used by',
          store.entities.flatMap((entity) =>
            (access.get(entity.id) ?? []).map((item) => ({ key: `component/${item.componentId}` })),
          ),
        );
        break;
      }
      case 'entity': {
        const entry = model.dataEntities.get(current.id);
        if (!entry) break;
        group('Stored in', [{ key: `store/${entry.store.id}` }]);
        const list = access.get(current.id) ?? [];
        group(
          'Written by',
          list
            .filter((item) => item.mode !== 'read')
            .map((item) => ({ key: `component/${item.componentId}`, note: item.mode })),
        );
        group(
          'Read by',
          list
            .filter((item) => item.mode === 'read')
            .map((item) => ({ key: `component/${item.componentId}`, note: item.mode })),
        );
        group(
          'Flows',
          flowKeys((flowId) =>
            flowInteractions(flowId).some((item) =>
              (item.dataAccess ?? []).some((other) => other.entityId === current.id),
            ),
          ),
        );
        break;
      }
      case 'contract': {
        group('Offered by', components(providers.get(current.id) ?? []));
        group('Used by', components(users.get(current.id) ?? []));
        group(
          'Flows',
          flowKeys((flowId) =>
            flowInteractions(flowId).some((item) => documentsOf(item).includes(current.id)),
          ),
        );
        break;
      }
      case 'resource': {
        const resource = model.deploymentResources.get(current.id);
        if (resource?.parentId) group('Inside', [{ key: `resource/${resource.parentId}` }]);
        group(
          'Contains',
          current.children.map((child) => ({ key: child })),
        );
        group(
          'Runs',
          (model.deploymentsByResource.get(current.id) ?? []).map((deployment) => {
            const environment = deployment.environmentId
              ? model.environments.get(deployment.environmentId)?.name
              : undefined;
            return {
              key: `component/${deployment.componentId}`,
              ...(environment ? { note: environment } : {}),
            };
          }),
        );
        break;
      }
    }
    return groups;
  };

  const result: SiteFacts = {
    pages,
    page: (key) => pages.get(key),
    trail: (key) => {
      const trail: SitePage[] = [];
      const seen = new Set<string>();
      let current = pages.get(key);
      while (current && !seen.has(current.key)) {
        seen.add(current.key);
        trail.unshift(current);
        current = current.parent ? pages.get(current.parent) : undefined;
      }
      return trail;
    },
    related,
    componentsIn: (domainPageKey) => members.get(domainPageKey) ?? [],
  };
  facts.set(model, result);
  return result;
}

function documentsOf(interaction: Interaction): string[] {
  return (interaction.targets ?? []).map((target) => target.documentId);
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}
