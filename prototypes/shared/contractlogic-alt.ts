// Contract logic that works on any model: the operations of every document, who uses each
// one, the interactions no document describes, and every payload as a tree of fields that
// can be searched across documents.
import {
  flattenSteps,
  inspectDocument,
  joinPointer,
  resolvePointer,
  type DatasetModel,
  type DocTarget,
  type Document,
  type Interaction,
} from '@domain-map/core';
import { parseMarkdown, type Block, type Inline } from './contractmarkdown.ts';
import { findType, isScalar, parseProto, type ProtoFile } from './contractproto.ts';

export type OperationKind = 'http' | 'rpc' | 'send' | 'receive' | 'file';

/** One field of a payload, with the fields inside it. */
export interface Field {
  name: string;
  /** In words, for example "string (date-time)", "Money" or "array of Posting". */
  type: string;
  /** The named definition the type refers to, such as "Money". */
  definition?: string;
  required: boolean;
  description?: string;
  /** Limits such as "matches ^[A-Z]{3}$" or "at least 2 items". */
  constraints: string[];
  /** Allowed values. */
  values?: string[];
  /** A list of the type, such as an array or a repeated protobuf field. */
  repeated: boolean;
  children: Field[];
  /** The type contains itself; its fields are shown further up. */
  circular?: boolean;
  /** Where a parameter goes: path, query, header or cookie. */
  location?: string;
}

/** What travels one way: a request body, a response, a message or a line of a file. */
export interface Payload {
  role: 'request' | 'response' | 'message' | 'record';
  /** A heading for it, for example "Request body", "Message payload" or "Each line". */
  label: string;
  type: string;
  definition?: string;
  description?: string;
  mediaType?: string;
  required?: boolean;
  /** The payload is a list of the fields below, such as an array of wallets. */
  list: boolean;
  fields: Field[];
  /** Examples written in the document. */
  examples: { name?: string; summary?: string; value: unknown }[];
}

export interface Outcome {
  /** An HTTP status, or "returns" for a procedure. */
  status: string;
  description?: string;
  payload?: Payload;
}

export interface StepRef {
  flowId: string;
  flowName: string;
  stepId: string;
  /** The step's number in reading order, as the flow views count. */
  number: number;
  description?: string;
}

/** One known use of a contract: an interaction between two components. */
export interface Use {
  interactionId: string;
  name: string;
  from: string;
  to: string;
  /** The component that calls, sends, receives or downloads. */
  user: string;
  /** The component that offers the operation, or the channel that carries the message. */
  provider: string;
  protocol: string;
  pattern: Interaction['pattern'];
  description?: string;
  /** Environment names; empty means every environment. */
  environments: string[];
  steps: StepRef[];
}

export interface Operation {
  /** Unique across documents: "<document id>/<name>". */
  key: string;
  documentId: string;
  name: string;
  kind: OperationKind;
  method?: string;
  path?: string;
  channel?: string;
  address?: string;
  message?: string;
  service?: string;
  /** The summary, or the name when there is none. */
  title: string;
  summary?: string;
  description?: string;
  deprecated: boolean;
  /** Path, query and header parameters, and message headers. */
  parameters: Field[];
  request?: Payload;
  responses: Outcome[];
  /** Where it is in the document, as a JSON Pointer when the format has one. */
  pointer?: string;
  uses: Use[];
  /** Components that offer it, from its uses; the document's providers when nobody uses it. */
  providers: string[];
}

export interface Definition {
  /** "<document id>#<name>". */
  key: string;
  documentId: string;
  name: string;
  kind: 'schema' | 'message' | 'record';
  type: string;
  description?: string;
  list: boolean;
  fields: Field[];
  /** Keys of the operations whose payloads contain it. */
  usedBy: string[];
}

export type Family = 'HTTP API' | 'gRPC' | 'Events' | 'File format' | 'Other';

export interface ContractDocument {
  id: string;
  name: string;
  format: Document['format'];
  formatVersion?: string;
  version?: string;
  description?: string;
  family: Family;
  content: string;
  /** Components whose documentation links this document. */
  documentedOn: string[];
  /** Components that offer its operations, the most used first. */
  providers: string[];
  operations: Operation[];
  definitions: Definition[];
  /** The text of a Markdown document. */
  blocks?: Block[];
}

/** One place where a field occurs. */
export interface FieldUse {
  operationKey: string;
  documentId: string;
  /** The payload's label, or "Parameters". */
  place: string;
  /** Field names from the payload down to the field. */
  path: string[];
  /** Definitions passed on the way, such as ["TopUpRequest", "Money"]. */
  via: string[];
  field: Field;
}

/** Every field with the same name, whatever the spelling: walletId and wallet_id are one. */
export interface FieldName {
  key: string;
  names: string[];
  uses: FieldUse[];
  types: string[];
  documents: string[];
}

