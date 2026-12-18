import type {
  Oecm,
  Component,
  DataStore,
  Dataset,
  Deployment,
  DeploymentResource,
  Document,
  Flow,
  Interaction,
  Source,
  Step,
} from '@domain-map/core';
import { toOecm } from './oecm.ts';

export interface GeneratorOptions {
  components: number;
  interactions: number;
  seed: number;
  /** How many domains the components are spread over; one per 50 components by default. */
  domains?: number;
}

type Kind =
  | 'service'
  | 'web-client'
  | 'gateway'
  | 'function'
  | 'job'
  | 'data-store'
  | 'channel'
  | 'broker'
  | 'external-system';

/** Share of each component kind; unresolved components are added on top. */
const KIND_WEIGHTS: [Kind, number][] = [
  ['service', 55],
  ['data-store', 10],
  ['channel', 9],
  ['function', 8],
  ['job', 5],
  ['web-client', 4],
  ['external-system', 5],
  ['gateway', 2],
  ['broker', 2],
];

const CALLER_KINDS: readonly Kind[] = ['service', 'web-client', 'gateway', 'function', 'job'];
const BASE_DATE = Date.parse('2026-10-01T00:00:00Z');

/**
 * Builds a valid, deterministic dataset of roughly the requested size. Names are obviously
 * synthetic. The same options always produce the same dataset.
 */
/** A synthetic OECM model of the given size; the same for the same options. */
export function generateModel(options: GeneratorOptions): Oecm.OecmModel {
  return toOecm(generateDataset(options));
}

