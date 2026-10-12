#!/usr/bin/env node
// Writes the demo dataset as a LikeC4 model, so LikeC4 draws it with its own views: the
// landscape, one view per domain and per component, and one deployment view per environment.
// Usage: node components/likec4/export.ts <output file>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  buildModel,
  summarizeCounts,
  validateText,
  type Component,
  type Count,
  type DatasetModel,
  type DeploymentResource,
} from '@domain-map/core';
import { scenarios, type WalkEntry } from '../../shared/flowlogic.ts';

const output = process.argv[2];
if (!output) throw new Error('Name the output file, for example dist/likec4-src/wallet.c4.');
const source = readFileSync(
  resolve(import.meta.dirname, '../../../examples/demo/wallet.dataset.yaml'),
  'utf8',
);
const result = validateText(source);
if (!result.dataset) throw new Error('The demo dataset does not validate.');
const model = buildModel(result.dataset);
/** Where the DomainMap viewer runs; elements link to it when it is known. */
const viewerUrl = process.env['DOMAINMAP_VIEWER_URL'];

function toLikeC4(model: DatasetModel): string {
  const lines: string[] = [];
  const write = (depth: number, text: string) => lines.push(`${'  '.repeat(depth)}${text}`);
  const domains = [...model.domains.values()];
  const components = [...model.components.values()];
  const path = (component: Component) =>
    component.domainId ? `${name(component.domainId)}.${name(component.id)}` : name(component.id);

  write(0, '// Generated from the DomainMap demo dataset; edit the dataset, not this file.');
  write(0, 'specification {');
  for (const [kind, spec] of Object.entries(KINDS)) {
    write(1, `element ${kind} {`);
    write(2, `notation ${text(spec.notation)}`);
    if (spec.style.length > 0) {
      write(2, 'style {');
      for (const rule of spec.style) write(3, rule);
      write(2, '}');
    }
    write(1, '}');
  }
  write(1, 'relationship message {');
  write(2, 'line dashed');
  write(1, '}');
  write(1, 'relationship data {');
  write(2, 'line dotted');
  write(1, '}');
  domains.forEach((domain, index) => {
    write(1, `color ${colorName(domain.id)} ${DOMAIN_COLORS[index % DOMAIN_COLORS.length]}`);
  });
  for (const kind of new Set(Object.values(NODE_KINDS))) write(1, `deploymentNode ${kind}`);
  write(1, 'deploymentNode environment');
  write(0, '}');
  write(0, '');

  write(0, 'model {');
  const element = (depth: number, component: Component) => {
    const technology = model.components.get(component.id)?.technology ?? {};
    const tech = [technology.language, technology.framework, technology.product]
      .filter(Boolean)
      .join(', ');
    write(depth, `${name(component.id)} = ${kindOf(component.kind)} ${text(component.name)} {`);
    if (tech) write(depth + 1, `technology ${text(tech)}`);
    if (component.purpose) write(depth + 1, `description ${text(component.purpose)}`);
    const icon = iconFor(component);
    if (icon) write(depth + 1, `icon ${icon}`);
    if (viewerUrl) write(depth + 1, `link ${viewerUrl}#${component.id} 'Open in DomainMap'`);
    write(depth, '}');
  };
  for (const domain of domains) {
    write(1, `${name(domain.id)} = domain ${text(domain.name)} {`);
    if (domain.description) write(2, `description ${text(domain.description)}`);
    write(2, 'style {');
    write(3, `color ${colorName(domain.id)}`);
    write(2, '}');
    for (const component of components.filter((item) => item.domainId === domain.id)) {
      element(2, component);
    }
    write(1, '}');
  }
  for (const component of components.filter((item) => !item.domainId)) element(1, component);
  write(0, '');

  // One relationship per pair and way of talking, named after what happens.
  const pairs = new Map<
    string,
    {
      from: Component;
      to: Component;
      kind: string;
      names: string[];
      protocols: Map<string, number>;
    }
  >();
  for (const interaction of model.interactions.values()) {
    const from = model.components.get(interaction.sourceId);
    const to = model.components.get(interaction.targetId);
    if (!from || !to || from === to) continue;
    const kind = relationshipKind(interaction.protocol);
    const key = `${from.id}->${to.id}:${kind}`;
    const pair = pairs.get(key) ?? {
      from,
      to,
      kind,
      names: [] as string[],
      protocols: new Map<string, number>(),
    };
    pairs.set(key, pair);
    pair.names.push(interaction.name ?? interaction.id);
    pair.protocols.set(interaction.protocol, (pair.protocols.get(interaction.protocol) ?? 0) + 1);
  }
  for (const pair of pairs.values()) {
    const shown = pair.names.slice(0, 2).join(', ');
    const more = pair.names.length > 2 ? `, +${pair.names.length - 2} more` : '';
    const arrow = pair.kind === 'call' ? '->' : `-[${pair.kind}]->`;
    const counts: Count[] = [...pair.protocols].map(([value, count]) => ({ value, count }));
    write(1, `${path(pair.from)} ${arrow} ${path(pair.to)} ${text(shown + more)} {`);
    write(2, `technology ${text(summarizeCounts(counts))}`);
    write(2, `description ${text(pair.names.join('; '))}`);
    write(1, '}');
  }
  write(0, '}');
  write(0, '');

  // Each environment gets the part of the resource tree that runs something in it.
  write(0, 'deployment {');
  const resources = [...model.deploymentResources.values()];
  for (const environment of model.environments.values()) {
    const deployments = [...model.deploymentsByComponent.values()]
      .flat()
      .filter((deployment) => deployment.environmentId === environment.id);
    const used = new Set<string>();
    for (const deployment of deployments) {
      let id: string | undefined = deployment.resourceId;
      while (id !== undefined && !used.has(id)) {
        used.add(id);
        id = model.deploymentResources.get(id)?.parentId;
      }
    }
    const node = (depth: number, resource: DeploymentResource) => {
      write(
        depth,
        `${name(resource.id)} = ${NODE_KINDS[resource.kind] ?? 'host'} ${text(resource.name)} {`,
      );
      if (resource.description) write(depth + 1, `description ${text(resource.description)}`);
      const icon = NODE_ICONS[`${resource.provider ?? ''}:${resource.kind}`];
      if (icon) write(depth + 1, `icon ${icon}`);
      for (const child of resources.filter(
        (item) => item.parentId === resource.id && used.has(item.id),
      )) {
        node(depth + 1, child);
      }
      for (const deployment of deployments.filter((item) => item.resourceId === resource.id)) {
        const component = model.components.get(deployment.componentId);
        if (component) write(depth + 1, `${name(component.id)} = instanceOf ${path(component)}`);
      }
      write(depth, '}');
    };
    write(1, `${name(environment.id)} = environment ${text(environment.name)} {`);
    for (const resource of resources.filter((item) => !item.parentId && used.has(item.id))) {
      node(2, resource);
    }
    write(1, '}');
  }
  write(0, '}');
  write(0, '');

  write(0, 'views {');
  write(1, 'view index {');
  write(2, `title ${text('Landscape')}`);
  if (model.dataset.dataset.description)
    write(2, `description ${text(model.dataset.dataset.description)}`);
  write(2, 'include *');
  write(2, 'autoLayout TopBottom');
  write(1, '}');
  write(1, 'view all_components {');
  write(2, `title ${text('All components')}`);
  write(2, `description ${text('Every component, inside its domain.')}`);
  write(2, `include *, ${domains.map((domain) => `${name(domain.id)}.*`).join(', ')}`);
  write(2, 'autoLayout TopBottom');
  write(1, '}');
  for (const domain of domains) {
    write(1, `view domain_${name(domain.id)} of ${name(domain.id)} {`);
    write(2, `title ${text(domain.name)}`);
    if (domain.description) write(2, `description ${text(domain.description)}`);
    write(2, 'include *');
    write(2, 'autoLayout TopBottom');
    write(1, '}');
  }
  for (const component of components) {
    write(1, `view component_${name(component.id)} of ${path(component)} {`);
    write(2, `title ${text(component.name)}`);
    if (component.purpose) write(2, `description ${text(component.purpose)}`);
    write(2, 'include *');
    write(2, 'autoLayout TopBottom');
    write(1, '}');
  }
  for (const environment of model.environments.values()) {
    write(1, `deployment view deployment_${name(environment.id)} {`);
    write(2, `title ${text(`${environment.name} deployment`)}`);
    write(
      2,
      `description ${text(`Where each component runs in ${environment.name.toLowerCase()}.`)}`,
    );
    write(2, `include ${name(environment.id)}.**`);
    write(2, 'autoLayout TopBottom');
    write(1, '}');
  }
  // Flows: one dynamic view for every way through each flow, the usual way first.
  for (const flow of model.flows.values()) {
    scenarios(model, flow).forEach((scenario, index) => {
      const id = index === 0 ? flowView(flow.id) : `${flowView(flow.id)}_${index + 1}`;
      const ending = scenario.walk.entries.at(-1)?.facts.outcome;
      write(1, `dynamic view ${id} {`);
      write(2, `title ${text(index === 0 ? flow.name : `${flow.name}: ${scenario.name}`)}`);
      write(
        2,
        `description ${text(
          [
            flow.trigger ? `Starts when ${lowerFirst(flow.trigger)}` : '',
            index === 0 ? '' : `This way: ${scenario.name}.`,
            ending === 'success' ? 'Ends successfully.' : ending ? 'Ends in failure.' : '',
          ]
            .filter(Boolean)
            .join(' '),
        )}`,
      );
      writeSteps(scenario.walk.entries);
      write(1, '}');
    });
  }
  write(0, '}');
  return `${lines.join('\n')}\n`;

  function writeSteps(entries: WalkEntry[]) {
    let inParallel = false;
    let pending: string[] = [];
    let subflow: string | undefined;
    for (const entry of entries) {
      const { facts } = entry;
      if (entry.parallel && !inParallel) {
        write(2, 'parallel {');
        inParallel = true;
      } else if (!entry.parallel && inParallel) {
        write(2, '}');
        inParallel = false;
      }
      const depth = inParallel ? 3 : 2;
      if (facts.type === 'choice') {
        const chosen = entries[entries.indexOf(entry) + 1]?.path.at(-1);
        if (chosen) pending.push(`Way taken: ${chosen}.`);
        continue;
      }
      if (facts.type === 'parallel' || facts.type === 'end' || facts.type === 'subflow') continue;
      const component = (id: string | undefined) => {
        const found = id ? model.components.get(id) : undefined;
        return found ? path(found) : undefined;
      };
      const from = component(facts.from ?? facts.actor);
      const to = component(facts.to ?? facts.actor);
      if (!from || !to) continue;
      const notes = [
        ...pending,
        facts.description ?? '',
        facts.operations.length > 0 ? `Operation: ${facts.operations.join(', ')}.` : '',
        facts.retry ? `Retried: ${facts.retry}.` : '',
        facts.timeout ? `Gives up after ${facts.timeout}.` : '',
        facts.async ? 'The rest continues in the background.' : '',
      ].filter(Boolean);
      pending = [];
      const title = facts.title;
      const step = facts.response ? `${to} <- ${from}` : `${from} -> ${to}`;
      write(depth, `${step} ${text(title)} {`);
      if (facts.protocol) write(depth + 1, `technology ${text(facts.protocol)}`);
      if (notes.length > 0) write(depth + 1, `notes ${text(notes.join(' '))}`);
      // The first step of a flow run inside this one links to that flow's own view.
      const inner = entry.within.at(-1);
      if (inner && inner !== subflow) {
        const target = [...model.flows.values()].find((item) => item.name === inner);
        if (target) write(depth + 1, `navigateTo ${flowView(target.id)}`);
      }
      subflow = inner;
      write(depth, '}');
    }
    if (inParallel) write(2, '}');
  }
}

