// Contract logic that works on any model: the operations each document defines, who uses
// them, the calls without a contract, and every field of every payload.
import {
  flattenSteps,
  inspectDocument,
  referenceClosure,
  type DatasetModel,
  type DocTarget,
  type Document,
  type Interaction,
} from '@domain-map/core';
import { parseMarkdown, type Inline } from './markdown.ts';
import { findType, isScalar, parseProto, type ProtoFile, type ProtoMessage } from './proto.ts';
import {
  definitionName,
  isRecord,
  resolve,
  schemaField,
  schemaFields,
  typeSummary,
  walkFields,
  type Field,
} from './schemas.ts';

export type { Field } from './schemas.ts';

/** How an operation is used: a request that is answered, a message, or a file. */
export type OperationKind = 'http' | 'rpc' | 'send' | 'receive' | 'file';

/** What goes over the wire in one direction: a request, a response, a message or a file. */
export interface Payload {
  /** "Request body", "Response 201", "Message", "Headers", "Parameters", "Columns" */
  label: string;
  role: 'parameters' | 'request' | 'response' | 'message' | 'headers' | 'file';
  status?: string;
  description?: string;
  mediaType?: string;
  /** What the payload is, such as "TopUpRequest" or "array of Wallet"; empty without a body. */
  type: string;
  fields: Field[];
  /** Names of the definitions the payload uses, directly or inside another definition. */
  reaches: string[];
  /** Examples given in the document, as data. */
  examples?: { name?: string; summary?: string; value: unknown }[];
}

/** One way a component uses an operation, from one interaction in the dataset. */
export interface Use {
  interactionId: string;
  name: string;
  protocol: string;
  /** The component that uses the contract: the caller, the sender or the receiver. */
  user: string;
  /** The other side: the component that serves the operation, or the channel. */
  other: string;
  role: 'calls' | 'sends' | 'receives' | 'reads';
  flows: string[];
}

export interface Operation {
  /** Unique in the dataset, such as "public-api-openapi/startTopUp". */
  key: string;
  documentId: string;
  kind: OperationKind;
  /** The name a developer knows it by: operationId, procedure or operation key. */
  name: string;
  /** A short verb for a badge: GET, POST, RPC, SEND, RECEIVE or FILE. */
  verb: string;
  /** Where it lives: the path, the full procedure name, the channel address or the file. */
  address: string;
  summary?: string;
  description?: string;
  payloads: Payload[];
  uses: Use[];
  /** Components that serve it; for messages, the channel. */
  providers: string[];
  flows: string[];
  /** JSON Pointer of the operation in the document, for structured formats. */
  pointer?: string;
  /** For matching documentation targets. */
  match: {
    operationId?: string;
    method?: string;
    path?: string;
    channel?: string;
    messages?: string[];
    procedure?: string;
  };
}

/** A named definition in a document, such as a schema, a message or a protobuf message. */
export interface Definition {
  name: string;
  kind: 'schema' | 'message' | 'protobuf message' | 'enum';
  description?: string;
  type: string;
  fields: Field[];
  values?: string[];
  /** Operations whose payloads use it, directly or inside another definition. */
  usedBy: string[];
}

export interface ContractDocument {
  id: string;
  name: string;
  format: Document['format'];
  /** Such as "OpenAPI 3.1.0" or "Protocol Buffers". */
  formatLabel: string;
  version?: string;
  description?: string;
  /** Where the document comes from, such as "wallet-platform at 7c1e5aa". */
  source?: string;
  /** Components that list the document as their documentation. */
  documentedOn: string[];
  /** Components that serve its operations. */
  providers: string[];
  operations: string[];
  definitions: Definition[];
  content: string;
}

/** A call or message between components that no contract describes. */
export interface UncoveredCall {
  interactionId: string;
  name: string;
  from: string;
  to: string;
  protocol: string;
  flows: string[];
  /** Why there is no contract, in words. */
  reason: string;
}