/** A synthetic model in the shape of DomainMap's view model, as the scale tests read it. */
export function generateDataset(options: GeneratorOptions): Dataset {
  const random = mulberry32(options.seed);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)] as T;
  const chance = (probability: number) => random() < probability;
  const pad = (value: number, width = 4) => String(value).padStart(width, '0');

  const domainCount = options.domains ?? Math.max(3, Math.round(options.components / 50));
  const domains = Array.from({ length: domainCount }, (_, index) => ({
    id: `domain-${pad(index + 1, 3)}`,
    name: `Domain ${pad(index + 1, 3)}`,
    description: 'A synthetic business domain.',
  }));
  const repositories = Array.from(
    { length: Math.max(1, Math.round(options.components / 8)) },
    (_, index) => ({
      id: `repo-${pad(index + 1)}`,
      name: `synthetic-repo-${pad(index + 1)}`,
      url: `https://git.example.com/synthetic/repo-${pad(index + 1)}`,
    }),
  );

  const resources: DeploymentResource[] = [
    {
      id: 'cloud-account',
      name: 'Synthetic cloud account',
      kind: 'cloud-account',
      provider: 'aws',
    },
    {
      id: 'cloud-region',
      name: 'Synthetic region',
      kind: 'region',
      provider: 'aws',
      parentId: 'cloud-account',
    },
    {
      id: 'cloud-cluster',
      name: 'Cloud cluster',
      kind: 'cluster',
      provider: 'aws',
      parentId: 'cloud-region',
      environmentId: 'production',
    },
    {
      id: 'staging-cluster',
      name: 'Staging cluster',
      kind: 'cluster',
      provider: 'aws',
      parentId: 'cloud-region',
      environmentId: 'staging',
    },
    { id: 'datacenter', name: 'Synthetic data center', kind: 'datacenter', provider: 'on-premise' },
    {
      id: 'core-cluster',
      name: 'Core cluster',
      kind: 'cluster',
      provider: 'on-premise',
      parentId: 'datacenter',
      environmentId: 'production',
    },
  ];
  const homeNamespace = new Map<string, string>();
  domains.forEach((domain, index) => {
    const onPremise = index % 3 === 2;
    const id = `${domain.id}-namespace`;
    resources.push({
      id,
      name: `${domain.id} namespace`,
      kind: 'namespace',
      provider: onPremise ? 'on-premise' : 'aws',
      parentId: onPremise ? 'core-cluster' : 'cloud-cluster',
    });
    homeNamespace.set(domain.id, id);
  });
  resources.push({
    id: 'staging-namespace',
    name: 'staging',
    kind: 'namespace',
    provider: 'aws',
    parentId: 'staging-cluster',
  });

  const components: Component[] = [];
  const byKind = new Map<Kind, Component[]>();
  const totalWeight = KIND_WEIGHTS.reduce((sum, [, weight]) => sum + weight, 0);
  for (let index = 1; index <= options.components; index++) {
    let roll = random() * totalWeight;
    const kind =
      (KIND_WEIGHTS.find(([, weight]) => (roll -= weight) < 0) ?? KIND_WEIGHTS[0])?.[0] ??
      'service';
    const domain = pick(domains);
    const component: Component = {
      id: `${shortKind(kind)}-${pad(index)}`,
      name: `${titleKind(kind)} ${pad(index)}`,
      kind,
      purpose: `Synthetic ${kind} number ${index}.`,
      domainId: domain.id,
    };
    const technology = technologyFor(kind, pick);
    if (technology) component.technology = technology;
    if (CALLER_KINDS.includes(kind)) {
      const repository = pick(repositories);
      component.repositoryIds = [repository.id];
      // Code that was read covers the component; the rest is known from those who use it.
      component.coverage = 'covered';
      component.sourceIds = [`${repository.id}-source`];
    } else component.coverage = 'partial';
    components.push(component);
    byKind.set(kind, [...(byKind.get(kind) ?? []), component]);
  }
  const brokers = byKind.get('broker') ?? [];
  for (const channel of byKind.get('channel') ?? []) {
    if (brokers.length > 0 && chance(0.7)) channel.parentId = pick(brokers).id;
  }
  const unresolvedCount = Math.max(1, Math.round(options.components / 200));
  for (let index = 1; index <= unresolvedCount; index++) {
    components.push({
      id: `unresolved-${pad(index)}`,
      name: `Unidentified dependency ${pad(index)}`,
      kind: 'unknown',
      coverage: 'uncovered',
      coverageNote: `Called as host-${pad(index)}.example.invalid; nobody has identified it yet.`,
    });
  }

  const deployments: Deployment[] = [];
  for (const component of components) {
    if (component.kind === 'external-system' || component.kind === 'unknown') continue;
    const namespace = homeNamespace.get(component.domainId ?? '') ?? 'staging-namespace';
    deployments.push({
      id: `${component.id}-production`,
      componentId: component.id,
      resourceId: namespace,
      environmentId: 'production',
    });
    if (chance(0.3)) {
      deployments.push({
        id: `${component.id}-staging`,
        componentId: component.id,
        resourceId: 'staging-namespace',
        environmentId: 'staging',
      });
    }
  }

  const dataStores: DataStore[] = (byKind.get('data-store') ?? []).map((store) => ({
    id: `${store.id}-metadata`,
    componentId: store.id,
    engine: pick(['postgresql', 'mysql', 'mongodb', 'dynamodb']),
    entities: Array.from({ length: 2 + Math.floor(random() * 4) }, (_, index) => ({
      id: `${store.id}-entity-${index + 1}`,
      name: `entity_${index + 1}`,
      kind: 'table',
      description: 'Synthetic table.',
    })),
  }));
  const entitiesByStore = new Map(dataStores.map((store) => [store.componentId, store.entities]));

  const callers = components.filter((component) => CALLER_KINDS.includes(component.kind as Kind));
  const services = byKind.get('service') ?? callers;
  const interactions: Interaction[] = [];
  const unresolved = components.filter((component) => component.coverage === 'uncovered');
  for (let index = 1; index <= options.interactions; index++) {
    const id = `interaction-${pad(index, 6)}`;
    const roll = random();
    let interaction: Interaction;
    if (roll < 0.15 && byKind.get('data-store')?.length) {
      const target = pick(byKind.get('data-store') ?? []);
      const entity = pick(entitiesByStore.get(target.id) ?? []);
      interaction = base(id, pick(callers).id, target.id, 'sql', 'request-response');
      if (entity)
        interaction.dataAccess = [
          { entityId: entity.id, mode: pick(['read', 'write', 'read-write']) },
        ];
    } else if (roll < 0.25 && byKind.get('channel')?.length) {
      interaction = base(
        id,
        pick(callers).id,
        pick(byKind.get('channel') ?? []).id,
        pick(['kafka', 'amqp', 'sns']),
        'publish-subscribe',
      );
    } else if (roll < 0.35 && byKind.get('channel')?.length) {
      interaction = base(
        id,
        pick(byKind.get('channel') ?? []).id,
        pick(callers).id,
        pick(['kafka', 'amqp', 'sns']),
        'publish-subscribe',
      );
    } else if (roll < 0.4 && byKind.get('external-system')?.length) {
      interaction = base(
        id,
        pick(callers).id,
        pick(byKind.get('external-system') ?? []).id,
        'http',
        'request-response',
      );
    } else if (roll < 0.401 && unresolved.length > 0) {
      interaction = base(id, pick(callers).id, pick(unresolved).id, 'http', 'request-response');
    } else {
      const source = pick(callers);
      let target = pick(services);
      if (target.id === source.id) target = pick(services);
      if (target.id === source.id) continue;
      interaction = base(
        id,
        source.id,
        target.id,
        pick(['http', 'http', 'grpc']),
        'request-response',
      );
    }
    if (chance(0.05)) interaction.environmentIds = ['production'];
    else if (chance(0.03)) interaction.environmentIds = ['staging'];
    interactions.push(interaction);
  }

  // One source per repository, read at a commit on one day.
  const sources: Source[] = repositories.map((repository, index) => ({
    id: `${repository.id}-source`,
    kind: 'repository',
    repositoryId: repository.id,
    commit: (0x1000000 + index * 7919).toString(16).slice(-7),
    capturedAt: new Date(BASE_DATE).toISOString().slice(0, 10),
  }));

  const flows: Flow[] = Array.from(
    { length: Math.max(1, Math.round(options.components / 100)) },
    (_, index) => {
      const steps: Step[] = Array.from({ length: 5 + Math.floor(random() * 10) }, (_, stepIndex) =>
        chance(0.8) && interactions.length > 0
          ? {
              type: 'interaction',
              id: `step-${stepIndex + 1}`,
              interactionId: pick(interactions).id,
            }
          : {
              type: 'action',
              id: `step-${stepIndex + 1}`,
              componentId: pick(callers).id,
              description: 'Synthetic action.',
            },
      );
      return {
        id: `flow-${pad(index + 1, 3)}`,
        name: `Synthetic flow ${pad(index + 1, 3)}`,
        steps: withEnd(steps),
      };
    },
  );

  return {
    dataset: {
      id: `synthetic-${options.components}-${options.interactions}-${options.seed}`,
      name: `Synthetic dataset (${options.components} components, ${options.interactions} interactions)`,
      description: 'Generated for scale tests. Every name and value is synthetic.',
      generator: { name: 'domain-map synthetic generator' },
    },
    glossary: Array.from({ length: 20 }, (_, index) => ({
      id: `term-${pad(index + 1, 2)}`,
      term: `Term ${pad(index + 1, 2)}`,
      definition: 'A synthetic glossary term.',
      relatedIds: [pick(components).id],
    })),
    domains,
    environments: [
      { id: 'production', name: 'Production', kind: 'production' },
      { id: 'staging', name: 'Staging', kind: 'staging' },
    ],
    repositories,
    components,
    deploymentResources: resources,
    deployments,
    interactions,
    flows,
    dataStores,
    documents: documentServices(services, interactions),
    sources,
  };
}