const KINDS: Record<string, { notation: string; style: string[] }> = {
  domain: { notation: 'Domain', style: ['opacity 12%', 'border dashed'] },
  webapp: { notation: 'Web client', style: ['shape browser'] },
  gateway: { notation: 'Gateway', style: [] },
  service: { notation: 'Service', style: [] },
  function: { notation: 'Function', style: [] },
  job: { notation: 'Scheduled job', style: [] },
  datastore: { notation: 'Data store', style: ['shape storage'] },
  channel: { notation: 'Channel', style: ['shape queue'] },
  broker: { notation: 'Message broker', style: ['shape queue'] },
  external: { notation: 'External system', style: ['color muted'] },
  unknown: { notation: 'Not identified', style: ['color muted', 'border dashed'] },
};

function kindOf(kind: string): string {
  const map: Record<string, string> = {
    'web-client': 'webapp',
    gateway: 'gateway',
    service: 'service',
    function: 'function',
    job: 'job',
    'data-store': 'datastore',
    channel: 'channel',
    broker: 'broker',
    'external-system': 'external',
  };
  return map[kind] ?? 'unknown';
}

const DOMAIN_COLORS = ['#0f7476', '#4450c2', '#946013', '#a63659'];

function colorName(domainId: string): string {
  return `domain_${name(domainId)}`;
}

