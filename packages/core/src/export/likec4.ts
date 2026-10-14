import type { Component, DeploymentResource, Domain, Interaction } from '@domain-map/schema';
import { interactionStyle, summarizeCounts, type Count } from '../model/aggregate.ts';
import type { DatasetModel } from '../model/model.ts';

/**
 * Writes a dataset in the LikeC4 modeling language, so that LikeC4 can draw it with its own
 * views, and an index of those views that the viewer uses to link to them (ADR 0005). Dataset
 * text is untrusted: it is written only as plain, single-line, escaped strings, and links are
 * built only from a checked viewer address and kebab-case IDs.
 */

export const LIKEC4_MANIFEST_VERSION = 1;

export interface LikeC4ExportOptions {
  /**
   * Where the DomainMap viewer runs, as an http(s) URL or a relative path such as "../". Query
   * parameters after "#/?" are kept in every link ("../#/?dataset=demo"). Without it, the model
   * has no links.
   */
  viewerUrl?: string;
}

/** The LikeC4 views that were written, by what they show. */
export interface LikeC4Views {
  landscape: string;
  all: string;
  /** Domain ID to view name. */
  domains: Record<string, string>;
  /** Component ID to view name. */
  components: Record<string, string>;
  /** Environment ID to view name. */
  environments: Record<string, string>;
}

export interface LikeC4Manifest {
  manifestVersion: typeof LIKEC4_MANIFEST_VERSION;
  /** The dataset the views were made from; the viewer links only to views of its dataset. */
  datasetId: string;
  revision?: string;
  views: LikeC4Views;
}

export interface LikeC4Export {
  source: string;
  manifest: LikeC4Manifest;
  /** What the export left out, in plain words. */
  notes: string[];
}

/** A viewer address that the export refuses, such as a javascript: URL. */
export class ViewerUrlError extends Error {}

/** Element kinds of the specification, by the component kinds they draw. */
const KINDS: Record<string, { kind: string; notation: string; style: string[] }> = {
  'web-client': { kind: 'webapp', notation: 'Web client', style: ['shape browser'] },
  'mobile-client': { kind: 'mobileapp', notation: 'Mobile client', style: ['shape mobile'] },
  gateway: { kind: 'gateway', notation: 'Gateway', style: [] },
  service: { kind: 'service', notation: 'Service', style: [] },
  function: { kind: 'function', notation: 'Function', style: [] },
  job: { kind: 'job', notation: 'Scheduled job', style: [] },
  library: { kind: 'library', notation: 'Library', style: [] },
  'data-store': { kind: 'datastore', notation: 'Data store', style: ['shape storage'] },
  cache: { kind: 'cache', notation: 'Cache', style: ['shape storage'] },
  broker: { kind: 'broker', notation: 'Message broker', style: ['shape queue'] },
  channel: { kind: 'channel', notation: 'Channel', style: ['shape queue'] },
  'external-system': { kind: 'external', notation: 'External system', style: ['color muted'] },
  unknown: {
    kind: 'unknown',
    notation: 'Not identified',
    style: ['color muted', 'border dashed'],
  },
};

const DOMAIN_COLORS = ['#0f7476', '#4450c2', '#946013', '#a63659'];

const NODE_KINDS: Record<string, string> = {
  'cloud-account': 'account',
  region: 'region',
  network: 'network',
  datacenter: 'datacenter',
  cluster: 'cluster',
  namespace: 'namespace',
  workload: 'workload',
  function: 'managed',
  'managed-gateway': 'managed',
  'managed-database': 'managed',
  'managed-queue': 'managed',
  bucket: 'managed',
  vm: 'host',
  host: 'host',
};

/**
 * Words of the LikeC4 language that an element or view name must not be: every keyword of its
 * grammar, lowercased. tools/likec4/check.ts compares them with the installed LikeC4.
 */