/** One place a field occurs: in which payload of which operation, and at which path. */
export interface FieldOccurrence {
  operationKey: string;
  payloadIndex: number;
  path: string[];
  field: Field;
}

export interface Catalog {
  documents: ContractDocument[];
  operations: Map<string, Operation>;
  uncovered: UncoveredCall[];
  /** Interactions with a data store; data structures describe them, not contracts. */
  dataAccess: string[];
  /** Field occurrences by normalized field name, so wallet_id and walletId meet. */
  fields: Map<string, FieldOccurrence[]>;
}

/** Where the fields of a payload start: inside the items when the payload is a list. */
export function payloadRoot(payload: Pick<Payload, 'type'>): string[] {
  return payload.type.startsWith('array of') ? ['[]'] : [];
}

/** Field names compared without case, underscores or dashes. */
export function fieldKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace', 'query'];

const FORMAT_NAMES: Record<string, string> = {
  openapi: 'OpenAPI',
  asyncapi: 'AsyncAPI',
  protobuf: 'Protocol Buffers',
  markdown: 'Markdown',
  'json-schema': 'JSON Schema',
  avro: 'Avro',
};

export function buildCatalog(model: DatasetModel): Catalog {
  const flowsOf = interactionFlows(model);
  const documents: ContractDocument[] = [];
  const operations = new Map<string, Operation>();

  for (const document of model.documents.values()) {
    const read = readDocument(document);
    for (const operation of read.operations) operations.set(operation.key, operation);
    const documentedOn = [...model.components.values()]
      .filter((component) =>
        component.documentation?.some((target) => target.documentId === document.id),
      )
      .map((component) => component.id);
    const contract: ContractDocument = {
      id: document.id,
      name: document.name,
      format: document.format,
      formatLabel: [FORMAT_NAMES[document.format] ?? document.format, document.formatVersion]
        .filter(Boolean)
        .join(' '),
      documentedOn,
      providers: [],
      operations: read.operations.map((operation) => operation.key),
      definitions: read.definitions,
      content: document.content,
    };
    if (document.documentVersion) contract.version = document.documentVersion;
    if (read.description) contract.description = read.description;
    const source = sourceText(model, document.sourceId);
    if (source) contract.source = source;
    documents.push(contract);
  }

  const uncovered: UncoveredCall[] = [];
  const dataAccess: string[] = [];
  const stores = new Set([...model.dataStores.values()].map((store) => store.componentId));
  for (const interaction of model.interactions.values()) {
    const flows = flowsOf.get(interaction.id) ?? [];
    const uncover = (reason: string) =>
      uncovered.push({
        interactionId: interaction.id,
        name: interaction.name ?? interaction.id,
        from: interaction.sourceId,
        to: interaction.targetId,
        protocol: interaction.protocol,
        flows,
        reason,
      });
    if (!interaction.targets || interaction.targets.length === 0) {
      const dataAccessOnly =
        (interaction.dataAccess?.length ?? 0) > 0 ||
        stores.has(interaction.targetId) ||
        model.components.get(interaction.targetId)?.kind === 'data-store';
      if (dataAccessOnly) dataAccess.push(interaction.id);
      else uncover(uncoveredReason(model, interaction));
      continue;
    }
    let matchedAny = false;
    for (const target of interaction.targets) {
      const document = documents.find((item) => item.id === target.documentId);
      if (!document) continue;
      const matched = matchTarget(
        document.operations.flatMap((key) => operations.get(key) ?? []),
        document.format,
        target,
        fromChannel(model, interaction, document.id) ? 'receive' : 'send',
      );
      for (const operation of matched) {
        operation.uses.push(useOf(interaction, operation.kind, flows));
      }
      if (matched.length > 0) matchedAny = true;
    }
    // Targets that name no operation leave the call without a contract, and say so.
    if (!matchedAny) {
      const names = [
        ...new Set(
          interaction.targets.map(
            (target) =>
              documents.find((item) => item.id === target.documentId)?.name ?? target.documentId,
          ),
        ),
      ];
      uncover(`It points at ${names.join(' and ')}, but at none of its operations.`);
    }
  }

  // Who serves an operation: the other side of every use, or, while nothing uses it, the
  // components that document it.
  for (const document of documents) {
    const providers = new Set<string>();
    for (const key of document.operations) {
      const operation = operations.get(key);
      if (!operation) continue;
      const served = new Set(operation.uses.map((use) => use.other));
      if (served.size === 0) {
        for (const id of document.documentedOn) {
          const target = model.components
            .get(id)
            ?.documentation?.find((item) => item.documentId === document.id);
          if (!target?.channel || target.channel === operation.match.channel) served.add(id);
        }
      }
      operation.providers = [...served];
      operation.flows = [...new Set(operation.uses.flatMap((use) => use.flows))];
      for (const id of served) providers.add(id);
    }
    document.providers = [...providers];
    for (const definition of document.definitions) {
      definition.usedBy = document.operations.filter((key) =>
        usesDefinition(operations.get(key), definition.name),
      );
    }
  }

  const fields = new Map<string, FieldOccurrence[]>();
  for (const operation of operations.values()) {
    operation.payloads.forEach((payload, payloadIndex) =>
      walkFields(
        payload.fields,
        (field, path) => {
          const key = fieldKey(field.name);
          if (!key) return;
          const list = fields.get(key) ?? [];
          list.push({ operationKey: operation.key, payloadIndex, path, field });
          fields.set(key, list);
        },
        payloadRoot(payload),
      ),
    );
  }

  return { documents, operations, uncovered, dataAccess, fields };
}