/**
 * An OpenAPI document for four in five services, with the HTTP calls they receive as its
 * operations; each operation serves up to three calls. The other services and every gRPC call
 * stay without a contract. No random numbers are drawn, so the rest of the dataset is the same
 * as without documents.
 */
function documentServices(services: readonly Component[], interactions: Interaction[]): Document[] {
  const incoming = new Map<string, Interaction[]>();
  for (const interaction of interactions) {
    if (interaction.protocol !== 'http') continue;
    incoming.set(interaction.targetId, [
      ...(incoming.get(interaction.targetId) ?? []),
      interaction,
    ]);
  }
  return services.flatMap((service, index): Document[] => {
    const calls = incoming.get(service.id) ?? [];
    if (index % 5 === 4 || calls.length === 0) return [];
    const documentId = `${service.id}-api`;
    const count = Math.min(20, Math.ceil(calls.length / 3));
    const paths: Record<string, Record<string, unknown>> = {};
    const schemas: Record<string, unknown> = {
      Item: {
        type: 'object',
        required: ['sku', 'quantity'],
        properties: { sku: { type: 'string' }, quantity: { type: 'integer', minimum: 1 } },
      },
      Problem: {
        type: 'object',
        required: ['title'],
        properties: { title: { type: 'string' }, detail: { type: 'string' } },
      },
    };
    for (let operation = 1; operation <= count; operation++) {
      const method = (['get', 'post', 'put', 'delete'] as const)[operation % 4] ?? 'get';
      const resource = `Resource${operation}`;
      schemas[resource] = {
        type: 'object',
        required: ['id', 'status'],
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          amount: { type: 'number' },
          status: { type: 'string', enum: ['active', 'closed'] },
          createdAt: { type: 'string', format: 'date-time' },
          items: { type: 'array', items: { $ref: '#/components/schemas/Item' } },
        },
      };
      const reference = { $ref: `#/components/schemas/${resource}` };
      paths[`/resources-${operation}/{id}`] = {
        [method]: {
          operationId: `operation${operation}`,
          summary: `Operation ${operation} of ${service.name}`,
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          ...(method === 'post' || method === 'put'
            ? { requestBody: { content: { 'application/json': { schema: reference } } } }
            : {}),
          responses: {
            '200': { description: 'Done.', content: { 'application/json': { schema: reference } } },
            '404': {
              description: 'Not found.',
              content: {
                'application/problem+json': { schema: { $ref: '#/components/schemas/Problem' } },
              },
            },
          },
        },
      };
    }
    calls.forEach((call, position) => {
      call.targets = [{ documentId, operationId: `operation${(position % count) + 1}` }];
    });
    return [
      {
        id: documentId,
        name: `${service.name} API`,
        format: 'openapi',
        formatVersion: '3.1.0',
        documentVersion: '1.0.0',
        mediaType: 'application/json',
        content: JSON.stringify({
          openapi: '3.1.0',
          info: { title: `${service.name} API`, version: '1.0.0' },
          paths,
          components: { schemas },
        }),
      },
    ];
  });
}