const MESSAGE_PROTOCOLS = new Set(['kafka', 'sns', 'sqs', 'amqp', 'mqtt', 'eventbridge']);
const DATA_PROTOCOLS = new Set(['sql', 's3', 'sftp', 'nfs', 'redis', 'file']);

function relationshipKind(protocol: string): string {
  if (MESSAGE_PROTOCOLS.has(protocol)) return 'message';
  if (DATA_PROTOCOLS.has(protocol)) return 'data';
  return 'call';
}

/** Built-in LikeC4 icons by product, framework or language, the most specific first. */
const TECH_ICONS: Record<string, string> = {
  'AWS Lambda': 'aws:lambda',
  'Amazon SNS topic': 'aws:simple-notification-service',
  'Managed API gateway': 'aws:api-gateway',
  'Apache Kafka': 'tech:kafka',
  PostgreSQL: 'tech:postgresql',
  React: 'tech:react',
  FastAPI: 'tech:fastapi-icon',
  'Spring Boot': 'tech:spring',
  Go: 'tech:go',
  Kotlin: 'tech:kotlin',
  Java: 'tech:java',
  Python: 'tech:python',
  TypeScript: 'tech:typescript',
};

function iconFor(component: Component): string | undefined {
  const technology = component.technology ?? {};
  for (const value of [technology.product, technology.framework, technology.language]) {
    const icon = value ? TECH_ICONS[value] : undefined;
    if (icon) return icon;
  }
  return undefined;
}