function useOf(interaction: Interaction, kind: OperationKind, flows: string[]): Use {
  const base = {
    interactionId: interaction.id,
    name: interaction.name ?? interaction.id,
    protocol: interaction.protocol,
    flows,
  };
  switch (kind) {
    case 'receive':
      return {
        ...base,
        user: interaction.targetId,
        other: interaction.sourceId,
        role: 'receives',
      };
    case 'send':
      return { ...base, user: interaction.sourceId, other: interaction.targetId, role: 'sends' };
    case 'file':
      return { ...base, user: interaction.sourceId, other: interaction.targetId, role: 'reads' };
    default:
      return { ...base, user: interaction.sourceId, other: interaction.targetId, role: 'calls' };
  }
}

const CHANNEL_KINDS = new Set(['channel', 'broker']);

/**
 * Whether the interaction delivers messages from a channel to a consumer: its source is a
 * channel, or documents the document as one.
 */
function fromChannel(model: DatasetModel, interaction: Interaction, documentId?: string): boolean {
  const source = model.components.get(interaction.sourceId);
  if (!source) return false;
  if (CHANNEL_KINDS.has(source.kind)) return true;
  return (
    source.documentation?.some(
      (target) =>
        target.channel !== undefined &&
        (documentId === undefined || target.documentId === documentId),
    ) ?? false
  );
}

function uncoveredReason(model: DatasetModel, interaction: Interaction): string {
  // A message delivered by a channel falls under the channel's contract, not the consumer's.
  const id = fromChannel(model, interaction) ? interaction.sourceId : interaction.targetId;
  const subject = model.components.get(id);
  const name = subject?.name ?? id;
  if (subject?.kind === 'unknown') return `Nobody has identified ${name} yet.`;
  if (!subject?.documentation || subject.documentation.length === 0)
    return `${name} has no documented contract.`;
  return `${name} has contracts, but this call does not point at one of their operations.`;
}

