import type { ReactNode } from 'react';
import type { ContractRendererProps } from '../renderer.ts';
import { AsyncApiOverview, AsyncApiTarget } from './AsyncApi.tsx';
import { MarkdownText } from './Markdown.tsx';
import { isOperationPointer, OpenApiOperation, OpenApiOverview } from './OpenApi.tsx';
import { ProtobufView } from './Protobuf.tsx';
import { internalRef, looksLikeSchema } from './schema.ts';
import { DefinitionLink, SchemaView, YamlBlock, type ContractContext } from './SchemaView.tsx';
import './structured.css';

const KINDS: Record<string, string> = {
  schemas: 'schema',
  parameters: 'parameter',
  responses: 'response',
  requestBodies: 'request body',
  headers: 'header',
  messages: 'message',
  channels: 'channel',
  operations: 'operation',
  securitySchemes: 'security scheme',
  correlationIds: 'correlation ID',
  examples: 'example',
};

/**
 * Shows the operation, message, channel or schema a target names as structured text:
 * parameters, bodies, responses, payloads and the fields of every definition they use,
 * with references followed in place.
 */
export function StructuredContract({
  document,
  inspected,
  target,
  located,
  references,
}: ContractRendererProps) {
  const context: ContractContext = { documentId: document.id, root: inspected.value };
  let main: ReactNode;
  let wholeShown = false;

  if (inspected.value === undefined) {
    if (document.format === 'protobuf') {
      main = <ProtobufView source={document.content} focus={target.label} />;
    } else if (document.format === 'markdown') {
      wholeShown = true;
      main = (
        <section className="card ct-markdown" aria-label="Document">
          <MarkdownText text={document.content} />
        </section>
      );
    }
    main ??= (
      <section className="card" aria-label="Document">
        <pre className="source">{document.content}</pre>
      </section>
    );
    wholeShown ||= document.format !== 'protobuf';
  } else if (!located || located.pointer === '') {
    main =
      document.format === 'openapi' ? (
        <OpenApiOverview context={context} />
      ) : document.format === 'asyncapi' ? (
        <AsyncApiOverview context={context} />
      ) : (
        <section className="card" aria-label="Document">
          <YamlBlock value={inspected.value} />
        </section>
      );
  } else if (document.format === 'openapi' && isOperationPointer(located.pointer)) {
    main = (
      <OpenApiOperation context={context} pointer={located.pointer} operation={located.value} />
    );
  } else if (document.format === 'asyncapi') {
    main = <AsyncApiTarget context={context} pointer={located.pointer} value={located.value} />;
  } else if (looksLikeSchema(located.value)) {
    main = (
      <section className="card" aria-label="Schema">
        <SchemaView context={context} schema={located.value} />
      </section>
    );
  } else {
    main = (
      <section className="card" aria-label="Fragment">
        <YamlBlock value={located.value} />
      </section>
    );
  }

  // Definitions that only point on to another one are passed through, not listed.
  const uses =
    located && located.pointer !== ''
      ? references.filter((reference) => internalRef(reference.value) === undefined)
      : [];

  return (
    <div className="ct-contract">
      {uses.length > 0 && (
        <p className="ct-uses">
          <span className="muted">Uses</span>
          {uses.map((reference) => {
            const segments = reference.pointer.split('/');
            const kind = KINDS[segments.at(-2) ?? ''];
            return (
              <span key={reference.pointer} className="ct-use">
                <DefinitionLink context={context} pointer={reference.pointer} />
                {kind && <span className="muted"> {kind}</span>}
              </span>
            );
          })}
        </p>
      )}
      {main}
      {!wholeShown && (
        <details className="card">
          <summary>Whole document</summary>
          <pre className="source">{document.content}</pre>
        </details>
      )}
    </div>
  );
}
