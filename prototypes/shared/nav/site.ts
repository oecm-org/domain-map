// The pages of the explorer and the links between them, the same for every navigation
// prototype: they differ only in how a reader gets from one page to the next.
import { flattenSteps, flowsInvolving, stepComponents, type Interaction } from '@domain-map/core';
import { domains, model } from '../data.ts';
import { kindInfo } from '../kinds.tsx';

/** The five families of views a reader moves between. */
export type Family = 'architecture' | 'flows' | 'data' | 'contracts' | 'deployment';

export type PageKind =
  | 'home'
  | 'section'
  | 'domain'
  | 'component'
  | 'flow'
  | 'store'
  | 'entity'
  | 'contract'
  | 'resource';

export interface Page {
  /** Stable address, such as "component/wallet-service". */
  key: string;
  kind: PageKind;
  id: string;
  title: string;
  /** What kind of thing it is, in words: "Service", "Flow", "Table in Wallet database". */
  label: string;
  summary: string;
  family?: Family;
  parent?: string;
  children: string[];
  /** A component kind for the icon, or the page kind. */
  icon: string;
  /** The domain color slot, 0 when the page has none. */
  slot: number;
}

export interface LinkGroup {
  title: string;
  links: { key: string; note?: string }[];
}

export const FAMILIES: { family: Family; title: string; blurb: string }[] = [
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

export const FORMATS: Record<string, string> = {
  openapi: 'OpenAPI',
  asyncapi: 'AsyncAPI',
  protobuf: 'Protocol Buffers',
  markdown: 'Document',
  'json-schema': 'JSON Schema',
  avro: 'Avro',
};

const pages = new Map<string, Page>();

function add(page: Omit<Page, 'children' | 'slot' | 'icon'> & { icon?: string; slot?: number }) {
  const full: Page = { children: [], slot: 0, icon: page.kind, ...page };
  pages.set(full.key, full);
  if (full.parent) pages.get(full.parent)?.children.push(full.key);
  return full;
}

const datasetName = model.dataset.dataset.name;

add({
  key: 'home',
  kind: 'home',
  id: 'home',
  title: datasetName,
  label: 'Overview',
  summary: model.dataset.dataset.description ?? 'Everything the dataset records, in five families.',
});
for (const { family, title, blurb } of FAMILIES) {
  add({
    key: `section/${family}`,
    kind: 'section',
    id: family,
    title,
    label: 'Section',
    summary: blurb,
    family,
    parent: 'home',
    icon: family,
  });
}

// Architecture: domains, then the components without a domain as their own group.
const NO_DOMAIN = 'shared';
for (const domain of domains) {
  add({
    key: `domain/${domain.id}`,
    kind: 'domain',
    id: domain.id,
    title: domain.name,
    label: 'Domain',
    summary: domain.description ?? '',
    family: 'architecture',
    parent: 'section/architecture',
    slot: domain.slot,
  });
}
add({
  key: `domain/${NO_DOMAIN}`,
  kind: 'domain',
  id: NO_DOMAIN,
  title: 'Shared and external',
  label: 'Group',
  summary: 'Channels, brokers and outside systems that belong to no domain.',
  family: 'architecture',
  parent: 'section/architecture',
});
for (const component of model.components.values()) {
  const domain = domains.find((item) => item.id === component.domainId);
  add({
    key: `component/${component.id}`,
    kind: 'component',
    id: component.id,
    title: component.name,
    label: kindInfo(component.kind).label,
    summary: component.purpose ?? '',
    family: 'architecture',
    parent: `domain/${domain?.id ?? NO_DOMAIN}`,
    icon: component.kind,
    slot: domain?.slot ?? 0,
  });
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
  add({
    key: `store/${store.id}`,
    kind: 'store',
    id: store.id,
    title: component?.name ?? store.id,
    label: `Data store · ${store.engine}`,
    summary: store.description ?? component?.purpose ?? '',
    family: 'data',
    parent: 'section/data',
    icon: 'data-store',
    slot: slotOfComponent(store.componentId),
  });
  for (const entity of store.entities) {
    add({
      key: `entity/${entity.id}`,
      kind: 'entity',
      id: entity.id,
      title: entity.name,
      label: `${capitalize(entity.kind ?? 'entity')} in ${component?.name ?? store.id}`,
      summary: entity.description ?? '',
      family: 'data',
      parent: `store/${store.id}`,
      icon: 'entity',
      slot: slotOfComponent(store.componentId),
    });
  }
}

for (const document of model.documents.values()) {
  add({
    key: `contract/${document.id}`,
    kind: 'contract',
    id: document.id,
    title: document.name,
    label: `${FORMATS[document.format] ?? document.format}${document.documentVersion ? ` · ${document.documentVersion}` : ''}`,
    summary: offeredBy(document.id).length
      ? `Offered by ${offeredBy(document.id)
          .map((id) => model.components.get(id)?.name ?? id)
          .join(', ')}.`
      : '',
    family: 'contracts',
    parent: 'section/contracts',
    icon: 'contract',
  });
}

const resources = [...model.deploymentResources.values()];
// Parents first, so every resource finds the page of its parent.
const depth = (id: string | undefined): number =>
  id ? 1 + depth(model.deploymentResources.get(id)?.parentId) : 0;
for (const resource of resources.sort((a, b) => depth(a.id) - depth(b.id))) {
  const environment = resource.environmentId
    ? model.environments.get(resource.environmentId)?.name
    : undefined;
  add({
    key: `resource/${resource.id}`,
    kind: 'resource',
    id: resource.id,
    title: resource.name,
    label: `${capitalize(resource.kind.replace(/-/g, ' '))}${environment ? ` · ${environment}` : ''}`,
    summary: resource.description ?? '',
    family: 'deployment',
    parent: resource.parentId ? `resource/${resource.parentId}` : 'section/deployment',
    icon: 'resource',
  });
}
// Keep the dataset order of resources among siblings.
const order = new Map(resources.map((resource, index) => [resource.id, index]));
for (const page of pages.values()) {
  if (page.kind === 'resource' || page.key === 'section/deployment') {
    page.children.sort((a, b) => (order.get(pageOf(a).id) ?? 0) - (order.get(pageOf(b).id) ?? 0));
  }
}

export function page(key: string): Page | undefined {
  return pages.get(key);
}

export function pageOf(key: string): Page {
  return pages.get(key) ?? (pages.get('home') as Page);
}

export const allPages: readonly Page[] = [...pages.values()];

/** The pages from the home page down to this one. */
export function trail(key: string): Page[] {
  const result: Page[] = [];
  let current = pages.get(key);
  while (current) {
    result.unshift(current);
    current = current.parent ? pages.get(current.parent) : undefined;
  }
  return result;
}

/** Every page in tree order, for previous and next links. */
export const readingOrder: readonly string[] = (() => {
  const keys: string[] = [];
  const walk = (key: string) => {
    keys.push(key);
    for (const child of pages.get(key)?.children ?? []) walk(child);
  };
  walk('home');
  return keys;
})();

/** The pages a page leads to, grouped by why: the links every prototype offers. */
export function related(key: string): LinkGroup[] {
  const current = pages.get(key);
  if (!current) return [];
  const groups: LinkGroup[] = [];
  const group = (title: string, links: LinkGroup['links']) => {
    const unique = links.filter(
      (link, index) =>
        link.key !== key &&
        pages.has(link.key) &&
        links.findIndex((other) => other.key === link.key) === index,
    );
    if (unique.length > 0) groups.push({ title, links: unique });
  };
  const components = (ids: Iterable<string>) => [...ids].map((id) => ({ key: `component/${id}` }));

  switch (current.kind) {
    case 'home':
    case 'section':
      group(
        'In this section',
        current.children.map((child) => ({ key: child })),
      );
      break;
    case 'domain': {
      const members = componentsIn(current.id);
      group('Components', components(members));
      group(
        'Flows',
        [...model.flows.values()]
          .filter((flow) => flowComponents(flow.id).some((id) => members.includes(id)))
          .map((flow) => ({ key: `flow/${flow.id}` })),
      );
      group(
        'Data stores',
        [...model.dataStores.values()]
          .filter((store) => members.includes(store.componentId))
          .map((store) => ({ key: `store/${store.id}` })),
      );
      group(
        'Contracts',
        members.flatMap((id) => contractsOffered(id)).map((id) => ({ key: `contract/${id}` })),
      );
      break;
    }
    case 'component': {
      const component = model.components.get(current.id);
      const domainKey = `domain/${component?.domainId ?? NO_DOMAIN}`;
      group('Domain', [{ key: domainKey }]);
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
      const store = [...model.dataStores.values()].find((item) => item.componentId === current.id);
      group('Data', [
        ...(store ? [{ key: `store/${store.id}`, note: 'holds' }] : []),
        ...(model.outgoing.get(current.id) ?? []).flatMap((item) =>
          (item.dataAccess ?? []).map((access) => ({
            key: `entity/${access.entityId}`,
            note: access.mode,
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
        (model.deploymentsByComponent.get(current.id) ?? []).map((deployment) => ({
          key: `resource/${deployment.resourceId}`,
          note: deployment.environmentId
            ? model.environments.get(deployment.environmentId)?.name
            : undefined,
        })),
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
          (item.dataAccess ?? []).map((access) => ({
            key: `entity/${access.entityId}`,
            note: access.mode,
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
          entityAccess(entity.id).map((item) => ({ key: `component/${item.componentId}` })),
        ),
      );
      break;
    }
    case 'entity': {
      const entry = model.dataEntities.get(current.id);
      if (!entry) break;
      group('Stored in', [{ key: `store/${entry.store.id}` }]);
      const access = entityAccess(current.id);
      group(
        'Written by',
        access
          .filter((item) => item.mode !== 'read')
          .map((item) => ({ key: `component/${item.componentId}`, note: item.mode })),
      );
      group(
        'Read by',
        access
          .filter((item) => item.mode === 'read')
          .map((item) => ({ key: `component/${item.componentId}`, note: item.mode })),
      );
      group(
        'Flows',
        [...model.flows.values()]
          .filter((flow) =>
            flowInteractions(flow.id).some((item) =>
              (item.dataAccess ?? []).some((other) => other.entityId === current.id),
            ),
          )
          .map((flow) => ({ key: `flow/${flow.id}` })),
      );
      break;
    }
    case 'contract': {
      group('Offered by', components(offeredBy(current.id)));
      group(
        'Used by',
        components(
          [...model.interactions.values()]
            .filter((item) => documentsOf(item).includes(current.id))
            .map((item) => item.sourceId),
        ),
      );
      group(
        'Flows',
        [...model.flows.values()]
          .filter((flow) =>
            flowInteractions(flow.id).some((item) => documentsOf(item).includes(current.id)),
          )
          .map((flow) => ({ key: `flow/${flow.id}` })),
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
        (model.deploymentsByResource.get(current.id) ?? []).map((deployment) => ({
          key: `component/${deployment.componentId}`,
          note: deployment.environmentId
            ? model.environments.get(deployment.environmentId)?.name
            : undefined,
        })),
      );
      break;
    }
  }
  return groups;
}

/** Every page related to a page, without the grouping. */
export function relatedKeys(key: string): Set<string> {
  return new Set(related(key).flatMap((group) => group.links.map((link) => link.key)));
}

export function componentsIn(domainId: string): string[] {
  return [...model.components.values()]
    .filter((component) =>
      domainId === NO_DOMAIN ? !component.domainId : component.domainId === domainId,
    )
    .map((component) => component.id);
}

/** Components of a flow in order of appearance. */
export function flowComponents(flowId: string): string[] {
  const flow = model.flows.get(flowId);
  if (!flow) return [];
  const ids: string[] = [];
  for (const { step } of flattenSteps(flow.steps)) {
    for (const id of stepComponents(model, step)) if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

function flowInteractions(flowId: string): Interaction[] {
  const flow = model.flows.get(flowId);
  if (!flow) return [];
  return flattenSteps(flow.steps).flatMap(({ step }) => {
    const interaction =
      step.type === 'interaction' ? model.interactions.get(step.interactionId) : undefined;
    return interaction ? [interaction] : [];
  });
}

function documentsOf(interaction: Interaction): string[] {
  return (interaction.targets ?? []).map((target) => target.documentId);
}

function offeredBy(documentId: string): string[] {
  return [
    ...new Set(
      [...model.interactions.values()]
        .filter((item) => documentsOf(item).includes(documentId))
        .map((item) => item.targetId),
    ),
  ];
}

function contractsOffered(componentId: string): string[] {
  return [...new Set((model.incoming.get(componentId) ?? []).flatMap(documentsOf))];
}

export function entityAccess(entityId: string): { componentId: string; mode: string }[] {
  const result: { componentId: string; mode: string }[] = [];
  for (const interaction of model.interactions.values()) {
    for (const access of interaction.dataAccess ?? []) {
      if (access.entityId !== entityId) continue;
      if (
        !result.some(
          (item) => item.componentId === interaction.sourceId && item.mode === access.mode,
        )
      )
        result.push({ componentId: interaction.sourceId, mode: access.mode });
    }
  }
  return result;
}

function slotOfComponent(componentId: string): number {
  const domainId = model.components.get(componentId)?.domainId;
  return domains.find((domain) => domain.id === domainId)?.slot ?? 0;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}