/** The operations a documentation target names; a whole Markdown document is one. */
export function matchTarget(
  operations: readonly Operation[],
  format: Document['format'],
  target: DocTarget,
  /** For a channel: whether the interaction sends to it or receives from it. */
  prefer: 'send' | 'receive' = 'send',
): Operation[] {
  if (target.operationId !== undefined)
    return operations.filter((operation) => operation.match.operationId === target.operationId);
  if (target.method !== undefined && target.path !== undefined)
    return operations.filter(
      (operation) =>
        operation.match.method === target.method && operation.match.path === target.path,
    );
  if (target.channel !== undefined) {
    const onChannel = operations.filter(
      (operation) =>
        operation.match.channel === target.channel &&
        (target.message === undefined || operation.match.messages?.includes(target.message)),
    );
    // A message sent to a channel uses its send operation; one taken from it, its receive one.
    const preferred = onChannel.filter((operation) => operation.kind === prefer);
    return preferred.length > 0 ? preferred : onChannel;
  }
  if (target.pointer !== undefined)
    return operations.filter(
      (operation) =>
        operation.pointer !== undefined &&
        (target.pointer === operation.pointer ||
          target.pointer?.startsWith(`${operation.pointer}/`)),
    );
  if (format === 'protobuf' && target.label !== undefined)
    return operations.filter(
      (operation) =>
        operation.name === target.label ||
        operation.match.procedure === target.label ||
        operation.address === target.label,
    );
  if (format === 'markdown') return operations.filter((operation) => operation.kind === 'file');
  return [];
}

/** The flows each interaction takes part in, in dataset order. */
function interactionFlows(model: DatasetModel): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const flow of model.flows.values()) {
    for (const { step } of flattenSteps(flow.steps)) {
      if (step.type !== 'interaction') continue;
      const list = result.get(step.interactionId) ?? [];
      if (!list.includes(flow.id)) list.push(flow.id);
      result.set(step.interactionId, list);
    }
  }
  return result;
}

function sourceText(model: DatasetModel, sourceId: string | undefined): string | undefined {
  const source = model.dataset.sources?.find((item) => item.id === sourceId);
  if (!source) return undefined;
  if (source.repositoryId) {
    const name = model.repositories.get(source.repositoryId)?.name ?? source.repositoryId;
    return source.commit ? `${name} at ${source.commit}` : name;
  }
  return source.description ?? source.id;
}

function usesDefinition(operation: Operation | undefined, name: string): boolean {
  return operation?.payloads.some((payload) => payload.reaches.includes(name)) ?? false;
}

const DEFINITION_POINTER = /^\/components\/(schemas|messages)\/[^/]+$/;

/** The named definitions a schema reaches through references, by name. */
function reachedDefinitions(root: unknown, schema: unknown): string[] {
  if (schema === undefined) return [];
  return [
    ...new Set(
      referenceClosure(root, schema)
        .map((reference) => reference.pointer)
        .filter((pointer) => DEFINITION_POINTER.test(pointer))
        .map(definitionName),
    ),
  ];
}

interface ReadDocument {
  description?: string;
  operations: Operation[];
  definitions: Definition[];
}

/** The operations and definitions of one document, in its own order. */
export function readDocument(document: Document): ReadDocument {
  switch (document.format) {
    case 'openapi':
    case 'asyncapi': {
      const inspected = inspectDocument(document);
      if (!isRecord(inspected.value)) return { operations: [], definitions: [] };
      return document.format === 'openapi'
        ? readOpenApi(document, inspected.value)
        : readAsyncApi(document, inspected.value);
    }
    case 'protobuf':
      return readProtobuf(document);
    case 'markdown':
      return readMarkdown(document);
    default:
      return { operations: [], definitions: [] };
  }
}

const str = (value: unknown) => (typeof value === 'string' ? value : undefined);

function infoDescription(root: Record<string, unknown>): string | undefined {
  return isRecord(root['info']) ? str(root['info']['description']) : undefined;
}

function operationBase(
  document: Document,
  name: string,
  kind: OperationKind,
  verb: string,
  address: string,
): Operation {
  return {
    key: `${document.id}/${name}`,
    documentId: document.id,
    kind,
    name,
    verb,
    address,
    payloads: [],
    uses: [],
    providers: [],
    flows: [],
    match: {},
  };
}

function withText(operation: Operation, value: Record<string, unknown>) {
  const summary = str(value['summary']);
  const description = str(value['description']);
  if (summary) operation.summary = summary;
  if (description) operation.description = description;
}