function base(
  id: string,
  sourceId: string,
  targetId: string,
  protocol: string,
  pattern: Interaction['pattern'],
): Interaction {
  return { id, sourceId, targetId, name: `Operation ${id.slice(-6)}`, protocol, pattern };
}

/** Appends the end step; the result is never empty, as the schema requires. */
function withEnd(steps: Step[]): [Step, ...Step[]] {
  const all: Step[] = [...steps, { type: 'end', id: 'done', outcome: 'success' }];
  return all as [Step, ...Step[]];
}

function technologyFor(
  kind: Kind,
  pick: <T>(items: readonly T[]) => T,
): Component['technology'] | undefined {
  switch (kind) {
    case 'service':
    case 'job':
      return { language: pick(['Java', 'Kotlin', 'Go', 'Python', 'TypeScript', 'C#']) };
    case 'function':
      return { language: pick(['Python', 'TypeScript', 'Java']), product: 'AWS Lambda' };
    case 'web-client':
      return { language: 'TypeScript', framework: pick(['React', 'Angular', 'Vue']) };
    case 'data-store':
      return { product: pick(['PostgreSQL', 'MySQL', 'MongoDB', 'DynamoDB']) };
    case 'broker':
      return { product: pick(['Apache Kafka', 'RabbitMQ']) };
    default:
      return undefined;
  }
}

function shortKind(kind: Kind): string {
  return {
    service: 'svc',
    'web-client': 'web',
    gateway: 'gw',
    function: 'fn',
    job: 'job',
    'data-store': 'db',
    channel: 'ch',
    broker: 'broker',
    'external-system': 'ext',
  }[kind];
}

function titleKind(kind: Kind): string {
  return {
    service: 'Service',
    'web-client': 'Web client',
    gateway: 'Gateway',
    function: 'Function',
    job: 'Job',
    'data-store': 'Data store',
    channel: 'Channel',
    broker: 'Broker',
    'external-system': 'External system',
  }[kind];
}

/** Small, fast, seedable pseudo-random generator. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