export interface Contracts {
  documents: ContractDocument[];
  operations: Map<string, Operation>;
  definitions: Map<string, Definition>;
  /** Interactions between components that no document describes; database access aside. */
  gaps: Use[];
  /** Operations that no interaction in the dataset uses. */
  unused: Operation[];
  /** Field names, the most used first. */
  fields: FieldName[];
  /** Operation keys each interaction uses. */
  byInteraction: Map<string, string[]>;
}

const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace', 'query'];
const CHANNEL_KINDS = new Set(['channel', 'broker']);

export function buildContracts(model: DatasetModel): Contracts {
  const steps = stepsByInteraction(model);
  const documents = [...model.documents.values()].map((document) => readDocument(document));
  const operations = new Map(
    documents.flatMap((document) => document.operations.map((op) => [op.key, op] as const)),
  );
  const byInteraction = new Map<string, string[]>();
  const gaps: Use[] = [];

  for (const interaction of model.interactions.values()) {
    const use = describeUse(model, interaction, steps.get(interaction.id) ?? []);
    if (!interaction.targets || interaction.targets.length === 0) {
      // Database access is described by the data structures, not by contracts.
      if (!interaction.dataAccess || interaction.dataAccess.length === 0) gaps.push(use);
      continue;
    }
    for (const target of interaction.targets) {
      const document = documents.find((item) => item.id === target.documentId);
      const operation = document && matchOperation(model, document, target, interaction);
      if (!operation) continue;
      operation.uses.push(use);
      const keys = byInteraction.get(interaction.id) ?? [];
      if (!keys.includes(operation.key)) keys.push(operation.key);
      byInteraction.set(interaction.id, keys);
    }
  }

  for (const document of documents) {
    document.documentedOn = [...model.components.values()]
      .filter((component) =>
        component.documentation?.some((link) => link.documentId === document.id),
      )
      .map((component) => component.id);
    const counts = new Map<string, number>();
    for (const operation of document.operations) {
      operation.providers = unique(operation.uses.map((use) => use.provider));
      for (const provider of operation.providers)
        counts.set(provider, (counts.get(provider) ?? 0) + 1);
    }
    document.providers = [...counts].sort((a, b) => b[1] - a[1]).map(([id]) => id);
    if (document.providers.length === 0) document.providers = [...document.documentedOn];
    for (const operation of document.operations) {
      if (operation.providers.length === 0) operation.providers = document.providers.slice(0, 1);
    }
  }

  const definitions = new Map(
    documents.flatMap((document) => document.definitions.map((item) => [item.key, item] as const)),
  );
  const fields = indexFields(documents, definitions);
  const unused = [...operations.values()].filter((operation) => operation.uses.length === 0);
  return { documents, operations, definitions, gaps, unused, fields, byInteraction };
}

function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}

function stepsByInteraction(model: DatasetModel): Map<string, StepRef[]> {
  const found = new Map<string, StepRef[]>();
  for (const flow of model.flows.values()) {
    flattenSteps(flow.steps).forEach(({ step }, index) => {
      // The answer travels the same interaction back; the request is the step that uses it.
      if (step.type !== 'interaction' || step.leg === 'response') return;
      const list = found.get(step.interactionId) ?? [];
      list.push({
        flowId: flow.id,
        flowName: flow.name,
        stepId: step.id,
        number: index + 1,
        ...(step.description ? { description: step.description } : {}),
      });
      found.set(step.interactionId, list);
    });
  }
  return found;
}

function describeUse(model: DatasetModel, interaction: Interaction, steps: StepRef[]): Use {
  const kindOf = (id: string) => model.components.get(id)?.kind ?? '';
  const channelIsSource = CHANNEL_KINDS.has(kindOf(interaction.sourceId));
  const provider = channelIsSource ? interaction.sourceId : interaction.targetId;
  const user = channelIsSource ? interaction.targetId : interaction.sourceId;
  return {
    interactionId: interaction.id,
    name: interaction.name ?? interaction.id,
    from: interaction.sourceId,
    to: interaction.targetId,
    user,
    provider,
    protocol: interaction.protocol,
    pattern: interaction.pattern,
    ...(interaction.description ? { description: interaction.description } : {}),
    environments: (interaction.environmentIds ?? []).map(
      (id) => model.environments.get(id)?.name ?? id,
    ),
    steps,
  };
}

/** The operation a documentation target points at. */
function matchOperation(
  model: DatasetModel,
  document: ContractDocument,
  target: DocTarget,
  interaction: Interaction,
): Operation | undefined {
  const ops = document.operations;
  if (target.operationId !== undefined) return ops.find((op) => op.name === target.operationId);
  if (target.method !== undefined && target.path !== undefined)
    return ops.find((op) => op.method === target.method && op.path === target.path);
  if (target.channel !== undefined) {
    const onChannel = ops.filter(
      (op) =>
        op.channel === target.channel &&
        (target.message === undefined || op.message === target.message),
    );
    // A producer sends to the channel; a consumer receives from it.
    const fromChannel = CHANNEL_KINDS.has(model.components.get(interaction.sourceId)?.kind ?? '');
    return onChannel.find((op) => op.kind === (fromChannel ? 'receive' : 'send')) ?? onChannel[0];
  }
  if (target.pointer !== undefined) {
    const pointer = target.pointer;
    return ops.find(
      (op) =>
        op.pointer !== undefined &&
        (pointer.startsWith(op.pointer) || op.pointer.startsWith(pointer)),
    );
  }
  if (target.label !== undefined) {
    const label = target.label;
    const byName = ops.find((op) => op.name === label || op.title === label);
    if (byName) return byName;
  }
  // The whole document: it is the operation when it describes only one.
  return ops.length === 1 ? ops[0] : undefined;
}