function readOpenApi(document: Document, root: Record<string, unknown>): ReadDocument {
  const operations: Operation[] = [];
  // Paths and, in OpenAPI 3.1, webhooks hold operations the same way.
  for (const section of ['paths', 'webhooks'] as const) {
    const items = isRecord(root[section]) ? root[section] : {};
    for (const [place, rawItem] of Object.entries(items)) {
      const item = resolve(root, rawItem).value;
      if (!isRecord(item)) continue;
      for (const method of HTTP_METHODS) {
        const value = item[method];
        if (isRecord(value))
          operations.push(openApiOperation(document, root, section, place, method, item, value));
      }
    }
  }
  const definitions = schemaDefinitions(root);
  const description = infoDescription(root);
  return { operations, definitions, ...(description ? { description } : {}) };
}

function openApiOperation(
  document: Document,
  root: Record<string, unknown>,
  section: 'paths' | 'webhooks',
  place: string,
  method: string,
  item: Record<string, unknown>,
  value: Record<string, unknown>,
): Operation {
  const operationId = str(value['operationId']);
  const operation = operationBase(
    document,
    operationId ?? `${method} ${place}`,
    'http',
    method.toUpperCase(),
    section === 'paths' ? place : `webhook ${place}`,
  );
  withText(operation, value);
  operation.pointer = `/${section}/${place.replaceAll('~', '~0').replaceAll('/', '~1')}/${method}`;
  // Webhooks have no path a target could name; only their operationId.
  operation.match = {
    ...(section === 'paths' ? { method, path: place } : {}),
    ...(operationId ? { operationId } : {}),
  };

  // An operation's parameter replaces the path's parameter of the same name and place.
  const byPlace = new Map<string, { field: Field; schema: unknown }>();
  for (const raw of [
    ...(Array.isArray(item['parameters']) ? item['parameters'] : []),
    ...(Array.isArray(value['parameters']) ? value['parameters'] : []),
  ]) {
    const parameter = resolve(root, raw).value;
    if (!isRecord(parameter) || typeof parameter['name'] !== 'string') continue;
    const location = str(parameter['in']) ?? 'query';
    const field = schemaField(
      root,
      parameter['name'],
      parameter['schema'],
      parameter['required'] === true || location === 'path',
    );
    field.location = location;
    const description = str(parameter['description']);
    if (description) field.description = description;
    byPlace.set(`${location}:${parameter['name']}`, { field, schema: parameter['schema'] });
  }
  if (byPlace.size > 0)
    operation.payloads.push({
      label: 'Parameters',
      role: 'parameters',
      type: '',
      fields: [...byPlace.values()].map((entry) => entry.field),
      reaches: reachedDefinitions(
        root,
        [...byPlace.values()].map((entry) => entry.schema),
      ),
    });

  const body = resolve(root, value['requestBody']).value;
  if (isRecord(body)) {
    const media = firstMedia(body['content']);
    operation.payloads.push({
      label: 'Request body',
      role: 'request',
      type: media ? typeSummary(root, media.schema) : '',
      fields: media ? schemaFields(root, media.schema) : [],
      reaches: media ? reachedDefinitions(root, media.schema) : [],
      ...(media ? { mediaType: media.type } : {}),
      ...(str(body['description']) ? { description: str(body['description']) } : {}),
    });
  }

  const responses = isRecord(value['responses']) ? value['responses'] : {};
  for (const [status, raw] of Object.entries(responses)) {
    const response = resolve(root, raw).value;
    if (!isRecord(response)) continue;
    const media = firstMedia(response['content']);
    operation.payloads.push({
      label: `Response ${status}`,
      role: 'response',
      status,
      type: media ? typeSummary(root, media.schema) : '',
      fields: media ? schemaFields(root, media.schema) : [],
      reaches: media ? reachedDefinitions(root, media.schema) : [],
      ...(media ? { mediaType: media.type } : {}),
      ...(str(response['description']) ? { description: str(response['description']) } : {}),
    });
  }
  return operation;
}

