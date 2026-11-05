import { isRecord } from './guards.ts';

/** The format a dataset of an older version is converted to while it is read. */
const CURRENT = '0.9';

const STRONG_BASES = new Set(['observed', 'declared']);
const SOURCE_KINDS = new Set(['repository', 'document', 'other']);

/**
 * Converts a parsed dataset of an older format to the current one, step by step, leaving the
 * input untouched. Anything that is not a dataset of an older format comes back as it is.
 */
export function migrateDataset(value: unknown): { value: unknown; migrated: boolean } {
  if (!isRecord(value)) return { value, migrated: false };
  let dataset = value;
  let migrated = false;
  if (dataset['specVersion'] === '0.1') {
    dataset = from01(dataset);
    migrated = true;
  }
  if (dataset['specVersion'] === '0.2') {
    dataset = from02(dataset);
    migrated = true;
  }
  if (dataset['specVersion'] === '0.3') {
    dataset = from03(dataset);
    migrated = true;
  }
  if (dataset['specVersion'] === '0.4') {
    dataset = from04(dataset);
    migrated = true;
  }
  if (dataset['specVersion'] === '0.5') {
    dataset = from05(dataset);
    migrated = true;
  }
  if (dataset['specVersion'] === '0.6') {
    dataset = from06(dataset);
    migrated = true;
  }
  if (dataset['specVersion'] === '0.7') {
    dataset = from07(dataset);
    migrated = true;
  }
  if (dataset['specVersion'] === '0.8') {
    dataset = from08(dataset);
    migrated = true;
  }
  if (migrated) dataset['specVersion'] = CURRENT;
  return { value: dataset, migrated };
}

/**
 * Format 0.9 adds log sources: where the logs of the components can be read. A dataset of 0.8
 * names none, as before.
 */
function from08(value: Record<string, unknown>): Record<string, unknown> {
  return { ...value, specVersion: '0.9' };
}

/**
 * Format 0.8 adds the topics of a glossary term, who uses it with its meaning and how much prior
 * knowledge it takes. A dataset of 0.7 says none of them, as before.
 */
function from07(value: Record<string, unknown>): Record<string, unknown> {
  return { ...value, specVersion: '0.8' };
}

/**
 * Format 0.7 adds the version a source was read at and the version a deployment runs. A dataset
 * of 0.6 names neither, as before.
 */
function from06(value: Record<string, unknown>): Record<string, unknown> {
  return { ...value, specVersion: '0.8' };
}

/**
 * Format 0.6 adds systems, the groups of components built and run together. A dataset of 0.5 has
 * none; a component with parts keeps them as parts, as before.
 */
function from05(value: Record<string, unknown>): Record<string, unknown> {
  return { ...value, specVersion: '0.8' };
}

/**
 * Format 0.5 lets components, flows and their steps say which environments they exist in, and
 * interactions say it the other way too. A dataset of 0.4 says it of interactions only, as before.
 */
function from04(value: Record<string, unknown>): Record<string, unknown> {
  return { ...value, specVersion: '0.8' };
}

/**
 * Format 0.4 adds a component's lifecycle and whether it is peripheral. A dataset of 0.3 has
 * neither: its components are active and part of the architecture, as they were.
 */
function from03(value: Record<string, unknown>): Record<string, unknown> {
  return { ...value, specVersion: '0.8' };
}

/**
 * Format 0.2 wrote the phases of a flow in the extension `x-phases`; format 0.3 has them as the
 * flow's `phases`.
 */
function from02(value: Record<string, unknown>): Record<string, unknown> {
  const dataset = structuredClone(value);
  const flows = Array.isArray(dataset['flows']) ? dataset['flows'].filter(isRecord) : [];
  for (const flow of flows) {
    if (!('x-phases' in flow)) continue;
    if (!('phases' in flow)) flow['phases'] = flow['x-phases'];
    delete flow['x-phases'];
  }
  dataset['specVersion'] = '0.3';
  return dataset;
}

/**
 * Format 0.1 to 0.2: the evidence of each fact, the discovery runs and the contradictions give
 * way to a coverage level per component. An unresolved component is uncovered, with its hint as
 * the note; one with evidence from code, configuration or a running system is covered; one with
 * only other evidence is partly covered; one without evidence keeps no level. Contradictions
 * about a component join its note.
 */
function from01(value: Record<string, unknown>): Record<string, unknown> {
  const dataset = structuredClone(value);
  const list = (key: string) =>
    Array.isArray(dataset[key]) ? (dataset[key] as unknown[]).filter(isRecord) : [];

  const evidence = new Map<string, Record<string, unknown>[]>();
  for (const item of list('evidence')) {
    const subject = String(item['subjectId'] ?? '');
    evidence.set(subject, [...(evidence.get(subject) ?? []), item]);
  }
  const disagreements = new Map<string, string[]>();
  for (const item of list('contradictions')) {
    const subject = String(item['subjectId'] ?? '');
    const claims = Array.isArray(item['claims'])
      ? item['claims'].filter(isRecord).map((claim) => JSON.stringify(claim['value']))
      : [];
    const text =
      typeof item['description'] === 'string'
        ? item['description']
        : `Sources disagree about ${String(item['field'] ?? 'it')}: ${claims.join(' or ')}.`;
    disagreements.set(subject, [...(disagreements.get(subject) ?? []), text]);
  }

  for (const component of list('components')) {
    const id = String(component['id'] ?? '');
    const notes: string[] = [];
    const found = evidence.get(id) ?? [];
    if (component['resolution'] === 'unresolved') {
      component['coverage'] = 'uncovered';
      if (typeof component['resolutionHint'] === 'string') notes.push(component['resolutionHint']);
    } else if (found.length > 0) {
      component['coverage'] = found.some((item) => STRONG_BASES.has(String(item['basis'])))
        ? 'covered'
        : 'partial';
    }
    notes.push(...(disagreements.get(id) ?? []));
    if (notes.length > 0) component['coverageNote'] = notes.join(' ');
    const sources = [
      ...new Set(found.map((item) => item['sourceId']).filter((item) => typeof item === 'string')),
    ];
    if (sources.length > 0) component['sourceIds'] = sources;
    delete component['resolution'];
    delete component['resolutionHint'];
  }

  for (const source of list('sources')) {
    const kind = String(source['kind'] ?? 'other');
    const words: string[] = [];
    if (!SOURCE_KINDS.has(kind)) {
      source['kind'] = 'other';
      words.push(`A ${kind.replace(/-/g, ' ')}.`);
    }
    if (typeof source['version'] === 'string') words.push(`Version ${source['version']}.`);
    if (typeof source['description'] === 'string') words.push(source['description']);
    if (words.length > 0) source['description'] = words.join(' ');
    delete source['version'];
  }

  if (isRecord(dataset['dataset'])) delete dataset['dataset']['staleAfterDays'];
  delete dataset['evidence'];
  delete dataset['discoveryRuns'];
  delete dataset['contradictions'];
  dataset['specVersion'] = '0.2';
  return dataset;
}
