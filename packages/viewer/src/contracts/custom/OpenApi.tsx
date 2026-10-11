import { resolvePointer } from '@domain-map/core';
import { useHref } from '../../components/links.tsx';
import { InlineMarkdown, MarkdownText } from './Markdown.tsx';
import { definitionName, isRecord, parentPointer, resolve, typeSummary } from './schema.ts';
import { ExampleList, SchemaView, type ContractContext } from './SchemaView.tsx';

const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace', 'query'];

const str = (value: unknown) => (typeof value === 'string' ? value : undefined);

/** One operation: what to send (parameters, body) and what comes back (responses). */
export function OpenApiOperation({
  context,
  pointer,
  operation,
}: {
  context: ContractContext;
  pointer: string;
  operation: unknown;
}) {
  if (!isRecord(operation)) return null;
  const method = definitionName(pointer);
  const pathPointer = parentPointer(pointer);
  const path = definitionName(pathPointer);
  const pathItem = resolve(context.root, resolvePointer(context.root, pathPointer).value).value;
  const parameters = mergeParameters(
    context.root,
    isRecord(pathItem) ? pathItem['parameters'] : undefined,
    operation['parameters'],
  );
  const body = resolve(context.root, operation['requestBody']).value;
  const responses = isRecord(operation['responses']) ? Object.entries(operation['responses']) : [];
  const security = securityOf(context.root, operation);
  const summary = str(operation['summary']);
  const description = str(operation['description']);

  return (
    <div className="ct-openapi">
      <section className="card" aria-label="Operation">
        <p className="ct-endpoint">
          <span className={`ct-method ct-method-${method}`}>{method.toUpperCase()}</span>{' '}
          <code className="ct-path">{path}</code>
        </p>
        {summary && (
          <p className="lead">
            <InlineMarkdown text={summary} />
          </p>
        )}
        {description && <MarkdownText text={description} />}
        {operation['deprecated'] === true && (
          <p className="notice">This operation is deprecated.</p>
        )}
        {security.length > 0 && <p>Authentication: {security.join('; ')}</p>}
      </section>

      {parameters.length > 0 && (
        <section className="card" aria-labelledby="ct-parameters">
          <h2 id="ct-parameters">Parameters</h2>
          <table className="ct-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">In</th>
                <th scope="col">Type</th>
                <th scope="col">Required</th>
                <th scope="col">Description</th>
              </tr>
            </thead>
            <tbody>
              {parameters.map((parameter) => (
                <tr key={`${parameter.in}:${parameter.name}`}>
                  <td>
                    <code>{parameter.name}</code>
                  </td>
                  <td>{parameter.in}</td>
                  <td>{typeSummary(context.root, parameter.schema)}</td>
                  <td>{parameter.required ? 'required' : 'optional'}</td>
                  <td>
                    {parameter.description && <InlineMarkdown text={parameter.description} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {isRecord(body) && (
        <section className="card" aria-labelledby="ct-request">
          <h2 id="ct-request">Request body</h2>
          <p className="muted">{body['required'] === true ? 'Required.' : 'Optional.'}</p>
          {str(body['description']) && <MarkdownText text={str(body['description']) ?? ''} />}
          <Content context={context} content={body['content']} />
        </section>
      )}

      {responses.length > 0 && (
        <section className="card" aria-labelledby="ct-responses">
          <h2 id="ct-responses">Responses</h2>
          <ul className="ct-responses">
            {responses.map(([status, response]) => (
              <Response key={status} context={context} status={status} response={response} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Response({
  context,
  status,
  response,
}: {
  context: ContractContext;
  status: string;
  response: unknown;
}) {
  const { value, refs } = resolve(context.root, response);
  const description = isRecord(value) ? str(value['description']) : undefined;
  const content = isRecord(value) && isRecord(value['content']) ? value['content'] : undefined;
  const headers =
    isRecord(value) && isRecord(value['headers']) ? Object.entries(value['headers']) : [];
  const head = (
    <span className="ct-response-head">
      <span className={`ct-status ct-status-${status.charAt(0)}`}>{status}</span>{' '}
      {description && <InlineMarkdown text={description} />}
      {refs.length > 0 && <span className="muted"> ({definitionName(refs.at(-1) ?? '')})</span>}
    </span>
  );
  if (!content && headers.length === 0) return <li className="ct-response">{head}</li>;
  return (
    <li className="ct-response">
      <details open={status.startsWith('2')}>
        <summary>{head}</summary>
        {headers.length > 0 && (
          <>
            <h3>Headers</h3>
            <ul className="ct-fields">
              {headers.map(([name, header]) => {
                const resolved = resolve(context.root, header).value;
                return (
                  <li key={name} className="ct-field">
                    <span className="ct-field-head">
                      <code className="ct-name">{name}</code>
                      <span className="ct-type">
                        {typeSummary(
                          context.root,
                          isRecord(resolved) ? resolved['schema'] : undefined,
                        )}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <Content context={context} content={content} />
      </details>
    </li>
  );
}

/** The media types of a body, each with its schema and examples. */
function Content({ context, content }: { context: ContractContext; content: unknown }) {
  if (!isRecord(content)) return null;
  return (
    <>
      {Object.entries(content).map(([mediaType, media]) => {
        const item = isRecord(media) ? media : {};
        return (
          <div key={mediaType} className="ct-media">
            <h3>
              <code>{mediaType}</code>
            </h3>
            {item['schema'] !== undefined && (
              <SchemaView context={context} schema={item['schema']} />
            )}
            <ExampleList examples={examplesOf(context.root, item)} />
          </div>
        );
      })}
    </>
  );
}

function examplesOf(root: unknown, media: Record<string, unknown>) {
  if ('example' in media) return [{ value: media['example'] }];
  if (!isRecord(media['examples'])) return [];
  return Object.entries(media['examples']).map(([name, example]) => {
    const resolved = resolve(root, example).value;
    const item = isRecord(resolved) ? resolved : {};
    const summary = str(item['summary']);
    return { name, value: item['value'], ...(summary ? { summary } : {}) };
  });
}

interface Parameter {
  name: string;
  in: string;
  required: boolean;
  schema: unknown;
  description?: string;
}

/** Path-level and operation-level parameters; the operation overrides by name and location. */
function mergeParameters(root: unknown, ...lists: unknown[]): Parameter[] {
  const merged = new Map<string, Parameter>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const value = resolve(root, item).value;
      if (!isRecord(value) || typeof value['name'] !== 'string') continue;
      const location = str(value['in']) ?? 'query';
      const parameter: Parameter = {
        name: value['name'],
        in: location,
        required: value['required'] === true || location === 'path',
        schema: value['schema'],
      };
      const description = str(value['description']);
      if (description) parameter.description = description;
      merged.set(`${location}:${value['name']}`, parameter);
    }
  }
  return [...merged.values()];
}

function securityOf(root: unknown, operation: Record<string, unknown>): string[] {
  const requirements = Array.isArray(operation['security'])
    ? operation['security']
    : isRecord(root) && Array.isArray(root['security'])
      ? root['security']
      : [];
  const schemes =
    isRecord(root) && isRecord(root['components'])
      ? root['components']['securitySchemes']
      : undefined;
  return requirements.flatMap((requirement) =>
    isRecord(requirement)
      ? Object.keys(requirement).map((name) => {
          const scheme = isRecord(schemes) ? resolve(root, schemes[name]).value : undefined;
          const detail = isRecord(scheme)
            ? [str(scheme['type']), str(scheme['scheme']), str(scheme['in'])]
                .filter(Boolean)
                .join(' ')
            : '';
          return detail ? `${name} (${detail})` : name;
        })
      : [],
  );
}

/** The operations of a whole OpenAPI document, each opening on its own. */
export function OpenApiOverview({ context }: { context: ContractContext }) {
  const href = useHref();
  const root = context.root;
  const paths = isRecord(root) && isRecord(root['paths']) ? Object.entries(root['paths']) : [];
  const info = isRecord(root) && isRecord(root['info']) ? root['info'] : {};
  const description = str(info['description']);
  return (
    <section className="card" aria-labelledby="ct-operations">
      {description && <MarkdownText text={description} />}
      <h2 id="ct-operations">Operations</h2>
      <ul className="ct-operation-list">
        {paths.flatMap(([path, item]) =>
          isRecord(item)
            ? METHODS.filter((method) => isRecord(item[method])).map((method) => {
                const operation = item[method] as Record<string, unknown>;
                const operationId = str(operation['operationId']);
                return (
                  <li key={`${method} ${path}`}>
                    <a
                      href={href(['contract', context.documentId], {
                        ...(operationId ? { op: operationId } : { method, path }),
                        from: window.location.hash.replace(/^#/, ''),
                      })}
                    >
                      <span className={`ct-method ct-method-${method}`}>
                        {method.toUpperCase()}
                      </span>{' '}
                      <code>{path}</code>
                    </a>{' '}
                    {str(operation['summary']) && (
                      <InlineMarkdown text={str(operation['summary']) ?? ''} />
                    )}
                  </li>
                );
              })
            : [],
        )}
      </ul>
    </section>
  );
}

export function isOperationPointer(pointer: string): boolean {
  const segments = pointer.split('/');
  return segments.length === 4 && segments[1] === 'paths' && METHODS.includes(segments[3] ?? '');
}