function firstMedia(content: unknown): { type: string; schema: unknown } | undefined {
  if (!isRecord(content)) return undefined;
  const entries = Object.entries(content);
  const [type, media] =
    entries.find(([key]) => key.includes('json')) ?? entries[0] ?? ([] as unknown[]);
  if (typeof type !== 'string' || !isRecord(media)) return undefined;
  return { type, schema: media['schema'] };
}

function schemaDefinitions(root: Record<string, unknown>): Definition[] {
  const components = isRecord(root['components']) ? root['components'] : {};
  const schemas = isRecord(components['schemas']) ? components['schemas'] : {};
  return Object.entries(schemas).map(([name, schema]) => {
    const resolved = resolve(root, schema).value;
    const item = isRecord(resolved) ? resolved : {};
    const definition: Definition = {
      name,
      kind: 'schema',
      type: typeSummary(root, schema),
      fields: schemaFields(root, schema, [`/components/schemas/${name}`]),
      usedBy: [],
    };
    const description = str(item['description']);
    if (description) definition.description = description;
    if (Array.isArray(item['enum'])) definition.values = item['enum'].map(String);
    return definition;
  });
}

function readAsyncApi(document: Document, root: Record<string, unknown>): ReadDocument {
  const operations = String(root['asyncapi'] ?? '').startsWith('2.')
    ? asyncApi2Operations(document, root)
    : asyncApi3Operations(document, root);
  const components = isRecord(root['components']) ? root['components'] : {};
  const messageDefinitions: Definition[] = Object.entries(
    isRecord(components['messages']) ? components['messages'] : {},
  ).map(([name, raw]) => {
    const message = resolve(root, raw).value;
    const item = isRecord(message) ? message : {};
    const definition: Definition = {
      name,
      kind: 'message',
      type: 'message',
      fields: schemaFields(root, item['payload']),
      usedBy: [],
    };
    const summary = str(item['summary']);
    if (summary) definition.description = summary;
    return definition;
  });
  const description = infoDescription(root);
  return {
    operations,
    definitions: [...messageDefinitions, ...schemaDefinitions(root)],
    ...(description ? { description } : {}),
  };
}

function asyncApi3Operations(document: Document, root: Record<string, unknown>): Operation[] {
  const operations: Operation[] = [];
  const entries = isRecord(root['operations']) ? Object.entries(root['operations']) : [];
  for (const [key, raw] of entries) {
    const value = resolve(root, raw).value;
    if (!isRecord(value)) continue;
    const action = value['action'] === 'receive' ? 'receive' : 'send';
    const channelRef = resolve(root, value['channel']);
    const channel = isRecord(channelRef.value) ? channelRef.value : {};
    const channelKey = channelRef.refs[0]?.split('/')[2];
    const address = str(channel['address']) ?? channelKey ?? key;
    const operation = operationBase(document, key, action, action.toUpperCase(), address);
    withText(operation, value);
    operation.pointer = `/operations/${key}`;
    const messages = (Array.isArray(value['messages']) ? value['messages'] : []).map((item) =>
      resolve(root, item),
    );
    operation.match = {
      operationId: key,
      ...(channelKey ? { channel: channelKey } : {}),
      messages: messages.flatMap((message) => {
        const name = message.refs[0] ? definitionName(message.refs[0]) : undefined;
        return name ? [name] : [];
      }),
    };
    for (const message of messages) addMessage(operation, root, message);
    operations.push(operation);
  }
  return operations;
}

/**
 * AsyncAPI 2 describes operations from the application's side: on a publish operation others
 * publish and the application receives; on a subscribe operation the application sends.
 */