const KEYWORDS = new Set([
  'alt',
  'amber',
  'and',
  'autolayout',
  'blue',
  'border',
  'bottom',
  'bottomtop',
  'break',
  'browser',
  'bucket',
  'catch',
  'color',
  'component',
  'crow',
  'cylinder',
  'dashed',
  'deployment',
  'deploymentnode',
  'description',
  'diagram',
  'diamond',
  'document',
  'dot',
  'dotted',
  'dynamic',
  'dynamicpredicategroup',
  'element',
  'else',
  'exclude',
  'extend',
  'extends',
  'false',
  'finally',
  'from',
  'global',
  'gray',
  'green',
  'group',
  'head',
  'icon',
  'iconcolor',
  'iconposition',
  'icons',
  'iconsize',
  'if',
  'import',
  'include',
  'includeancestors',
  'indigo',
  'instance',
  'instanceof',
  'is',
  'it',
  'kind',
  'large',
  'left',
  'leftright',
  'lg',
  'likec4lib',
  'line',
  'link',
  'loop',
  'max',
  'md',
  'medium',
  'metadata',
  'min',
  'mobile',
  'model',
  'multiple',
  'muted',
  'navigateto',
  'node',
  'none',
  'normal',
  'not',
  'notation',
  'notes',
  'odiamond',
  'odot',
  'of',
  'onormal',
  'opacity',
  'open',
  'opt',
  'or',
  'order',
  'padding',
  'par',
  'parallel',
  'person',
  'predicate',
  'predicategroup',
  'primary',
  'queue',
  'rank',
  'rectangle',
  'red',
  'relationship',
  'rgb',
  'rgba',
  'right',
  'rightleft',
  'same',
  'secondary',
  'sequence',
  'shape',
  'sink',
  'size',
  'sky',
  'slate',
  'sm',
  'small',
  'solid',
  'source',
  'specification',
  'storage',
  'style',
  'stylegroup',
  'summary',
  'tag',
  'tail',
  'target',
  'technology',
  'textsize',
  'this',
  'title',
  'top',
  'topbottom',
  'true',
  'try',
  'variant',
  'vee',
  'view',
  'views',
  'when',
  'where',
  'with',
  'xl',
  'xlarge',
  'xs',
  'xsmall',
]);

/**
 * A LikeC4 name for a kebab-case ID: hyphens become underscores. A name that starts with a digit
 * gets "n__" in front and a keyword gets "_" behind; plain IDs never produce either, so two IDs
 * never share a name.
 */
export function likec4Name(id: string): string {
  const name = id.replace(/-/g, '_');
  if (/^[0-9]/.test(name)) return `n__${name}`;
  return KEYWORDS.has(name.toLowerCase()) ? `${name}_` : name;
}

/** The address of a view in a LikeC4 page built with hash history. */
export function likec4ViewHref(view: string): string {
  return `#/view/${view}/`;
}

