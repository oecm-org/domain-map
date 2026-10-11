import { parsePointer } from '@domain-map/core';
import { useHref } from '../../components/links.tsx';
import { InlineMarkdown, MarkdownText } from './Markdown.tsx';
import { definitionName, internalRef, isRecord, looksLikeSchema, resolve } from './schema.ts';
import { ExampleList, SchemaView, YamlBlock, type ContractContext } from './SchemaView.tsx';

const str = (value: unknown) => (typeof value === 'string' ? value : undefined);

function majorVersion(root: unknown): number {
  const version = isRecord(root) ? str(root['asyncapi']) : undefined;
  return Number(version?.split('.')[0] ?? 3);
}

/** Picks the view for a fragment of an AsyncAPI document by where it sits. */
export function AsyncApiTarget({
  context,
  pointer,
  value,
}: {
  context: ContractContext;
  pointer: string;
  value: unknown;
}) {
  const segments = parsePointer(pointer) ?? [];
  const [first, second, third, fourth] = segments;
  if (first === 'operations' && segments.length === 2) {
    return <Operation context={context} name={second ?? ''} operation={value} />;
  }
  if (first === 'channels' && segments.length === 2) {
    return <Channel context={context} name={second ?? ''} channel={value} />;
  }
  if (first === 'channels' && third === 'messages' && segments.length === 4) {
    return <Message context={context} name={fourth ?? ''} message={value} level={2} />;
  }
  if (
    first === 'channels' &&
    (third === 'publish' || third === 'subscribe') &&
    segments.length === 3
  ) {
    return (
      <LegacyOperation context={context} channel={second ?? ''} action={third} operation={value} />
    );
  }
  if (first === 'components' && second === 'messages' && segments.length === 3) {
    return <Message context={context} name={third ?? ''} message={value} level={2} />;
  }
  if (looksLikeSchema(value)) {
    return (
      <section className="card" aria-label="Schema">
        <SchemaView context={context} schema={value} />
      </section>
    );
  }
  return (
    <section className="card" aria-label="Fragment">
      <YamlBlock value={value} />
    </section>
  );
}

/** An AsyncAPI 3 operation: what the application does, on which channel, with which messages. */
function Operation({
  context,
  name,
  operation,
}: {
  context: ContractContext;
  name: string;
  operation: unknown;
}) {
  if (!isRecord(operation)) return null;
  const action = str(operation['action']);
  const channelRef = internalRef(operation['channel']);
  const channel = resolve(context.root, operation['channel']).value;
  const address = isRecord(channel) ? str(channel['address']) : undefined;
  const messages = Array.isArray(operation['messages']) ? operation['messages'] : [];
  return (
    <>
      <section className="card" aria-label="Operation">
        <p className="ct-endpoint">
          <span className={`ct-action ct-action-${action ?? 'unknown'}`}>
            {action === 'send' ? 'Sends' : action === 'receive' ? 'Receives' : (action ?? 'Uses')}
          </span>{' '}
          {action === 'send' ? 'to' : action === 'receive' ? 'from' : 'on'} channel{' '}
          {channelRef ? (
            <ChannelName context={context} pointer={channelRef} />
          ) : (
            <code>{name}</code>
          )}
          {address && (
            <>
              {' '}
              at <code className="ct-address">{address}</code>
            </>
          )}
        </p>
        <Texts value={operation} />
      </section>
      {messages.length > 0 && (
        <section className="card" aria-labelledby="ct-messages">
          <h2 id="ct-messages">{messages.length === 1 ? 'Message' : 'Messages'}</h2>
          {messages.map((reference, index) => {
            const pointer = internalRef(reference);
            const resolved = resolve(context.root, reference).value;
            return (
              <Message
                key={pointer ?? index}
                context={context}
                name={pointer ? definitionName(pointer) : `message ${index + 1}`}
                message={resolved}
                level={3}
              />
            );
          })}
        </section>
      )}
    </>
  );
}

/** An AsyncAPI 2 publish or subscribe operation, which is seen from the other side. */
function LegacyOperation({
  context,
  channel,
  action,
  operation,
}: {
  context: ContractContext;
  channel: string;
  action: 'publish' | 'subscribe';
  operation: unknown;
}) {
  if (!isRecord(operation)) return null;
  const message = resolve(context.root, operation['message']).value;
  const options =
    isRecord(message) && Array.isArray(message['oneOf']) ? message['oneOf'] : [message];
  return (
    <>
      <section className="card" aria-label="Operation">
        <p className="ct-endpoint">
          <span className={`ct-action ct-action-${action}`}>{action}</span> on channel{' '}
          <code className="ct-address">{channel}</code>
        </p>
        <p className="muted">
          {action === 'publish'
            ? 'In AsyncAPI 2, others publish these messages and the described application receives them.'
            : 'In AsyncAPI 2, the described application sends these messages and others subscribe to them.'}
        </p>
        <Texts value={operation} />
      </section>
      <section className="card" aria-labelledby="ct-messages">
        <h2 id="ct-messages">{options.length === 1 ? 'Message' : 'Messages'}</h2>
        {options.map((option, index) => {
          const pointer = internalRef(option);
          const resolved = resolve(context.root, option).value;
          const name = isRecord(resolved)
            ? (str(resolved['name']) ?? str(resolved['title']))
            : undefined;
          return (
            <Message
              key={index}
              context={context}
              name={name ?? (pointer ? definitionName(pointer) : `message ${index + 1}`)}
              message={resolved}
              level={3}
            />
          );
        })}
      </section>
    </>
  );
}