function asyncApi2Operations(document: Document, root: Record<string, unknown>): Operation[] {
  const operations: Operation[] = [];
  const channels = isRecord(root['channels']) ? root['channels'] : {};
  for (const [channelName, rawChannel] of Object.entries(channels)) {
    const channel = resolve(root, rawChannel).value;
    if (!isRecord(channel)) continue;
    for (const kind of ['publish', 'subscribe'] as const) {
      const value = channel[kind];
      if (!isRecord(value)) continue;
      const action = kind === 'publish' ? 'receive' : 'send';
      const operationId = str(value['operationId']);
      const operation = operationBase(
        document,
        operationId ?? `${channelName} ${kind}`,
        action,
        action.toUpperCase(),
        channelName,
      );
      withText(operation, value);
      operation.pointer = `/channels/${channelName.replaceAll('~', '~0').replaceAll('/', '~1')}/${kind}`;
      const rawMessage = value['message'];
      const list =
        isRecord(rawMessage) && Array.isArray(rawMessage['oneOf'])
          ? rawMessage['oneOf']
          : rawMessage === undefined
            ? []
            : [rawMessage];
      const messages = list.map((item) => resolve(root, item));
      operation.match = {
        channel: channelName,
        ...(operationId ? { operationId } : {}),
        messages: messages.flatMap((message, index) => {
          const ref = message.refs[0];
          const item = isRecord(message.value) ? message.value : {};
          const name =
            (ref ? definitionName(ref) : undefined) ??
            str(item['messageId']) ??
            str(item['name']) ??
            str(isRecord(list[index]) ? list[index]['name'] : undefined);
          return name ? [name] : [];
        }),
      };
      for (const message of messages) addMessage(operation, root, message);
      operations.push(operation);
    }
  }
  return operations;
}

/** A message of an AsyncAPI operation as its payload, with its headers and examples. */
function addMessage(
  operation: Operation,
  root: Record<string, unknown>,
  message: { value: unknown; refs: string[] },
) {
  if (!isRecord(message.value)) return;
  const name = message.refs.at(-1)
    ? definitionName(message.refs.at(-1) ?? '')
    : (str(message.value['name']) ?? 'Message');
  if (!operation.summary && str(message.value['summary']))
    operation.summary = str(message.value['summary']);
  const examples = Array.isArray(message.value['examples'])
    ? message.value['examples'].flatMap((example) =>
        isRecord(example) && 'payload' in example
          ? [
              {
                value: example['payload'],
                ...(str(example['name']) ? { name: str(example['name']) } : {}),
                ...(str(example['summary']) ? { summary: str(example['summary']) } : {}),
              },
            ]
          : [],
      )
    : [];
  operation.payloads.push({
    label: 'Message',
    role: 'message',
    type: name,
    fields: schemaFields(root, message.value['payload']),
    reaches: [
      ...new Set([
        ...message.refs.filter((ref) => DEFINITION_POINTER.test(ref)).map(definitionName),
        ...reachedDefinitions(root, message.value['payload']),
      ]),
    ],
    ...(examples.length > 0 ? { examples } : {}),
  });
  if (message.value['headers'] !== undefined)
    operation.payloads.push({
      label: 'Headers',
      role: 'headers',
      type: typeSummary(root, message.value['headers']),
      fields: schemaFields(root, message.value['headers']),
      reaches: reachedDefinitions(root, message.value['headers']),
    });
}

function readProtobuf(document: Document): ReadDocument {
  const file = parseProto(document.content);
  const operations: Operation[] = [];
  for (const service of file.services) {
    for (const rpc of service.rpcs) {
      const procedure = `${service.name}.${rpc.name}`;
      const operation = operationBase(
        document,
        rpc.name,
        'rpc',
        'RPC',
        `${file.package ? `${file.package}.` : ''}${service.name}/${rpc.name}`,
      );
      // Two services of a file may both have a procedure of the same name.
      operation.key = `${document.id}/${procedure}`;
      operation.match = { procedure };
      if (rpc.comment) operation.summary = rpc.comment;
      operation.payloads.push(
        protoPayload(file, 'Request', 'request', rpc.request, rpc.requestStream),
        protoPayload(file, 'Response', 'response', rpc.response, rpc.responseStream),
      );
      operations.push(operation);
    }
  }
  const definitions: Definition[] = [
    ...[...file.messages.values()].map((message): Definition => ({
      name: message.name,
      kind: 'protobuf message',
      type: 'message',
      fields: protoFields(file, message, [message.name]),
      usedBy: [],
      ...(message.comment ? { description: message.comment } : {}),
    })),
    ...[...file.enums.values()].map((item): Definition => ({
      name: item.name,
      kind: 'enum',
      type: 'enum',
      fields: [],
      values: item.values.map((value) => value.name),
      usedBy: [],
      ...(item.comment ? { description: item.comment } : {}),
    })),
  ];
  const description = file.services.find((service) => service.comment)?.comment;
  return { operations, definitions, ...(description ? { description } : {}) };
}

