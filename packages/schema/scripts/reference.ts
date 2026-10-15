// Renders the dataset reference (docs/dataset-reference.md) from the schema, so that the page
// lists every object and field exactly as the schema defines them. scripts/build.ts writes it;
// test/reference.test.ts checks that the committed page is up to date.

type Schema = Record<string, unknown>;

/** Value types that pages show as a word instead of a section of their own. */
const VALUE_TYPES: Record<string, string> = {
  id: 'ID',
  idList: 'list of IDs',
  formerIds: 'list of IDs',
  text: 'Markdown text',
  dateTime: 'date or date-time',
  url: 'URL',
  stringList: 'list of strings',
};

/** Titles for objects whose name in the schema reads poorly. */
const TITLES: Record<string, string> = {
  datasetInfo: 'Dataset information',
  docTarget: 'Documentation target',
  dataAccess: 'Data access',
  retryPolicy: 'Retry policy',
  failurePath: 'Failure path',
  interactionStep: 'Interaction step',
  actionStep: 'Action step',
  choiceStep: 'Choice step',
  parallelStep: 'Parallel step',
  waitStep: 'Wait step',
  subflowStep: 'Subflow step',
  endStep: 'End step',
  entityReference: 'Entity reference',
  entityStructure: 'Entity structure',
  dataSnapshot: 'Data snapshot',
  dataEntity: 'Data entity',
  dataStore: 'Data store',
  discoveryRun: 'Discovery run',
  deploymentResource: 'Deployment resource',
  glossaryTerm: 'Glossary term',
};

function titleOf(name: string): string {
  if (TITLES[name]) return TITLES[name];
  const words = name.replace(/([A-Z])/g, ' $1').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function anchorOf(name: string): string {
  return titleOf(name)
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/ /g, '-');
}

function refName(schema: Schema): string | undefined {
  const ref = schema['$ref'];
  return typeof ref === 'string' && ref.startsWith('#/$defs/')
    ? ref.slice('#/$defs/'.length)
    : undefined;
}

function link(name: string): string {
  return VALUE_TYPES[name] ?? `[${titleOf(name)}](#${anchorOf(name)})`;
}

function code(value: unknown): string {
  return `\`${String(value)}\``;
}

/** One line of text: descriptions are folded YAML, so only spaces need care. */
function oneLine(text: unknown): string {
  return typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().replaceAll('|', '\\|') : '';
}

interface Inline {
  /** The heading of the inline object's own section. */
  title: string;
  anchor: string;
  schema: Schema;
}

/** The type of a property in words, with inline objects collected for sections of their own. */
function typeOf(schema: Schema, where: string, inline: Inline[]): string {
  const name = refName(schema);
  if (name) return link(name);
  if ('const' in schema) return `${code(schema['const'])} (exactly)`;
  if (Array.isArray(schema['enum'])) return `one of ${schema['enum'].map(code).join(', ')}`;
  if (Array.isArray(schema['oneOf'])) {
    return `one of ${(schema['oneOf'] as Schema[])
      .map((item) => {
        const target = refName(item);
        return target ? link(target) : 'object';
      })
      .join(', ')}`;
  }
  const type = schema['type'];
  if (type === 'array') {
    const items = (schema['items'] ?? {}) as Schema;
    const inner = typeOf(items, where, inline);
    return `list of ${inner}`;
  }
  if (type === 'object' && schema['properties']) {
    const title = `${where}`;
    const anchor = title
      .toLowerCase()
      .replace(/[^a-z0-9 -]/g, '')
      .replace(/ /g, '-');
    inline.push({ title, anchor, schema });
    return `[object](#${anchor})`;
  }
  if (type === 'string') return 'string';
  if (type === 'integer') return 'integer';
  if (type === 'boolean') return 'boolean';
  if (type === undefined) return 'any value';
  return String(type);
}