function familyOf(format: Document['format']): Family {
  switch (format) {
    case 'openapi':
      return 'HTTP API';
    case 'protobuf':
      return 'gRPC';
    case 'asyncapi':
      return 'Events';
    case 'markdown':
      return 'File format';
    default:
      return 'Other';
  }
}

function readDocument(document: Document): ContractDocument {
  const result: ContractDocument = {
    id: document.id,
    name: document.name,
    format: document.format,
    ...(document.formatVersion ? { formatVersion: document.formatVersion } : {}),
    ...(document.documentVersion ? { version: document.documentVersion } : {}),
    family: familyOf(document.format),
    content: document.content,
    documentedOn: [],
    providers: [],
    operations: [],
    definitions: [],
  };
  if (document.format === 'openapi' || document.format === 'asyncapi') {
    const root = inspectDocument(document).value;
    const info = isRecord(root) && isRecord(root['info']) ? root['info'] : {};
    const description = text(info['description']) ?? document.description;
    if (description) result.description = description;
    if (document.format === 'openapi') {
      result.operations = openApiOperations(document.id, root);
    } else {
      result.operations = asyncApiOperations(document.id, root);
    }
    result.definitions = schemaDefinitions(document.id, root);
  } else if (document.format === 'protobuf') {
    const file = parseProto(document.content);
    const comment = /^\s*\/\/\s*(.+)$/m.exec(document.content)?.[1];
    const description = file.services[0]?.comment ?? comment ?? document.description;
    if (description) result.description = description;
    result.operations = protoOperations(document.id, file);
    result.definitions = [...file.messages.values()].map((message) => ({
      key: `${document.id}#${message.name}`,
      documentId: document.id,
      name: message.name,
      kind: 'message' as const,
      type: message.name,
      ...(message.comment ? { description: message.comment } : {}),
      list: false,
      fields: protoFields(file, message.name, []),
      usedBy: [],
    }));
  } else if (document.format === 'markdown') {
    const blocks = parseMarkdown(document.content);
    result.blocks = blocks;
    const read = markdownOperation(document, blocks);
    if (read) {
      result.operations = [read.operation];
      result.definitions = [read.definition];
      if (read.operation.summary) result.description = read.operation.summary;
    }
  }
  return result;
}

function blankOperation(
  documentId: string,
  name: string,
  kind: OperationKind,
): Omit<Operation, 'title'> {
  return {
    key: `${documentId}/${name}`,
    documentId,
    name,
    kind,
    deprecated: false,
    parameters: [],
    responses: [],
    uses: [],
    providers: [],
  };
}

// OpenAPI

function openApiOperations(documentId: string, root: unknown): Operation[] {
  const operations: Operation[] = [];
  const paths = isRecord(root) && isRecord(root['paths']) ? root['paths'] : {};
  for (const [path, rawItem] of Object.entries(paths)) {
    const item = resolve(root, rawItem).value;
    if (!isRecord(item)) continue;
    for (const method of METHODS) {
      const op = item[method];
      if (!isRecord(op)) continue;
      const name = text(op['operationId']) ?? `${method.toUpperCase()} ${path}`;
      const summary = text(op['summary']);
      const description = text(op['description']);
      const operation: Operation = {
        ...blankOperation(documentId, name, 'http'),
        method,
        path,
        title: summary ?? name,
        ...(summary ? { summary } : {}),
        ...(description ? { description } : {}),
        deprecated: op['deprecated'] === true,
        pointer: joinPointer('', 'paths', path, method),
        parameters: openApiParameters(root, item['parameters'], op['parameters']),
      };
      const body = resolve(root, op['requestBody']).value;
      if (isRecord(body)) {
        const payload = contentPayload(root, body['content'], {
          role: 'request',
          label: 'Request body',
        });
        if (payload) {
          payload.required = body['required'] === true;
          const bodyDescription = text(body['description']);
          if (bodyDescription) payload.description = bodyDescription;
          operation.request = payload;
        }
      }
      const responses = isRecord(op['responses']) ? Object.entries(op['responses']) : [];
      operation.responses = responses.map(([status, raw]) => {
        const response = resolve(root, raw).value;
        const outcome: Outcome = { status };
        if (!isRecord(response)) return outcome;
        const responseDescription = text(response['description']);
        if (responseDescription) outcome.description = responseDescription;
        const payload = contentPayload(root, response['content'], {
          role: 'response',
          label: `${status} response`,
        });
        if (payload) outcome.payload = payload;
        return outcome;
      });
      operations.push(operation);
    }
  }
  return operations;
}

