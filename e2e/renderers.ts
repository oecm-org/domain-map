// The renderers the journeys run against. Every registered renderer is listed here, and a unit
// test (packages/viewer/test/registry.test.ts) checks that the lists match the registries, so
// that a renderer cannot be added without journeys. This file has no imports, so the evaluation
// tools can read it too.

export type GraphPage = 'overview' | 'component';

export interface GraphRendererUnderTest {
  id: string;
  /** The pages the renderer draws; on the others, the default renderer draws instead. */
  pages: readonly GraphPage[];
  /**
   * Whether it draws the overview by domain, each domain opening into its components, instead
   * of drawing every component at once.
   */
  grouped?: boolean;
}

export const GRAPH_RENDERERS_UNDER_TEST: readonly GraphRendererUnderTest[] = [
  { id: 'map', pages: ['overview', 'component'] },
  { id: 'matrix', pages: ['overview'], grouped: true },
  { id: 'c4', pages: ['overview', 'component'] },
  { id: 'radial', pages: ['component'] },
  { id: 'list', pages: ['overview', 'component'] },
];

export const FLOW_RENDERERS_UNDER_TEST: readonly string[] = [
  'route',
  'swimlane',
  'sequence',
  'list',
];

export type DataPage = 'home' | 'store' | 'entity' | 'component';

export interface DataRendererUnderTest {
  id: string;
  /** The pages the renderer draws; on the others, the default renderer draws instead. */
  pages: readonly DataPage[];
}

export const DATA_RENDERERS_UNDER_TEST: readonly DataRendererUnderTest[] = [
  { id: 'er', pages: ['home', 'store', 'entity', 'component'] },
  { id: 'matrix', pages: ['home', 'store', 'entity', 'component'] },
  { id: 'focus', pages: ['entity'] },
  { id: 'map', pages: ['home', 'store', 'entity', 'component'] },
  { id: 'list', pages: ['home', 'store', 'entity', 'component'] },
];

export type ContractPage = 'home' | 'document';

export interface ContractRendererUnderTest {
  id: string;
  /** The pages the renderer draws; on the others, the default renderer draws instead. */
  pages: readonly ContractPage[];
  /** Whether it marks the operations of a document so that one can be clicked. */
  operations: boolean;
  /** Whether it shows the shared details panel. */
  panel: boolean;
  /** Whether it shows an operation's fields and answers without further clicks. */
  payloads: boolean;
}

export const CONTRACT_RENDERERS_UNDER_TEST: readonly ContractRendererUnderTest[] = [
  { id: 'reference', pages: ['home', 'document'], operations: true, panel: true, payloads: true },
  { id: 'graph', pages: ['home', 'document'], operations: true, panel: true, payloads: false },
  { id: 'payloads', pages: ['home', 'document'], operations: true, panel: true, payloads: false },
  { id: 'fields', pages: ['home', 'document'], operations: true, panel: true, payloads: false },
  { id: 'raw', pages: ['home', 'document'], operations: false, panel: false, payloads: true },
];

/**
 * The deployment renderers, in registry order. `calls` marks those that list or draw the calls
 * across a boundary one by one, `resources` those that draw the resources as items of their own.
 */
export interface DeploymentRendererUnderTest {
  id: string;
  calls: boolean;
  resources: boolean;
}

export const DEPLOYMENT_RENDERERS_UNDER_TEST: readonly DeploymentRendererUnderTest[] = [
  { id: 'infrastructure', calls: false, resources: true },
  { id: 'matrix', calls: true, resources: false },
  { id: 'topology', calls: true, resources: true },
  { id: 'hosting', calls: false, resources: false },
];

/** DOMAINMAP_GRAPH="c4,map" narrows the graph journeys to some renderers. */
export function graphRenderersUnderTest(): readonly GraphRendererUnderTest[] {
  const wanted = narrowedTo('DOMAINMAP_GRAPH');
  return wanted
    ? GRAPH_RENDERERS_UNDER_TEST.filter((item) => wanted.includes(item.id))
    : GRAPH_RENDERERS_UNDER_TEST;
}

/** DOMAINMAP_FLOWS="swimlane" narrows the flow journeys to some renderers. */
export function flowRenderersUnderTest(): readonly string[] {
  const wanted = narrowedTo('DOMAINMAP_FLOWS');
  return wanted
    ? FLOW_RENDERERS_UNDER_TEST.filter((id) => wanted.includes(id))
    : FLOW_RENDERERS_UNDER_TEST;
}

/** DOMAINMAP_DATA="er,matrix" narrows the data journeys to some renderers. */
export function dataRenderersUnderTest(): readonly DataRendererUnderTest[] {
  const wanted = narrowedTo('DOMAINMAP_DATA');
  return wanted
    ? DATA_RENDERERS_UNDER_TEST.filter((item) => wanted.includes(item.id))
    : DATA_RENDERERS_UNDER_TEST;
}

/** DOMAINMAP_CONTRACTS="reference" narrows the contract journeys to some renderers. */
export function contractRenderersUnderTest(): readonly ContractRendererUnderTest[] {
  const wanted = narrowedTo('DOMAINMAP_CONTRACTS');
  return wanted
    ? CONTRACT_RENDERERS_UNDER_TEST.filter((item) => wanted.includes(item.id))
    : CONTRACT_RENDERERS_UNDER_TEST;
}

/** DOMAINMAP_DEPLOYMENT="matrix" narrows the deployment journeys to some renderers. */
export function deploymentRenderersUnderTest(): readonly DeploymentRendererUnderTest[] {
  const wanted = narrowedTo('DOMAINMAP_DEPLOYMENT');
  return wanted
    ? DEPLOYMENT_RENDERERS_UNDER_TEST.filter((item) => wanted.includes(item.id))
    : DEPLOYMENT_RENDERERS_UNDER_TEST;
}

function narrowedTo(name: string): string[] | undefined {
  const value = process.env[name];
  return value ? value.split(',').map((item) => item.trim()) : undefined;
}