/** Limits and formats a property states besides its type. */
function rules(schema: Schema, defs: Record<string, Schema>): string[] {
  const notes: string[] = [];
  const name = refName(schema);
  const target = name ? defs[name] : undefined;
  if (typeof schema['default'] !== 'undefined') notes.push(`Default ${code(schema['default'])}.`);
  if (typeof schema['minimum'] === 'number') notes.push(`At least ${schema['minimum']}.`);
  if (typeof schema['minItems'] === 'number' && schema['minItems'] > 0)
    notes.push(`At least ${schema['minItems']} ${schema['minItems'] === 1 ? 'item' : 'items'}.`);
  if (typeof schema['pattern'] === 'string' && !target)
    notes.push(`Matches ${code(schema['pattern'])}.`);
  if (target && Array.isArray(target['enum']))
    notes.push(`One of ${target['enum'].map(code).join(', ')}.`);
  return notes;
}

function describe(schema: Schema, defs: Record<string, Schema>): string {
  const name = refName(schema);
  const own = oneLine(schema['description']);
  // Value types are explained once, at the end; an enumeration brings its own description.
  const fromTarget =
    !own && name && defs[name] && (Array.isArray(defs[name]['enum']) || name === 'formerIds')
      ? oneLine(defs[name]['description'])
      : '';
  return [own || fromTarget, ...rules(schema, defs)].filter(Boolean).join(' ');
}

function table(
  schema: Schema,
  where: string,
  defs: Record<string, Schema>,
  inline: Inline[],
): string[] {
  const properties = (schema['properties'] ?? {}) as Record<string, Schema>;
  const required = new Set((schema['required'] as string[] | undefined) ?? []);
  const lines = ['| Field | Type | Required | Description |', '| --- | --- | --- | --- |'];
  for (const [key, property] of Object.entries(properties)) {
    if (key === '$schema') continue;
    lines.push(
      `| ${code(key)} | ${typeOf(property, `${where} ${key}`, inline)} | ${required.has(key) ? 'yes' : ''} | ${describe(property, defs)} |`,
    );
  }
  const dependent = schema['dependentRequired'] as Record<string, string[]> | undefined;
  const notes: string[] = [];
  if (dependent) {
    for (const [key, needs] of Object.entries(dependent)) {
      notes.push(`${code(key)} needs ${needs.map(code).join(' and ')}.`);
    }
  }
  return notes.length ? [...lines, '', ...notes] : lines;
}

/** Where each object is used, by the fields that hold it. */
function usages(root: Schema, defs: Record<string, Schema>): Map<string, string[]> {
  const found = new Map<string, Set<string>>();
  const visit = (schema: unknown, owner: string, field: string) => {
    if (!schema || typeof schema !== 'object') return;
    const node = schema as Schema;
    const name = refName(node);
    if (name && !VALUE_TYPES[name] && name !== 'basis') {
      const set = found.get(name) ?? new Set<string>();
      set.add(`${owner === 'top level' ? 'top level' : link(owner)} ${code(field)}`);
      found.set(name, set);
    }
    if (node['items']) visit(node['items'], owner, field);
    if (Array.isArray(node['oneOf'])) for (const item of node['oneOf']) visit(item, owner, field);
    const properties = node['properties'] as Record<string, unknown> | undefined;
    if (properties && field !== '') {
      for (const [key, value] of Object.entries(properties)) visit(value, owner, `${field}.${key}`);
    }
  };
  for (const [key, value] of Object.entries((root['properties'] ?? {}) as Record<string, unknown>))
    visit(value, 'top level', key);
  for (const [name, def] of Object.entries(defs)) {
    for (const [key, value] of Object.entries((def['properties'] ?? {}) as Record<string, unknown>))
      visit(value, name, key);
    if (Array.isArray(def['oneOf'])) for (const item of def['oneOf']) visit(item, name, '');
  }
  return new Map([...found].map(([name, set]) => [name, [...set]]));
}

/**
 * The objects in reading order: as the dataset's sections first use them, each followed by the
 * objects inside it.
 */
