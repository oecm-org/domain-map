import { stringify } from 'yaml';
import { useHref } from '../../components/links.tsx';
import { MarkdownText } from './Markdown.tsx';
import {
  constraints,
  definitionName,
  externalRef,
  hasStructure,
  internalRef,
  isRecord,
  resolve,
  typeSummary,
} from './schema.ts';

export interface ContractContext {
  documentId: string;
  /** The parsed document, which references resolve against. */
  root: unknown;
}

/** Nested structures are open up to this depth, so the usual answers need no clicks. */
const OPEN_DEPTH = 2;

/** Opens a definition of the document on its own, with a way back. */
export function DefinitionLink({
  context,
  pointer,
}: {
  context: ContractContext;
  pointer: string;
}) {
  const href = useHref();
  return (
    <a
      className="ct-definition-link"
      href={href(['contract', context.documentId], {
        pointer,
        from: window.location.hash.replace(/^#/, ''),
      })}
      title={pointer}
    >
      {definitionName(pointer)}
    </a>
  );
}

const descriptionOf = (value: unknown) =>
  isRecord(value) && typeof value['description'] === 'string' ? value['description'] : undefined;

/**
 * A JSON Schema as a readable tree: fields with their types, whether they are required,
 * their limits and allowed values. References are followed in place.
 */
export function SchemaView({
  context,
  schema,
  depth = 0,
  trail = [],
  describe = true,
  named = false,
}: {
  context: ContractContext;
  schema: unknown;
  depth?: number;
  /** Definitions already being shown above, to stop at circular references. */
  trail?: readonly string[];
  describe?: boolean;
  /** Whether the caller already names the definition, with a link. */
  named?: boolean;
}) {
  const { value, refs, missing } = resolve(context.root, schema);
  if (missing !== undefined) {
    return (
      <p className="notice">
        The definition <code>{missing}</code> does not exist in this document.
      </p>
    );
  }
  const circular = refs.find((ref) => trail.includes(ref));
  if (circular !== undefined) {
    return (
      <p className="muted">
        Contains <DefinitionLink context={context} pointer={circular} /> again, as shown above.
      </p>
    );
  }
  const external = externalRef(value);
  if (external !== undefined) {
    return <p className="muted">Defined in {external}, which is not part of this dataset.</p>;
  }
  const definition = refs.at(-1);
  const description = describe ? (descriptionOf(schema) ?? descriptionOf(value)) : undefined;
  return (
    <div className="ct-schema">
      {definition !== undefined && !named && (
        <p className="ct-definition">
          Definition <DefinitionLink context={context} pointer={definition} />
        </p>
      )}
      {description && <MarkdownText className="ct-description" text={description} />}
      <SchemaBody
        context={context}
        schema={value}
        depth={depth}
        trail={[...trail, ...refs]}
        named={named}
      />
    </div>
  );
}

function SchemaBody({
  context,
  schema,
  depth,
  trail,
  named,
}: {
  context: ContractContext;
  schema: unknown;
  depth: number;
  trail: readonly string[];
  named: boolean;
}) {
  if (!isRecord(schema)) {
    return <p className="ct-type-line">{typeSummary(context.root, schema)}</p>;
  }
  const parts = [];
  for (const [keyword, title] of [
    ['allOf', 'All of these apply:'],
    ['oneOf', 'Exactly one of these:'],
    ['anyOf', 'At least one of these:'],
  ] as const) {
    const options = schema[keyword];
    if (!Array.isArray(options)) continue;
    parts.push(
      <div key={keyword} className="ct-options">
        <p>{title}</p>
        <ol>
          {options.map((option, index) => (
            <li key={index}>
              <Nested context={context} schema={option} depth={depth} trail={trail} />
            </li>
          ))}
        </ol>
      </div>,
    );
  }

  const properties = isRecord(schema['properties']) ? Object.entries(schema['properties']) : [];
  if (properties.length > 0) {
    const required = new Set(
      Array.isArray(schema['required'])
        ? schema['required'].filter((item): item is string => typeof item === 'string')
        : [],
    );
    parts.push(
      <ul key="properties" className="ct-fields" aria-label="Fields">
        {properties.map(([name, property]) => (
          <Field
            key={name}
            context={context}
            name={name}
            schema={property}
            required={required.has(name)}
            depth={depth}
            trail={trail}
          />
        ))}
      </ul>,
    );
  }

  if ('items' in schema) {
    parts.push(
      <div key="items" className="ct-items">
        {!(named && internalRef(schema['items']) !== undefined) && (
          <p>
            Each item: <TypeName context={context} schema={schema['items']} />
          </p>
        )}
        {hasStructure(context.root, schema['items']) && (
          <SchemaView
            context={context}
            schema={schema['items']}
            depth={depth + 1}
            trail={trail}
            named
          />
        )}
      </div>,
    );
  }

  if (isRecord(schema['additionalProperties'])) {
    parts.push(
      <div key="map" className="ct-items">
        <p>Each value: {typeSummary(context.root, schema['additionalProperties'])}</p>
        {hasStructure(context.root, schema['additionalProperties']) && (
          <SchemaView
            context={context}
            schema={schema['additionalProperties']}
            depth={depth + 1}
            trail={trail}
          />
        )}
      </div>,
    );
  }

  if (parts.length === 0) {
    const limits = constraints(schema);
    return (
      <>
        <p className="ct-type-line">
          <span className="ct-type">{typeSummary(context.root, schema)}</span>
          {limits.map((limit) => (
            <span key={limit} className="ct-limit">
              {limit}
            </span>
          ))}
        </p>
        <Allowed schema={schema} />
        <Examples schema={schema} />
      </>
    );
  }
  return <>{parts}</>;
}

function Field({
  context,
  name,
  schema,
  required,
  depth,
  trail,
}: {
  context: ContractContext;
  name: string;
  schema: unknown;
  required: boolean;
  depth: number;
  trail: readonly string[];
}) {
  const { value } = resolve(context.root, schema);
  const description = descriptionOf(schema) ?? descriptionOf(value);
  const head = (
    <span className="ct-field-head">
      <code className="ct-name">{name}</code>
      <TypeName context={context} schema={schema} />
      {required && <span className="ct-required">required</span>}
      {constraints(value).map((limit) => (
        <span key={limit} className="ct-limit">
          {limit}
        </span>
      ))}
    </span>
  );
  const details = (
    <>
      {description && <MarkdownText className="ct-description" text={description} />}
      <Allowed schema={value} />
    </>
  );
  if (!hasStructure(context.root, schema)) {
    return (
      <li className="ct-field">
        {head}
        {details}
      </li>
    );
  }
  return (
    <li className="ct-field">
      <details open={depth < OPEN_DEPTH}>
        <summary>{head}</summary>
        {details}
        <SchemaView
          context={context}
          schema={schema}
          depth={depth + 1}
          trail={trail}
          describe={false}
          named
        />
      </details>
    </li>
  );
}

/** One option of a composition, expandable when it has structure. */
function Nested({
  context,
  schema,
  depth,
  trail,
}: {
  context: ContractContext;
  schema: unknown;
  depth: number;
  trail: readonly string[];
}) {
  if (!hasStructure(context.root, schema)) return <TypeName context={context} schema={schema} />;
  return (
    <details open={depth < OPEN_DEPTH}>
      <summary>
        <TypeName context={context} schema={schema} />
      </summary>
      <SchemaView context={context} schema={schema} depth={depth + 1} trail={trail} named />
    </details>
  );
}

/** The type of a schema; a referenced definition is a link that opens it on its own. */
function TypeName({ context, schema }: { context: ContractContext; schema: unknown }) {
  const ref = internalRef(schema);
  if (ref !== undefined) {
    return (
      <span className="ct-type">
        <DefinitionLink context={context} pointer={ref} />
      </span>
    );
  }
  const items = isRecord(schema) ? internalRef(schema['items']) : undefined;
  if (items !== undefined && isRecord(schema) && (schema['type'] ?? 'array') === 'array') {
    return (
      <span className="ct-type">
        array of <DefinitionLink context={context} pointer={items} />
      </span>
    );
  }
  return <span className="ct-type">{typeSummary(context.root, schema)}</span>;
}

function Allowed({ schema }: { schema: unknown }) {
  if (!isRecord(schema) || !Array.isArray(schema['enum'])) return null;
  return (
    <p className="ct-allowed">
      Allowed values:{' '}
      {schema['enum'].map((item, index) => (
        <code key={index} className="ct-value">
          {typeof item === 'string' ? item : JSON.stringify(item)}
        </code>
      ))}
    </p>
  );
}

function Examples({ schema }: { schema: unknown }) {
  if (!isRecord(schema)) return null;
  const examples = Array.isArray(schema['examples'])
    ? schema['examples']
    : 'example' in schema
      ? [schema['example']]
      : [];
  if (examples.length === 0) return null;
  return (
    <p className="ct-allowed">
      For example:{' '}
      {examples.map((item, index) => (
        <code key={index} className="ct-value">
          {typeof item === 'string' ? item : JSON.stringify(item)}
        </code>
      ))}
    </p>
  );
}

/** A value of the document as YAML text, for parts without a dedicated view. */
export function YamlBlock({ value }: { value: unknown }) {
  return (
    <pre className="source">{stringify(value, { lineWidth: 0, aliasDuplicateObjects: false })}</pre>
  );
}

/** Example payloads, collapsed. */
export function ExampleList({
  examples,
}: {
  examples: readonly { name?: string; summary?: string; value: unknown }[];
}) {
  if (examples.length === 0) return null;
  return (
    <div className="ct-examples">
      {examples.map((example, index) => (
        <details key={index}>
          <summary>
            Example{example.name ? ` ${example.name}` : ''}
            {example.summary ? `: ${example.summary}` : ''}
          </summary>
          <pre className="source">{JSON.stringify(example.value, null, 2)}</pre>
        </details>
      ))}
    </div>
  );
}