function openApiParameters(root: unknown, ...lists: unknown[]): Field[] {
  const merged = new Map<string, Field>();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const raw of list) {
      const parameter = resolve(root, raw).value;
      if (!isRecord(parameter) || typeof parameter['name'] !== 'string') continue;
      const location = text(parameter['in']) ?? 'query';
      const shape = describeSchema(root, parameter['schema'], []);
      const description = text(parameter['description']) ?? shape.description;
      merged.set(`${location}:${parameter['name']}`, {
        ...shape,
        ...(description ? { description } : {}),
        name: parameter['name'],
        required: parameter['required'] === true || location === 'path',
        location,
      });
    }
  }
  return [...merged.values()];
}

function contentPayload(
  root: unknown,
  content: unknown,
  base: Pick<Payload, 'role' | 'label'>,
): Payload | undefined {
  if (!isRecord(content)) return undefined;
  const [mediaType, media] = Object.entries(content)[0] ?? [];
  if (mediaType === undefined || !isRecord(media)) return undefined;
  const payload = schemaPayload(root, media['schema'], base);
  payload.mediaType = mediaType;
  if ('example' in media) payload.examples.push({ value: media['example'] });
  if (isRecord(media['examples'])) {
    for (const [name, raw] of Object.entries(media['examples'])) {
      const example = resolve(root, raw).value;
      if (!isRecord(example)) continue;
      const summary = text(example['summary']);
      payload.examples.push({ name, value: example['value'], ...(summary ? { summary } : {}) });
    }
  }
  return payload;
}

function schemaPayload(root: unknown, schema: unknown, base: Pick<Payload, 'role' | 'label'>) {
  const shape = describeSchema(root, schema, []);
  const payload: Payload = {
    ...base,
    type: shape.type,
    list: shape.repeated,
    fields: shape.children,
    examples: [],
  };
  if (shape.definition) payload.definition = shape.definition;
  if (shape.description) payload.description = shape.description;
  return payload;
}

// AsyncAPI 3

function asyncApiOperations(documentId: string, root: unknown): Operation[] {
  const operations: Operation[] = [];
  const declared = isRecord(root) && isRecord(root['operations']) ? root['operations'] : {};
  for (const [name, raw] of Object.entries(declared)) {
    const op = resolve(root, raw).value;
    if (!isRecord(op)) continue;
    const channelRef = internalRef(op['channel']);
    const channel = channelRef ? resolve(root, op['channel']).value : undefined;
    const messageRefs = Array.isArray(op['messages'])
      ? op['messages']
      : isRecord(channel) && isRecord(channel['messages'])
        ? Object.values(channel['messages'])
        : [];
    const firstRef = messageRefs[0];
    const { value: message, refs: messagePath } = resolve(root, firstRef);
    const messageName = internalRef(firstRef);
    // A message defined under components is a definition of its own.
    const component = messagePath.find((ref) => ref.startsWith('/components/messages/'));
    const summary =
      text(op['summary']) ?? (isRecord(message) ? text(message['summary']) : undefined);
    const description = text(op['description']);
    const address = isRecord(channel) ? text(channel['address']) : undefined;
    const operation: Operation = {
      ...blankOperation(documentId, name, op['action'] === 'receive' ? 'receive' : 'send'),
      title: summary ? summary.replace(/\.$/, '') : name,
      ...(summary ? { summary } : {}),
      ...(description ? { description } : {}),
      ...(channelRef ? { channel: definitionName(channelRef) } : {}),
      ...(address ? { address } : {}),
      ...(messageName ? { message: definitionName(messageName) } : {}),
      pointer: joinPointer('', 'operations', name),
    };
    if (isRecord(message)) {
      if (message['headers'] !== undefined) {
        operation.parameters = describeSchema(root, message['headers'], []).children.map(
          (field) => ({ ...field, location: 'header' }),
        );
      }
      const payload = schemaPayload(root, message['payload'], {
        role: 'message',
        label: 'Message payload',
      });
      if (component && !payload.definition) {
        payload.definition = definitionName(component);
        payload.type = payload.definition;
      }
      if (Array.isArray(message['examples'])) {
        for (const example of message['examples']) {
          if (!isRecord(example) || !('payload' in example)) continue;
          const exampleName = text(example['name']);
          const exampleSummary = text(example['summary']);
          payload.examples.push({
            value: example['payload'],
            ...(exampleName ? { name: exampleName } : {}),
            ...(exampleSummary ? { summary: exampleSummary } : {}),
          });
        }
      }
      operation.request = payload;
    }
    operations.push(operation);
  }
  return operations;
}