const NODE_KINDS: Record<string, string> = {
  'cloud-account': 'account',
  region: 'region',
  network: 'network',
  cluster: 'cluster',
  namespace: 'namespace',
  bucket: 'managed',
  'managed-gateway': 'managed',
  function: 'managed',
  'managed-database': 'managed',
  'managed-queue': 'managed',
  datacenter: 'datacenter',
  vm: 'host',
  host: 'host',
};

const NODE_ICONS: Record<string, string> = {
  'aws:network': 'aws:virtual-private-cloud',
  'aws:cluster': 'aws:elastic-kubernetes-service',
  'aws:bucket': 'aws:simple-storage-service',
  'aws:managed-gateway': 'aws:api-gateway',
  'aws:function': 'aws:lambda',
  'aws:managed-database': 'aws:rds',
  'aws:managed-queue': 'aws:simple-notification-service',
  'on-premise:cluster': 'tech:kubernetes',
  'on-premise:vm': 'tech:linux',
  'on-premise:host': 'tech:linux',
};

function flowView(flowId: string): string {
  return `flow_${name(flowId)}`;
}

function lowerFirst(value: string): string {
  return value.charAt(0).toLowerCase() + value.slice(1);
}

/** A LikeC4 name: letters, digits and underscores, not starting with a digit. */
function name(id: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return /^[0-9]/.test(cleaned) ? `n_${cleaned}` : cleaned;
}

function text(value: string): string {
  return `'${value.replace(/\s+/g, ' ').replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

// Runs last, once the tables above are set.
mkdirSync(dirname(resolve(output)), { recursive: true });
writeFileSync(output, toLikeC4(model));
console.log(`Wrote ${output}`);