function readingOrder(root: Schema, defs: Record<string, Schema>): string[] {
  const order: string[] = [];
  const visit = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    const schema = node as Schema;
    const name = refName(schema);
    if (name) {
      if (order.includes(name) || !defs[name]) return;
      order.push(name);
      visit(defs[name]);
      return;
    }
    if (schema['items']) visit(schema['items']);
    if (Array.isArray(schema['oneOf'])) for (const item of schema['oneOf']) visit(item);
    for (const value of Object.values((schema['properties'] ?? {}) as Record<string, unknown>))
      visit(value);
  };
  visit(root);
  return [...order, ...Object.keys(defs).filter((name) => !order.includes(name))];
}

export function renderReference(root: Schema, specVersion: string): string {
  const defs = (root['$defs'] ?? {}) as Record<string, Schema>;
  const used = usages(root, defs);
  const out: string[] = [
    '<!-- Generated from packages/schema/spec by packages/schema/scripts/build.ts. Do not edit; run `npm run build:schema`. -->',
    '',
    '# Dataset reference',
    '',
    `Every object and field of the DomainMap dataset format ${specVersion}, as the`,
    `[schema](../packages/schema/spec/${specVersion}/dataset.schema.yaml) defines them. The`,
    '[producer guide](producer-guide.md) explains how to use them, and the',
    '[diagnostics](diagnostics.md) list the checks beyond the schema, such as references to',
    'objects that do not exist.',
    '',
    'Every object also accepts extension fields whose names start with `x-`, such as',
    '`x-runbook: https://runbooks.example.com/ledger`. Any other field that is not listed is an',
    'error.',
    '',
    '## The dataset',
    '',
    oneLine(root['description']),
    '',
    ...table(root, 'Dataset', defs, []),
    '',
  ];
  const sections: string[] = [];
  for (const name of readingOrder(root, defs)) {
    const def = defs[name] ?? {};
    if (VALUE_TYPES[name] || name === 'basis') continue;
    sections.push(`## ${titleOf(name)}`, '');
    const description = oneLine(def['description']);
    if (description) sections.push(description, '');
    const where = used.get(name);
    if (where?.length) sections.push(`Used in: ${where.join(', ')}.`, '');
    if (Array.isArray(def['oneOf'])) {
      const kinds = (def['oneOf'] as Schema[])
        .map((item) => refName(item))
        .filter((item): item is string => item !== undefined);
      sections.push(
        `One of the following, told apart by ${code('type')}: ${kinds.map(link).join(', ')}.`,
        '',
      );
      continue;
    }
    if (def['properties']) {
      const local: Inline[] = [];
      sections.push(...table(def, titleOf(name), defs, local), '');
      // Inline objects inside, such as the branches of a choice, get sections right after.
      while (local.length > 0) {
        const next = local.shift();
        if (!next) break;
        sections.push(`### ${next.title}`, '');
        sections.push(...table(next.schema, next.title, defs, local), '');
      }
    }
  }
  const values: string[] = ['## Value types', '', '| Type | Meaning |', '| --- | --- |'];
  for (const [name, word] of Object.entries(VALUE_TYPES)) {
    if (name === 'formerIds') continue;
    const def = defs[name] ?? {};
    const pattern = typeof def['pattern'] === 'string' ? ` Matches ${code(def['pattern'])}.` : '';
    const max =
      typeof def['maxLength'] === 'number' ? ` At most ${def['maxLength']} characters.` : '';
    values.push(`| ${word} | ${oneLine(def['description']) || '-'}${pattern}${max} |`);
  }
  const basis = defs['basis'] ?? {};
  values.push(
    `| basis | ${oneLine(basis['description'])} One of ${((basis['enum'] as string[]) ?? []).map(code).join(', ')}. |`,
  );
  values.push(`| former IDs | ${oneLine(defs['formerIds']?.['description'])} |`, '');
  return [...out, ...sections, ...values].join('\n');
}