function Channel({
  context,
  name,
  channel,
}: {
  context: ContractContext;
  name: string;
  channel: unknown;
}) {
  if (!isRecord(channel)) return null;
  const v3 = majorVersion(context.root) >= 3;
  const address = v3 ? str(channel['address']) : name;
  const messages = v3 && isRecord(channel['messages']) ? Object.entries(channel['messages']) : [];
  return (
    <>
      <section className="card" aria-label="Channel">
        {address && (
          <p className="ct-endpoint">
            Address <code className="ct-address">{address}</code>
          </p>
        )}
        <Texts value={channel} />
      </section>
      {messages.length > 0 && (
        <section className="card" aria-labelledby="ct-messages">
          <h2 id="ct-messages">Messages</h2>
          {messages.map(([key, reference]) => (
            <Message
              key={key}
              context={context}
              name={key}
              message={resolve(context.root, reference).value}
              level={3}
            />
          ))}
        </section>
      )}
    </>
  );
}

/** A message: its payload and headers as schema trees, and its examples. */
function Message({
  context,
  name,
  message,
  level,
}: {
  context: ContractContext;
  name: string;
  message: unknown;
  level: 2 | 3;
}) {
  const resolved = resolve(context.root, message).value;
  if (!isRecord(resolved)) return null;
  // A message opened on its own is named by the page heading; inside an operation or a
  // channel, each message gets its own heading.
  const Sub = level === 2 ? 'h2' : 'h4';
  const title = str(resolved['title']) ?? str(resolved['name']) ?? name;
  const contentType = str(resolved['contentType']);
  const correlation = resolve(context.root, resolved['correlationId']).value;
  const location = isRecord(correlation) ? str(correlation['location']) : undefined;
  const examples = Array.isArray(resolved['examples'])
    ? resolved['examples'].map((example, index) => {
        const item = isRecord(example) ? example : {};
        const exampleName = str(item['name']) ?? `${index + 1}`;
        const summary = str(item['summary']);
        return {
          name: exampleName,
          value: 'payload' in item ? item['payload'] : item,
          ...(summary ? { summary } : {}),
        };
      })
    : [];
  const Container = level === 2 ? 'section' : 'div';
  return (
    <Container
      className={level === 2 ? 'card ct-message' : 'ct-message'}
      role={level === 2 ? undefined : 'group'}
      aria-label={`Message ${title}`}
    >
      {level === 3 && <h3>{title}</h3>}
      <Texts value={resolved} />
      {contentType && (
        <p>
          Content type <code>{contentType}</code>
        </p>
      )}
      {location && (
        <p>
          Correlated by <code>{location}</code>
        </p>
      )}
      {resolved['headers'] !== undefined && (
        <>
          <Sub>Headers</Sub>
          <SchemaView context={context} schema={resolved['headers']} />
        </>
      )}
      {resolved['payload'] !== undefined && (
        <>
          <Sub>Payload</Sub>
          <SchemaView context={context} schema={resolved['payload']} />
        </>
      )}
      <ExampleList examples={examples} />
    </Container>
  );
}

function ChannelName({ context, pointer }: { context: ContractContext; pointer: string }) {
  const href = useHref();
  return (
    <a
      href={href(['contract', context.documentId], {
        channel: definitionName(pointer),
        from: window.location.hash.replace(/^#/, ''),
      })}
    >
      <code>{definitionName(pointer)}</code>
    </a>
  );
}

function Texts({ value }: { value: Record<string, unknown> }) {
  const summary = str(value['summary']);
  const description = str(value['description']);
  return (
    <>
      {summary && (
        <p className="lead">
          <InlineMarkdown text={summary} />
        </p>
      )}
      {description && <MarkdownText text={description} />}
    </>
  );
}

/** The channels and operations of a whole AsyncAPI document, each opening on its own. */
export function AsyncApiOverview({ context }: { context: ContractContext }) {
  const href = useHref();
  const root = isRecord(context.root) ? context.root : {};
  const info = isRecord(root['info']) ? root['info'] : {};
  const description = str(info['description']);
  const operations = isRecord(root['operations']) ? Object.entries(root['operations']) : [];
  const channels = isRecord(root['channels']) ? Object.entries(root['channels']) : [];
  const from = window.location.hash.replace(/^#/, '');
  return (
    <section className="card" aria-labelledby="ct-channels">
      {description && <MarkdownText text={description} />}
      {operations.length > 0 && (
        <>
          <h2>Operations</h2>
          <ul className="ct-operation-list">
            {operations.map(([key, operation]) => (
              <li key={key}>
                <a href={href(['contract', context.documentId], { op: key, from })}>
                  <code>{key}</code>
                </a>{' '}
                {isRecord(operation) && str(operation['action'])}
              </li>
            ))}
          </ul>
        </>
      )}
      <h2 id="ct-channels">Channels</h2>
      <ul className="ct-operation-list">
        {channels.map(([key, channel]) => (
          <li key={key}>
            <a href={href(['contract', context.documentId], { channel: key, from })}>
              <code>{key}</code>
            </a>{' '}
            {isRecord(channel) && str(channel['address']) && (
              <span className="muted">at {str(channel['address'])}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