export function exportLikeC4(model: DatasetModel, options: LikeC4ExportOptions = {}): LikeC4Export {
  const link = options.viewerUrl === undefined ? undefined : viewerLinks(options.viewerUrl);
  const notes: string[] = [];
  const lines: string[] = [];
  const write = (depth: number, line: string) => lines.push(`${'  '.repeat(depth)}${line}`);
  const byId = <T extends { id: string }>(items: Iterable<T>) =>
    [...items].sort((a, b) => compare(a.id, b.id));

  const domains = byId(model.domains.values());
  const components = byId(model.components.values());
  const environments = byId(model.environments.values());
  const resources = byId(model.deploymentResources.values());
  const domainIds = new Set(domains.map((domain) => domain.id));

  // A component's path follows its domain and the domain's parents.
  const domainPath = (domainId: string | undefined): string[] => {
    const path: string[] = [];
    let current = domainId;
    while (current !== undefined && domainIds.has(current) && !path.includes(current)) {
      path.unshift(current);
      current = model.domains.get(current)?.parentId;
    }
    return path;
  };
  const pathOf = (component: Component) =>
    [...domainPath(component.domainId), component.id].map(likec4Name).join('.');

  // Component kinds outside the known ones get their own element kind each.
  const otherKinds = [...new Set(components.map((item) => item.kind))]
    .filter((kind) => known(KINDS, kind) === undefined)
    .sort(compare);
  const kindOf = (kind: string) =>
    known(KINDS, kind)?.kind ?? `other_${otherKinds.indexOf(kind) + 1}`;

  write(0, `// Generated by DomainMap from the dataset ${model.dataset.dataset.id}.`);
  write(0, '// Change the dataset and export it again instead of editing this file.');
  write(0, 'specification {');
  write(1, 'element domain {');
  write(2, `notation ${text('Domain')}`);
  write(2, 'style {');
  write(3, 'opacity 12%');
  write(3, 'border dashed');
  write(2, '}');
  write(1, '}');
  const specified = new Set<string>();
  for (const spec of Object.values(KINDS)) {
    if (specified.has(spec.kind)) continue;
    specified.add(spec.kind);
    write(1, `element ${spec.kind} {`);
    write(2, `notation ${text(spec.notation)}`);
    if (spec.style.length > 0) {
      write(2, 'style {');
      for (const rule of spec.style) write(3, rule);
      write(2, '}');
    }
    write(1, '}');
  }
  otherKinds.forEach((kind, index) => {
    write(1, `element other_${index + 1} {`);
    write(2, `notation ${text(kind)}`);
    write(1, '}');
  });
  write(1, 'relationship message {');
  write(2, 'line dashed');
  write(1, '}');
  write(1, 'relationship data {');
  write(2, 'line dotted');
  write(1, '}');
  domains.forEach((domain, index) => {
    write(
      1,
      `color domain_${likec4Name(domain.id)} ${DOMAIN_COLORS[index % DOMAIN_COLORS.length]}`,
    );
  });
  for (const kind of [...new Set([...Object.values(NODE_KINDS), 'node'])].sort(compare))
    write(1, `deploymentNode ${kind}`);
  write(1, 'deploymentNode environment');
  write(0, '}');
  write(0, '');

  write(0, 'model {');
  const element = (depth: number, component: Component) => {
    const technology = component.technology ?? {};
    const tech = [technology.language, technology.framework, technology.product]
      .filter(Boolean)
      .join(', ');
    write(
      depth,
      `${likec4Name(component.id)} = ${kindOf(component.kind)} ${text(component.name)} {`,
    );
    if (tech) write(depth + 1, `technology ${text(tech)}`);
    if (component.purpose) write(depth + 1, `description ${text(component.purpose)}`);
    if (component.resolution === 'unresolved') {
      write(depth + 1, 'style {');
      write(depth + 2, 'border dashed');
      write(depth + 1, '}');
    }
    if (link) write(depth + 1, `link ${link.component(component.id)} ${text('Open in DomainMap')}`);
    write(depth, '}');
  };
  const domainBlock = (depth: number, domain: Domain) => {
    write(depth, `${likec4Name(domain.id)} = domain ${text(domain.name)} {`);
    if (domain.description) write(depth + 1, `description ${text(domain.description)}`);
    write(depth + 1, 'style {');
    write(depth + 2, `color domain_${likec4Name(domain.id)}`);
    write(depth + 1, '}');
    if (link) write(depth + 1, `link ${link.domain(domain.id)} ${text('Open in DomainMap')}`);
    for (const child of domains.filter((item) => item.parentId === domain.id))
      domainBlock(depth + 1, child);
    for (const component of components.filter((item) => item.domainId === domain.id))
      element(depth + 1, component);
    write(depth, '}');
  };
  const isRoot = (domain: Domain) =>
    domain.parentId === undefined || !domainIds.has(domain.parentId);
  for (const domain of domains.filter(isRoot)) domainBlock(1, domain);
  for (const component of components.filter(
    (item) => item.domainId === undefined || !domainIds.has(item.domainId),
  ))
    element(1, component);
  write(0, '');

  // One relationship per pair of components and way of talking, named after what happens.
  const pairs = new Map<
    string,
    { from: Component; to: Component; style: string; interactions: Interaction[] }
  >();
  for (const interaction of byId(model.interactions.values())) {
    const from = model.components.get(interaction.sourceId);
    const to = model.components.get(interaction.targetId);
    if (!from || !to || from === to) continue;
    const style = interactionStyle(model, interaction);
    const key = `${from.id} ${to.id} ${style}`;
    const pair = pairs.get(key) ?? { from, to, style, interactions: [] };
    pair.interactions.push(interaction);
    pairs.set(key, pair);
  }
  for (const key of [...pairs.keys()].sort(compare)) {
    const pair = pairs.get(key);
    if (!pair) continue;
    const names = pair.interactions.map((item) => item.name ?? item.id);
    const shown = names.slice(0, 2).join(', ');
    const more = names.length > 2 ? `, +${names.length - 2} more` : '';
    const arrow = pair.style === 'call' ? '->' : `-[${pair.style}]->`;
    write(1, `${pathOf(pair.from)} ${arrow} ${pathOf(pair.to)} ${text(shown + more)} {`);
    write(2, `technology ${text(summarizeCounts(counted(pair.interactions)))}`);
    write(2, `description ${text(names.join('; '))}`);
    write(1, '}');
  }
  write(0, '}');
  write(0, '');

  // Each environment gets the part of the resource tree that runs something in it.
  const environmentOf = (resourceId: string): string | undefined => {
    let current: string | undefined = resourceId;
    const seen = new Set<string>();
    while (current !== undefined && !seen.has(current)) {
      seen.add(current);
      const resource = model.deploymentResources.get(current);
      if (resource?.environmentId !== undefined) return resource.environmentId;
      current = resource?.parentId;
    }
    return undefined;
  };
  const deployments = byId([...model.deploymentsByComponent.values()].flat());
  const placed = deployments.map((deployment) => ({
    deployment,
    environmentId: deployment.environmentId ?? environmentOf(deployment.resourceId),
  }));
  const unplaced = placed.filter((item) => item.environmentId === undefined).length;
  if (unplaced > 0)
    notes.push(
      `${unplaced} deployment${unplaced === 1 ? '' : 's'} without an environment left out`,
    );

  const environmentViews: Record<string, string> = {};
  write(0, 'deployment {');
  for (const environment of environments) {
    const here = placed.filter((item) => item.environmentId === environment.id);
    if (here.length === 0) continue;
    const used = new Set<string>();
    for (const { deployment } of here) {
      let id: string | undefined = deployment.resourceId;
      while (id !== undefined && !used.has(id)) {
        used.add(id);
        id = model.deploymentResources.get(id)?.parentId;
      }
    }
    const node = (depth: number, resource: DeploymentResource) => {
      const kind = known(NODE_KINDS, resource.kind) ?? 'node';
      write(depth, `${likec4Name(resource.id)} = ${kind} ${text(resource.name)} {`);
      if (resource.description) write(depth + 1, `description ${text(resource.description)}`);
      for (const child of resources.filter(
        (item) => item.parentId === resource.id && used.has(item.id),
      ))
        node(depth + 1, child);
      const instances = new Set<string>();
      for (const { deployment } of here.filter(
        (item) => item.deployment.resourceId === resource.id,
      )) {
        const component = model.components.get(deployment.componentId);
        if (!component || instances.has(component.id)) continue;
        instances.add(component.id);
        write(depth + 1, `${likec4Name(component.id)} = instanceOf ${pathOf(component)}`);
      }
      write(depth, '}');
    };
    write(1, `${likec4Name(environment.id)} = environment ${text(environment.name)} {`);
    if (link) write(2, `link ${link.environment(environment.id)} ${text('Open in DomainMap')}`);
    for (const resource of resources.filter(
      (item) => used.has(item.id) && (item.parentId === undefined || !used.has(item.parentId)),
    ))
      node(2, resource);
    write(1, '}');
    environmentViews[environment.id] = `deployment_${likec4Name(environment.id)}`;
  }
  write(0, '}');
  write(0, '');

  const views: LikeC4Views = {
    landscape: 'index',
    all: 'all_components',
    domains: {},
    components: {},
    environments: environmentViews,
  };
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
  const roots = domains.filter(isRoot).map((domain) => `${likec4Name(domain.id)}.**`);
  write(2, `include ${['*', ...roots].join(', ')}`);
  write(2, 'autoLayout TopBottom');
  write(1, '}');
  for (const domain of domains) {
    const name = `domain_${likec4Name(domain.id)}`;
    views.domains[domain.id] = name;
    const path = domainPath(domain.id).map(likec4Name).join('.');
    write(1, `view ${name} of ${path} {`);
    write(2, `title ${text(domain.name)}`);
    if (domain.description) write(2, `description ${text(domain.description)}`);
    write(2, 'include *');
    write(2, 'autoLayout TopBottom');
    write(1, '}');
  }
  for (const component of components) {
    const name = `component_${likec4Name(component.id)}`;
    views.components[component.id] = name;
    write(1, `view ${name} of ${pathOf(component)} {`);
    write(2, `title ${text(component.name)}`);
    if (component.purpose) write(2, `description ${text(component.purpose)}`);
    write(2, 'include *');
    write(2, 'autoLayout TopBottom');
    write(1, '}');
  }
  for (const environment of environments) {
    const name = known(environmentViews, environment.id);
    if (name === undefined) continue;
    write(1, `deployment view ${name} {`);
    write(2, `title ${text(`${environment.name} deployment`)}`);
    write(2, `description ${text(`Where each component runs in ${environment.name}.`)}`);
    write(2, `include ${likec4Name(environment.id)}.**`);
    write(2, 'autoLayout TopBottom');
    write(1, '}');
  }
  write(0, '}');

  const info = model.dataset.dataset;
  const manifest: LikeC4Manifest = {
    manifestVersion: LIKEC4_MANIFEST_VERSION,
    datasetId: info.id,
    ...(info.revision !== undefined ? { revision: info.revision } : {}),
    views,
  };
  return { source: `${lines.join('\n')}\n`, manifest, notes };
}