function schemaDefinitions(documentId: string, root: unknown): Definition[] {
  const components = isRecord(root) && isRecord(root['components']) ? root['components'] : {};
  const definitions: Definition[] = [];
  const schemas = isRecord(components['schemas']) ? components['schemas'] : {};
  for (const name of Object.keys(schemas)) {
    const shape = describeSchema(root, { $ref: `#/components/schemas/${name}` }, []);
    definitions.push({
      key: `${documentId}#${name}`,
      documentId,
      name,
      kind: 'schema',
      type: shape.type,
      ...(shape.description ? { description: shape.description } : {}),
      list: shape.repeated,
      fields: shape.children,
      usedBy: [],
    });
  }
  const messages = isRecord(components['messages']) ? components['messages'] : {};
  for (const [name, raw] of Object.entries(messages)) {
    const message = resolve(root, raw).value;
    if (!isRecord(message)) continue;
    const shape = describeSchema(root, message['payload'], []);
    const summary = text(message['summary']);
    definitions.push({
      key: `${documentId}#${name}`,
      documentId,
      name,
      kind: 'message',
      type: 'message',
      ...(summary ? { description: summary } : {}),
      list: shape.repeated,
      fields: shape.children,
      usedBy: [],
    });
  }
  return definitions;
}

// protobuf

function protoOperations(documentId: string, file: ProtoFile): Operation[] {
  return file.services.flatMap((service) =>
    service.rpcs.map((rpc) => {
      const qualified = file.package ? `${file.package}.${service.name}` : service.name;
      const operation: Operation = {
        ...blankOperation(documentId, rpc.name, 'rpc'),
        service: service.name,
        path: `${qualified}/${rpc.name}`,
        title: rpc.comment ? firstSentence(rpc.comment) : rpc.name,
        ...(rpc.comment ? { summary: rpc.comment } : {}),
        request: protoPayload(file, rpc.request, 'request', rpc.requestStream),
        responses: [
          {
            status: 'returns',
            payload: protoPayload(file, rpc.response, 'response', rpc.responseStream),
          },
        ],
      };
      return operation;
    }),
  );
}

function protoPayload(
  file: ProtoFile,
  type: string,
  role: 'request' | 'response',
  stream: boolean,
): Payload {
  const found = findType(file, type);
  const name = found?.name ?? type;
  return {
    role,
    label: `${role === 'request' ? 'Request' : 'Response'} message`,
    type: stream ? `stream of ${name}` : name,
    definition: name,
    ...(found?.comment ? { description: found.comment } : {}),
    list: stream,
    fields: protoFields(file, name, []),
    examples: [],
  };
}

const PROTO_SCALARS: Record<string, string> = {
  string: 'string',
  bytes: 'bytes',
  bool: 'boolean',
  double: 'number (double)',
  float: 'number (float)',
};

function protoFields(file: ProtoFile, messageName: string, trail: readonly string[]): Field[] {
  const message = file.messages.get(messageName);
  if (!message) return [];
  return message.fields.map((protoField) => {
    const repeated = protoField.label === 'repeated';
    const scalar = isScalar(protoField.type);
    const base = scalar
      ? (PROTO_SCALARS[protoField.type] ?? `integer (${protoField.type})`)
      : protoField.type;
    const field: Field = {
      name: protoField.name,
      type: repeated ? `array of ${base}` : base,
      required: false,
      constraints: [`field ${protoField.number}`],
      repeated,
      children: [],
      ...(protoField.comment ? { description: protoField.comment } : {}),
    };
    if (scalar) return field;
    const found = findType(file, protoField.type, messageName);
    if (!found) return field;
    field.definition = found.name;
    if ('values' in found) {
      field.values = found.values.map((value) => value.name);
    } else if (trail.includes(found.name)) {
      field.circular = true;
    } else {
      field.children = protoFields(file, found.name, [...trail, messageName]);
    }
    return field;
  });
}

// Markdown

function plain(content: readonly Inline[]): string {
  return content
    .map((item) => ('text' in item ? item.text : plain(item.children)))
    .join('')
    .trim();
}

function codes(content: readonly Inline[]): string[] {
  return content.flatMap((item) =>
    item.kind === 'code' ? [item.text] : 'children' in item ? codes(item.children) : [],
  );
}