function protoPayload(
  file: ProtoFile,
  label: string,
  role: 'request' | 'response',
  typeName: string,
  stream: boolean,
): Payload {
  const type = findType(file, typeName);
  const fields = type && 'fields' in type ? protoFields(file, type, [type.name]) : [];
  const reaches = new Set(type ? [type.name] : []);
  walkFields(fields, (field) => {
    if (field.definition) reaches.add(field.definition);
  });
  return {
    label,
    role,
    type: stream ? `stream of ${typeName}` : typeName,
    fields,
    reaches: [...reaches],
  };
}

function protoFields(file: ProtoFile, message: ProtoMessage, seen: string[]): Field[] {
  return message.fields.map((item) => {
    const mapMatch = /^map<([\w.]+),([\w.]+)>$/.exec(item.type);
    const valueType = mapMatch ? (mapMatch[2] ?? item.type) : item.type;
    const repeated = item.label === 'repeated';
    const type = mapMatch
      ? `map of ${mapMatch[1]} to ${valueType}`
      : repeated
        ? `array of ${item.type}`
        : item.type;
    const field: Field = {
      name: item.name,
      type,
      constraints: [`field ${item.number}`, ...(item.label && !repeated ? [item.label] : [])],
      children: [],
    };
    if (item.comment) field.description = item.comment;
    if (!isScalar(valueType)) {
      const nested = findType(file, valueType, message.name);
      if (nested) {
        field.definition = nested.name;
        if ('fields' in nested) {
          if (seen.includes(nested.name)) field.recursive = true;
          else field.children = protoFields(file, nested, [...seen, nested.name]);
        } else {
          field.values = nested.values.map((value) => value.name);
        }
      }
    }
    return field;
  });
}

function plain(content: readonly Inline[]): string {
  return content
    .map((item) => ('text' in item ? item.text : plain(item.children)))
    .join('')
    .trim();
}

function readMarkdown(document: Document): ReadDocument {
  const blocks = parseMarkdown(document.content);
  const paragraphs = blocks.filter((block) => block.kind === 'paragraph');
  const firstCode = paragraphs
    .flatMap((block) => block.content)
    .find((item) => item.kind === 'code' && item.text.includes('.'));
  const operation = operationBase(
    document,
    document.name,
    'file',
    'FILE',
    firstCode && 'text' in firstCode ? firstCode.text : document.name,
  );
  operation.key = `${document.id}/file`;
  const [first, ...rest] = paragraphs;
  if (first) operation.summary = plain(first.content);
  if (rest.length > 0) operation.description = rest.map((block) => plain(block.content)).join(' ');
  // A table in the document describes the lines of the file, one row per column.
  for (const table of blocks.filter((block) => block.kind === 'table')) {
    operation.payloads.push({
      label: 'Columns',
      role: 'file',
      type: 'one line per record',
      reaches: [],
      fields: table.rows.map((row) => {
        const field: Field = {
          name: plain(row[0] ?? []),
          // A column of a text file holds text, whatever it means.
          type: 'string',
          constraints: ['column of the file'],
          children: [],
        };
        const description = row
          .slice(1)
          .map((cell) => plain(cell))
          .join(' · ');
        if (description) field.description = description;
        return field;
      }),
    });
  }
  return { operations: [operation], definitions: [] };
}