/**
 * Reads a view index written by exportLikeC4. Undefined when the text is not an index of this
 * version, belongs to another dataset, or names views that are not plain names.
 */
export function parseLikeC4Manifest(text: string, datasetId: string): LikeC4Manifest | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isObject(value) || value['manifestVersion'] !== LIKEC4_MANIFEST_VERSION) return undefined;
  if (value['datasetId'] !== datasetId) return undefined;
  const views = value['views'];
  if (!isObject(views)) return undefined;
  const plain = (name: unknown): name is string =>
    typeof name === 'string' && /^[a-z0-9_]+$/i.test(name);
  const table = (field: string): Record<string, string> | undefined => {
    const entries = views[field];
    if (!isObject(entries)) return undefined;
    const result: Record<string, string> = Object.create(null) as Record<string, string>;
    for (const [key, name] of Object.entries(entries)) {
      if (!plain(name)) return undefined;
      result[key] = name;
    }
    return result;
  };
  const domains = table('domains');
  const components = table('components');
  const environments = table('environments');
  const landscape = views['landscape'];
  const all = views['all'];
  if (!domains || !components || !environments || !plain(landscape) || !plain(all))
    return undefined;
  const revision = value['revision'];
  return {
    manifestVersion: LIKEC4_MANIFEST_VERSION,
    datasetId,
    ...(typeof revision === 'string' ? { revision } : {}),
    views: { landscape, all, domains, components, environments },
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A table entry for a dataset value; names such as "constructor" are not entries. */
function known<T>(table: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(table, key) ? table[key] : undefined;
}

/** Code point order, so that the output does not depend on the locale. */
function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function counted(interactions: readonly Interaction[]): Count[] {
  const totals = new Map<string, number>();
  for (const item of interactions) totals.set(item.protocol, (totals.get(item.protocol) ?? 0) + 1);
  return [...totals]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || compare(a.value, b.value));
}