/** A file format as one operation, "download the file", whose lines are its first table. */
function markdownOperation(document: Document, blocks: readonly Block[]) {
  const heading = blocks.find((block) => block.kind === 'heading');
  const title = heading?.kind === 'heading' ? plain(heading.content) : document.name;
  const paragraphs = blocks.filter((block) => block.kind === 'paragraph');
  const fileName = paragraphs
    .flatMap((block) => codes(block.content))
    .find((code) => /\.[a-z]{2,4}$/i.test(code));
  const table = blocks.find((block) => block.kind === 'table');
  const fields: Field[] =
    table?.kind === 'table'
      ? table.rows.map((row) => {
          const meaning = row[1] ?? [];
          const values = codes(meaning);
          const description = plain(meaning);
          return {
            name: plain(row[0] ?? []).replace(/`/g, ''),
            type: 'text column',
            required: true,
            constraints: [],
            repeated: false,
            children: [],
            ...(description ? { description } : {}),
            ...(values.length > 1 ? { values } : {}),
          };
        })
      : [];
  const summary = paragraphs[0]?.kind === 'paragraph' ? plain(paragraphs[0].content) : undefined;
  const name = fileName ?? document.id;
  const operation: Operation = {
    ...blankOperation(document.id, name, 'file'),
    title: fileName ? `The ${fileName} file` : title.replace(/\s*\(fictional\)\s*$/i, ''),
    ...(summary ? { summary } : {}),
    ...(fileName ? { path: fileName } : {}),
  };
  const definition: Definition = {
    key: `${document.id}#Line`,
    documentId: document.id,
    name: 'Line',
    kind: 'record',
    type: 'Line',
    description: 'One line of the file.',
    list: true,
    fields,
    usedBy: [],
  };
  if (fields.length > 0) {
    operation.request = {
      role: 'record',
      label: 'Each line',
      type: 'Line',
      definition: 'Line',
      list: true,
      fields,
      examples: [],
    };
  }
  return { operation, definition };
}

// JSON Schema

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

function firstSentence(value: string): string {
  return (value.split(/(?<=\.)\s/)[0] ?? value).replace(/\.$/, '');
}

function internalRef(value: unknown): string | undefined {
  if (!isRecord(value) || typeof value['$ref'] !== 'string') return undefined;
  const ref = value['$ref'];
  return ref.startsWith('#') ? ref.slice(1) : undefined;
}

/** The last segment of a pointer: the name a reader knows a definition by. */
export function definitionName(pointer: string): string {
  const last = pointer.split('/').pop() ?? pointer;
  return last.replaceAll('~1', '/').replaceAll('~0', '~');
}

function resolve(root: unknown, value: unknown): { value: unknown; refs: string[] } {
  const refs: string[] = [];
  let current = value;
  for (let step = 0; step < 32; step++) {
    const pointer = internalRef(current);
    if (pointer === undefined || refs.includes(pointer)) break;
    const found = resolvePointer(root, pointer);
    if (!found.found) break;
    refs.push(pointer);
    current = found.value;
  }
  return { value: current, refs };
}

type Shape = Omit<Field, 'name' | 'required'>;

const descriptionOf = (value: unknown) =>
  isRecord(value) ? text(value['description']) : undefined;

/** A schema in words, with the fields inside it; references are followed in place. */
function describeSchema(root: unknown, schema: unknown, trail: readonly string[]): Shape {
  const { value, refs } = resolve(root, schema);
  const last = refs.at(-1);
  const definition = last !== undefined ? definitionName(last) : undefined;
  const description = descriptionOf(schema) ?? descriptionOf(value);
  const base = {
    constraints: [] as string[],
    repeated: false,
    children: [] as Field[],
    ...(definition ? { definition } : {}),
    ...(description ? { description } : {}),
  };
  if (refs.some((ref) => trail.includes(ref)))
    return { ...base, type: definition ?? 'object', circular: true };
  const next = [...trail, ...refs];
  if (!isRecord(value)) return { ...base, type: value === true ? 'any value' : 'unknown' };

  if (Array.isArray(value['allOf'])) {
    const parts = value['allOf'].map((part) => describeSchema(root, part, next));
    return {
      ...base,
      type: definition ?? parts.map((part) => part.type).join(' and '),
      children: parts.flatMap((part) => part.children),
    };
  }
  for (const keyword of ['oneOf', 'anyOf']) {
    const options = value[keyword];
    if (Array.isArray(options)) {
      return {
        ...base,
        type:
          definition ??
          options.map((option) => describeSchema(root, option, next).type).join(' or '),
      };
    }
  }

  const declared = Array.isArray(value['type'])
    ? value['type'].filter((item): item is string => typeof item === 'string')
    : typeof value['type'] === 'string'
      ? [value['type']]
      : [];
  const types = declared.filter((type) => type !== 'null');
  const nullable = declared.includes('null') || value['nullable'] === true;
  const orNull = (type: string) => (nullable ? `${type} or null` : type);
  const constraints = limits(value);

  if (types.includes('array') || (types.length === 0 && 'items' in value)) {
    const item = describeSchema(root, value['items'], next);
    return {
      ...base,
      ...(item.definition ? { definition: item.definition } : {}),
      ...(description ? {} : item.description ? { description: item.description } : {}),
      type: orNull(`array of ${item.type}`),
      constraints,
      repeated: true,
      children: item.children,
      ...(item.values ? { values: item.values } : {}),
      ...(item.circular ? { circular: true } : {}),
    };
  }
  if (isRecord(value['properties'])) {
    const required = new Set(
      Array.isArray(value['required'])
        ? value['required'].filter((item): item is string => typeof item === 'string')
        : [],
    );
    return {
      ...base,
      type: orNull(definition ?? 'object'),
      constraints,
      children: Object.entries(value['properties']).map(([name, property]) => ({
        ...describeSchema(root, property, next),
        name,
        required: required.has(name),
      })),
    };
  }
  if (isRecord(value['additionalProperties'])) {
    const entry = describeSchema(root, value['additionalProperties'], next);
    return { ...base, type: orNull(`map of ${entry.type}`), constraints, children: entry.children };
  }
  const format = text(value['format']);
  const scalar =
    types.length > 0
      ? types.map((type) => (format ? `${type} (${format})` : type)).join(' or ')
      : 'const' in value
        ? `exactly ${JSON.stringify(value['const'])}`
        : Array.isArray(value['enum'])
          ? 'string'
          : 'any value';
  const values = Array.isArray(value['enum'])
    ? value['enum'].map((item) => (typeof item === 'string' ? item : JSON.stringify(item)))
    : undefined;
  return { ...base, type: orNull(scalar), constraints, ...(values ? { values } : {}) };
}

/** Limits a schema sets, in words. Allowed values are kept apart. */
function limits(schema: Record<string, unknown>): string[] {
  const result: string[] = [];
  const number = (key: string) => (typeof schema[key] === 'number' ? schema[key] : undefined);
  const add = (condition: unknown, phrase: string) => {
    if (condition !== undefined && condition !== false) result.push(phrase);
  };
  add(text(schema['pattern']), `matches ${String(schema['pattern'])}`);
  add(number('minLength'), `at least ${number('minLength')} characters`);
  add(number('maxLength'), `at most ${number('maxLength')} characters`);
  add(number('minimum'), `at least ${number('minimum')}`);
  add(number('maximum'), `at most ${number('maximum')}`);
  add(number('minItems'), `at least ${number('minItems')} items`);
  add(number('maxItems'), `at most ${number('maxItems')} items`);
  add(schema['uniqueItems'] === true || undefined, 'no duplicates');
  add(schema['readOnly'] === true || undefined, 'read only');
  add(schema['writeOnly'] === true || undefined, 'write only');
  add(schema['deprecated'] === true || undefined, 'deprecated');
  if ('default' in schema) result.push(`default ${JSON.stringify(schema['default'])}`);
  return result;
}

// Field index

/** walletId, wallet_id and wallet-id are the same field to a reader. */
export function fieldKey(name: string): string {
  return name.replace(/[\s_-]/g, '').toLowerCase();
}

/** Every payload of an operation, parameters first, with a label for each. */
export function payloadsOf(
  operation: Operation,
): { place: string; payload?: Payload; fields: Field[] }[] {
  const result: { place: string; payload?: Payload; fields: Field[] }[] = [];
  if (operation.parameters.length > 0)
    result.push({
      place: operation.kind === 'http' ? 'Parameters' : 'Headers',
      fields: operation.parameters,
    });
  if (operation.request)
    result.push({
      place: operation.request.label,
      payload: operation.request,
      fields: operation.request.fields,
    });
  for (const outcome of operation.responses) {
    if (outcome.payload)
      result.push({
        place: outcome.payload.label,
        payload: outcome.payload,
        fields: outcome.payload.fields,
      });
  }
  return result;
}

function indexFields(
  documents: readonly ContractDocument[],
  definitions: Map<string, Definition>,
): FieldName[] {
  const byKey = new Map<string, FieldName>();
  for (const document of documents) {
    for (const operation of document.operations) {
      const useDefinition = (name: string | undefined) => {
        const definition = name ? definitions.get(`${document.id}#${name}`) : undefined;
        if (definition && !definition.usedBy.includes(operation.key))
          definition.usedBy.push(operation.key);
      };
      for (const { place, payload, fields } of payloadsOf(operation)) {
        useDefinition(payload?.definition);
        const walk = (list: readonly Field[], path: string[], via: string[]) => {
          for (const field of list) {
            useDefinition(field.definition);
            const key = fieldKey(field.name);
            const entry = byKey.get(key) ?? {
              key,
              names: [],
              uses: [],
              types: [],
              documents: [],
            };
            byKey.set(key, entry);
            if (!entry.names.includes(field.name)) entry.names.push(field.name);
            if (!entry.types.includes(field.type)) entry.types.push(field.type);
            if (!entry.documents.includes(document.id)) entry.documents.push(document.id);
            entry.uses.push({
              operationKey: operation.key,
              documentId: document.id,
              place,
              path: [...path, field.name],
              via,
              field,
            });
            if (!field.circular)
              walk(
                field.children,
                [...path, field.name],
                field.definition ? [...via, field.definition] : via,
              );
          }
        };
        walk(fields, [], payload?.definition ? [payload.definition] : []);
      }
    }
  }
  return [...byKey.values()].sort(
    (a, b) => b.uses.length - a.uses.length || a.key.localeCompare(b.key),
  );
}

// Presentation helpers every prototype uses

/** A short badge for an operation: the HTTP method, RPC, SEND, RECEIVE or FILE. */
export function badgeOf(operation: Operation): string {
  switch (operation.kind) {
    case 'http':
      return (operation.method ?? 'http').toUpperCase();
    case 'rpc':
      return 'RPC';
    case 'send':
      return 'SEND';
    case 'receive':
      return 'RECEIVE';
    case 'file':
      return 'FILE';
  }
}

/** Where the operation is: a path, a procedure, a channel address or a file name. */
export function placeOf(operation: Operation): string {
  switch (operation.kind) {
    case 'http':
      return operation.path ?? '';
    case 'rpc':
      return operation.service ? `${operation.service}/${operation.name}` : operation.name;
    case 'send':
    case 'receive':
      return operation.address ?? operation.channel ?? '';
    case 'file':
      return operation.path ?? operation.name;
  }
}

/** What the users of an operation do with it, as a heading. */
export function usersHeading(operation: Operation): string {
  switch (operation.kind) {
    case 'send':
      return 'Sent by';
    case 'receive':
      return 'Received by';
    case 'file':
      return 'Read by';
    default:
      return 'Called by';
  }
}

export function providerHeading(operation: Operation): string {
  return operation.kind === 'send' || operation.kind === 'receive' ? 'Carried by' : 'Offered by';
}

/** A made-up but plausible value for a field, for examples. */
export function exampleValue(type: string, name: string): unknown {
  const lower = name.toLowerCase();
  if (type.startsWith('integer')) return 1;
  if (type.startsWith('number')) return 1.5;
  if (type.startsWith('boolean')) return false;
  if (type.includes('date-time') || /(_at|At)$/.test(name)) return '2026-10-11T09:00:00Z';
  if (type.includes('(email)')) return 'customer@example.com';
  if (type.includes('(password)')) return '********';
  if (lower.includes('currency')) return lower.startsWith('buy') ? 'USD' : 'EUR';
  if (/amount|delta|available|reserved/.test(lower)) return '50.00';
  if (lower === 'rate') return '1.0850';
  if (/(id|reference|key|token)$/.test(lower)) {
    const words = name
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .replace(/_/g, '-')
      .toLowerCase()
      .replace(/-(id)$/, '');
    return `${words}-1001`;
  }
  return `example ${name}`.trim();
}

function exampleFields(fields: readonly Field[], depth: number): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const field of fields) result[field.name] = exampleField(field, depth);
  return result;
}

function exampleField(field: Field, depth: number): unknown {
  const value =
    field.children.length > 0 && !field.circular && depth < 6
      ? exampleFields(field.children, depth + 1)
      : (field.values?.[0] ?? exampleValue(field.type, field.name));
  return field.repeated ? [value] : value;
}

/** An example of a payload: the document's own first example, or one made from its fields. */
export function exampleOf(payload: Payload): { value: unknown; written: boolean } {
  const written = payload.examples[0];
  if (written) return { value: written.value, written: true };
  if (payload.fields.length === 0) return { value: exampleValue(payload.type, ''), written: false };
  const object = exampleFields(payload.fields, 0);
  return { value: payload.list ? [object] : object, written: false };
}

/** The lines of the document an operation was read from, 1-based and inclusive. */
export function sourceLines(
  document: ContractDocument,
  operation: Operation,
): { start: number; end: number } | undefined {
  const lines = document.content.split('\n');
  if (document.format === 'protobuf') {
    const index = lines.findIndex((line) =>
      new RegExp(`^\\s*rpc\\s+${operation.name}\\s*\\(`).test(line),
    );
    if (index < 0) return undefined;
    let start = index;
    while (start > 0 && /^\s*\/\//.test(lines[start - 1] ?? '')) start--;
    return { start: start + 1, end: index + 1 };
  }
  if (document.format === 'markdown') return { start: 1, end: lines.length };
  const segments =
    operation.kind === 'http'
      ? ['paths', operation.path ?? '', operation.method ?? '']
      : ['operations', operation.name];
  return yamlBlock(lines, segments);
}

/** The lines of a nested key in YAML indented by two spaces, like the demo's documents. */
function yamlBlock(lines: readonly string[], segments: readonly string[]) {
  let from = 0;
  let to = lines.length;
  let start = -1;
  for (const [depth, segment] of segments.entries()) {
    const indent = ' '.repeat(depth * 2);
    const keys = [`${segment}:`, `'${segment}':`, `"${segment}":`];
    start = -1;
    for (let index = from; index < to; index++) {
      const line = lines[index] ?? '';
      if (keys.some((key) => line === `${indent}${key}` || line.startsWith(`${indent}${key} `))) {
        start = index;
        break;
      }
    }
    if (start < 0) return undefined;
    let end = start + 1;
    while (end < to) {
      const line = lines[end] ?? '';
      if (line.trim() !== '' && line.length - line.trimStart().length <= depth * 2) break;
      end++;
    }
    while (end > start + 1 && (lines[end - 1] ?? '').trim() === '') end--;
    from = start + 1;
    to = end;
  }
  return { start: from, end: to };
}