/**
 * A LikeC4 string with the plain text of dataset text: Markdown links and images become their
 * labels, control and bidirectional characters and line breaks become spaces.
 */
function text(value: string): string {
  const plain = value
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<((?:https?|mailto):[^>\s]+)>/g, '$1')
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `'${plain.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

interface ViewerLinks {
  component(id: string): string;
  domain(id: string): string;
  environment(id: string): string;
}

/** Builds links to viewer addresses from a checked viewer URL. */
function viewerLinks(viewerUrl: string): ViewerLinks {
  const hash = viewerUrl.indexOf('#');
  const base = hash < 0 ? viewerUrl : viewerUrl.slice(0, hash);
  const fragment = hash < 0 ? '' : viewerUrl.slice(hash + 1);
  if (fragment !== '' && fragment !== '/' && !fragment.startsWith('/?'))
    throw new ViewerUrlError(
      'the viewer URL may only end with "#/" and parameters, such as "#/?dataset=demo"',
    );
  checkBase(base);
  const kept = new URLSearchParams(fragment.startsWith('/?') ? fragment.slice(2) : '');
  const address = (path: string, params: Record<string, string>) => {
    const query = new URLSearchParams(params);
    for (const [key, value] of kept) if (!query.has(key)) query.append(key, value);
    const search = query.toString();
    const url = `${base}#${path}${search ? `?${search}` : ''}`;
    if (!/^[\x21-\x7e]+$/.test(url) || /['"`<>{}\\]/.test(url))
      throw new ViewerUrlError('the viewer URL contains characters a link cannot carry');
    return url;
  };
  return {
    component: (id) => address(`/component/${encodeURIComponent(id)}`, {}),
    domain: (id) => address('/', { domain: id }),
    environment: (id) => address('/', { view: 'deployment', env: id }),
  };
}

function checkBase(base: string): void {
  // LikeC4 reads links that start with a scheme and "//", or with "/", "./" or "../".
  if (/^[a-z][a-z0-9+.-]*:/i.test(base)) {
    let url: URL;
    try {
      url = new URL(base);
    } catch {
      throw new ViewerUrlError('the viewer URL is not a valid URL');
    }
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !/^https?:\/\//i.test(base))
      throw new ViewerUrlError(
        'the viewer URL must be an http(s) URL or a path starting with /, ./ or ../',
      );
    return;
  }
  if (base.startsWith('//') || !/^(\/|\.\/|\.\.\/)/.test(base))
    throw new ViewerUrlError(
      'the viewer URL must be an http(s) URL or a path starting with /, ./ or ../',
    );
  if (/[\s\\]/.test(base))
    throw new ViewerUrlError('the viewer URL contains characters a link cannot carry');
}
