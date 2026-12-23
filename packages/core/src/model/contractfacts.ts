import type { DocTarget, Document, Interaction } from '../view/types.ts';
import { inspectDocument } from '../documents.ts';
import {
  parseGraphql,
  type GraphqlField,
  type GraphqlRef,
  type GraphqlSchema,
} from '../formats/graphql.ts';
import { parseMarkdown, type Block, type Inline } from '../formats/markdown.ts';
import { findType, isScalar, parseProto, type ProtoFile } from '../formats/protobuf.ts';
import { joinPointer, resolvePointer } from '../pointer.ts';
import { referenceClosure } from './contracts.ts';
import { flattenSteps } from './flows.ts';
import type { DatasetModel } from './model.ts';

// What the contract views show about every document: its operations with their parameters,
// payloads and answers as trees of fields, who uses each operation through the interactions
// of the dataset and in which flows, the interactions no document describes, the operations
// nothing uses, and every field name across documents. The facts are worked out once per
// model and shared, so callers must not change them.

export type ContractOperationKind = 'http' | 'rpc' | 'graphql' | 'send' | 'receive' | 'file';

/** One field of a payload, with the fields inside it. */
export interface ContractField {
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
  children: ContractField[];
  /** The type contains itself; its fields are shown further up. */
  circular?: boolean;
  /** Where a parameter goes: path, query, header or cookie. */
  location?: string;
}

/** What travels one way: a request body, a response, a message or a line of a file. */
export interface ContractPayload {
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
  fields: ContractField[];
  /** Examples written in the document. */
  examples: { name?: string; summary?: string; value: unknown }[];
  /** Names of the definitions it uses, directly or inside another definition. */
  reaches: string[];
}

export interface ContractOutcome {
  /** An HTTP status, or "returns" for a procedure. */
  status: string;
  description?: string;
  payload?: ContractPayload;
}

/** A step of a flow that uses an interaction. */
export interface ContractStepRef {
  flowId: string;
  flowName: string;
  stepId: string;
  /** The step's number in reading order, as the flow views count. */
  number: number;
  description?: string;
}

/** One known use of a contract: an interaction between two components. */
export interface ContractUse {
  interactionId: string;
  name: string;
  from: string;
  to: string;
  /** The component that calls, sends, receives or reads. */
  user: string;
  /** The component that offers the operation, or the channel that carries the message. */
  provider: string;
  protocol: string;
  pattern: Interaction['pattern'];
  description?: string;
  /** Environment names; empty means every environment. */
  environments: string[];
  steps: ContractStepRef[];
}

/** An interaction between components that no contract describes, and why. */
export interface ContractGap extends ContractUse {
  /**
   * Why in a word: the other end is not identified, it has no contract, or the call points at
   * none of the operations of its contracts.
   */
  kind: 'unidentified' | 'no-contract' | 'no-operation';
  reason: string;
}

export interface ContractOperation {
  /** Unique across documents, for example "public-api-openapi/startTopUp". */
  key: string;
  documentId: string;
  /** The name a developer knows it by: operationId, procedure or operation key. */
  name: string;
  kind: ContractOperationKind;
  /** The HTTP method, or for GraphQL "query", "mutation" or "subscription". */
  method?: string;
  path?: string;
  channel?: string;
  address?: string;
  /** The first message of an operation that carries messages. */
  message?: string;
  /** Every message it carries. */
  messages: string[];
  /** The service of a procedure, or the type of a GraphQL field, such as "Query". */
  service?: string;
  /** A webhook: the operation is called by the provider of the document. */
  webhook?: boolean;
  /** The summary, or the name when there is none. */
  title: string;
  summary?: string;
  description?: string;
  deprecated: boolean;
  /** Path, query and header parameters, and message headers. */
  parameters: ContractField[];
  request?: ContractPayload;
  responses: ContractOutcome[];
  /** Where it is in the document, as a JSON Pointer when the format has one. */
  pointer?: string;
  uses: ContractUse[];
  /** Components that offer it, from its uses; the document's providers when nobody uses it. */
  providers: string[];
}

export interface ContractDefinition {
  /** "<document id>#<name>". */
  key: string;
  documentId: string;
  name: string;
  kind: 'schema' | 'message' | 'record' | 'enum';
  type: string;
  description?: string;
  list: boolean;
  fields: ContractField[];
  values?: string[];
  /** Keys of the operations whose payloads use it. */
  usedBy: string[];
}

export type ContractFamily = 'HTTP API' | 'GraphQL' | 'gRPC' | 'Events' | 'File format' | 'Other';

export interface ContractDocumentFacts {
  id: string;
  name: string;
  format: Document['format'];
  formatVersion?: string;
  version?: string;
  description?: string;
  family: ContractFamily;
  content: string;
  /** Where the document comes from, such as "wallet-platform at 7c1e5aa". */
  source?: string;
  /** Components whose documentation links this document. */
  documentedOn: string[];
  /** Components that offer its operations, the most used first. */
  providers: string[];
  operations: ContractOperation[];
  definitions: ContractDefinition[];
  /** The text of a Markdown document. */
  blocks?: Block[];
}

/** One place where a field occurs. */
export interface ContractFieldUse {
  operationKey: string;
  documentId: string;
  /** The payload's label, or "Parameters". */
  place: string;
  /** Field names from the payload down to the field. */
  path: string[];
  /** Definitions passed on the way, such as ["TopUpRequest", "Money"]. */
  via: string[];
  field: ContractField;
}

/** Every field with the same name, whatever the spelling: walletId and wallet_id are one. */
export interface ContractFieldName {
  key: string;
  names: string[];
  uses: ContractFieldUse[];
  types: string[];
  documents: string[];
}

export interface ContractFacts {
  documents: ContractDocumentFacts[];
  operations: Map<string, ContractOperation>;
  definitions: Map<string, ContractDefinition>;
  /** Interactions between components that no document describes, with the reason. */
  gaps: ContractGap[];
  /** Interactions with a data store; data structures describe them, not contracts. */
  dataAccess: string[];
  /** Operations that no interaction in the dataset uses. */
  unused: ContractOperation[];
  /** Field names, the most used first. */
  fields: ContractFieldName[];
  /** Operation keys each interaction uses. */
  byInteraction: Map<string, string[]>;
}

const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace', 'query'];
const CHANNEL_KINDS = new Set(['channel', 'broker']);

const facts = new WeakMap<DatasetModel, ContractFacts>();

/** The contract facts of a model, worked out when first asked for and kept with it. */
export function describeContracts(model: DatasetModel): ContractFacts {
  let known = facts.get(model);
  if (!known) {
    known = build(model);
    facts.set(model, known);
  }
  return known;
}

function build(model: DatasetModel): ContractFacts {
  const steps = stepsByInteraction(model);
  const documents = [...model.documents.values()].map((document) => readDocument(model, document));
  const byId = new Map(documents.map((document) => [document.id, document]));
  const operations = new Map(
    documents.flatMap((document) => document.operations.map((op) => [op.key, op] as const)),
  );
  const byInteraction = new Map<string, string[]>();
  const gaps: ContractGap[] = [];
  const dataAccess: string[] = [];
  const stores = new Set([...model.dataStores.values()].map((store) => store.componentId));

  for (const interaction of model.interactions.values()) {
    const use = describeUse(model, interaction, steps.get(interaction.id) ?? []);
    if (!interaction.targets || interaction.targets.length === 0) {
      const toData =
        (interaction.dataAccess?.length ?? 0) > 0 ||
        stores.has(interaction.targetId) ||
        model.components.get(interaction.targetId)?.kind === 'data-store';
      if (toData) dataAccess.push(interaction.id);
      else gaps.push({ ...use, ...gapReason(model, interaction) });
      continue;
    }
    let matched = false;
    for (const target of interaction.targets) {
      const document = byId.get(target.documentId);
      const operation = document && matchOperation(model, document, target, interaction);
      if (!operation) continue;
      matched = true;
      operation.uses.push(use);
      const keys = byInteraction.get(interaction.id) ?? [];
      if (!keys.includes(operation.key)) keys.push(operation.key);
      byInteraction.set(interaction.id, keys);
    }
    // Targets that name no operation leave the call without a contract, and say so.
    if (!matched) {
      const names = [
        ...new Set(
          interaction.targets.map(
            (target) => byId.get(target.documentId)?.name ?? target.documentId,
          ),
        ),
      ];
      gaps.push({
        ...use,
        kind: 'no-operation',
        reason: `It points at ${names.join(' and ')}, but at none of its operations.`,
      });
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
      if (operation.providers.length > 0) continue;
      // Nobody uses it yet: the components that document it, on its channel when they say.
      const documenting = document.documentedOn.filter((id) => {
        const target = model.components
          .get(id)
          ?.documentation?.find((item) => item.documentId === document.id);
        return !target?.channel || target.channel === operation.channel;
      });
      operation.providers =
        documenting.length > 0 ? documenting.slice(0, 1) : document.providers.slice(0, 1);
    }
  }

  const definitions = new Map(
    documents.flatMap((document) => document.definitions.map((item) => [item.key, item] as const)),
  );
  for (const document of documents) {
    for (const operation of document.operations) {
      for (const { payload } of contractPayloads(operation)) {
        for (const name of payload?.reaches ?? []) {
          const definition = definitions.get(`${document.id}#${name}`);
          if (definition && !definition.usedBy.includes(operation.key))
            definition.usedBy.push(operation.key);
        }
      }
    }
  }
  const fields = indexFields(documents, definitions);
  const unused = [...operations.values()].filter((operation) => operation.uses.length === 0);
  return { documents, operations, definitions, gaps, dataAccess, unused, fields, byInteraction };
}

function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}

function stepsByInteraction(model: DatasetModel): Map<string, ContractStepRef[]> {
  const found = new Map<string, ContractStepRef[]>();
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

/**
 * Whether the interaction delivers messages from a channel to a consumer: its source is a
 * channel, or documents a channel.
 */
function fromChannel(model: DatasetModel, interaction: Interaction): boolean {
  const source = model.components.get(interaction.sourceId);
  if (!source) return false;
  if (CHANNEL_KINDS.has(source.kind)) return true;
  return source.documentation?.some((target) => target.channel !== undefined) ?? false;
}

function describeUse(
  model: DatasetModel,
  interaction: Interaction,
  steps: ContractStepRef[],
): ContractUse {
  const channelIsSource = fromChannel(model, interaction);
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

function gapReason(
  model: DatasetModel,
  interaction: Interaction,
): Pick<ContractGap, 'kind' | 'reason'> {
  // A message delivered by a channel falls under the channel's contract, not the consumer's.
  const id = fromChannel(model, interaction) ? interaction.sourceId : interaction.targetId;
  const subject = model.components.get(id);
  const name = subject?.name ?? id;
  if (subject?.kind === 'unknown' || subject?.coverage === 'uncovered')
    return { kind: 'unidentified', reason: `Nobody has identified ${name} yet.` };
  if (!subject?.documentation || subject.documentation.length === 0)
    return { kind: 'no-contract', reason: `${name} has no documented contract.` };
  return {
    kind: 'no-operation',
    reason: `${name} has contracts, but this call does not point at one of their operations.`,
  };
}

/**
 * The operation a documentation target points at, if any. For a channel, the interaction says
 * whether its send or its receive operation is meant.
 */
export function contractOperationFor(
  model: DatasetModel,
  target: DocTarget,
  interaction?: Interaction,
): ContractOperation | undefined {
  const document = describeContracts(model).documents.find((item) => item.id === target.documentId);
  return document ? matchOperation(model, document, target, interaction) : undefined;
}

/** A documentation target that names an operation the way the dataset would. */
export function contractTargetOf(model: DatasetModel, operation: ContractOperation): DocTarget {
  const target: DocTarget = { documentId: operation.documentId };
  switch (operation.kind) {
    case 'http':
      if (
        !operation.webhook &&
        operation.method !== undefined &&
        operation.path !== undefined &&
        operation.name === `${operation.method.toUpperCase()} ${operation.path}`
      ) {
        target.method = operation.method as NonNullable<DocTarget['method']>;
        target.path = operation.path;
      } else target.operationId = operation.name;
      return target;
    case 'send':
    case 'receive':
      if (operation.pointer?.startsWith('/channels/') && operation.channel !== undefined) {
        // An AsyncAPI 2 operation without an operationId is known by its channel.
        if (
          operation.name === `${operation.channel} publish` ||
          operation.name === `${operation.channel} subscribe`
        ) {
          target.channel = operation.channel;
          if (operation.message) target.message = operation.message;
          return target;
        }
      }
      target.operationId = operation.name;
      return target;
    case 'graphql':
    case 'rpc': {
      const document = describeContracts(model).documents.find(
        (item) => item.id === operation.documentId,
      );
      const twins = document?.operations.filter((item) => item.name === operation.name) ?? [];
      target.label =
        twins.length > 1 && operation.service
          ? `${operation.service}.${operation.name}`
          : operation.name;
      return target;
    }
    case 'file':
      return target;
  }
}

/** The operation a documentation target points at. */
function matchOperation(
  model: DatasetModel,
  document: ContractDocumentFacts,
  target: DocTarget,
  interaction: Interaction | undefined,
): ContractOperation | undefined {
  const ops = document.operations;
  if (target.operationId !== undefined) return ops.find((op) => op.name === target.operationId);
  if (target.method !== undefined && target.path !== undefined)
    return ops.find((op) => !op.webhook && op.method === target.method && op.path === target.path);
  if (target.channel !== undefined) {
    const onChannel = ops.filter(
      (op) =>
        op.channel === target.channel &&
        (target.message === undefined || op.messages.includes(target.message)),
    );
    // A producer sends to the channel; a consumer receives from it.
    const prefer = interaction && fromChannel(model, interaction) ? 'receive' : 'send';
    return onChannel.find((op) => op.kind === prefer) ?? onChannel[0];
  }
  if (target.pointer !== undefined) {
    const pointer = target.pointer;
    return ops.find(
      (op) =>
        op.pointer !== undefined &&
        (pointer === op.pointer || pointer.startsWith(`${op.pointer}/`)),
    );
  }
  if (target.label !== undefined) {
    const label = target.label;
    const byName = ops.find(
      (op) =>
        op.name === label ||
        op.title === label ||
        (op.service !== undefined && `${op.service}.${op.name}` === label) ||
        op.path === label,
    );
    if (byName) return byName;
  }
  // A whole document is the operation when it describes only one, such as a file format.
  return ops.length === 1 ? ops[0] : undefined;
}

function familyOf(format: Document['format']): ContractFamily {
  switch (format) {
    case 'openapi':
      return 'HTTP API';
    case 'graphql':
      return 'GraphQL';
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

function sourceText(model: DatasetModel, sourceId: string | undefined): string | undefined {
  const source = sourceId === undefined ? undefined : model.sources.get(sourceId);
  if (!source) return undefined;
  if (source.repositoryId) {
    const name = model.repositories.get(source.repositoryId)?.name ?? source.repositoryId;
    return source.commit ? `${name} at ${source.commit}` : name;
  }
  return source.description ?? source.id;
}

function readDocument(model: DatasetModel, document: Document): ContractDocumentFacts {
  const result: ContractDocumentFacts = {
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
  const source = sourceText(model, document.sourceId);
  if (source) result.source = source;
  if (document.format === 'openapi' || document.format === 'asyncapi') {
    const root = inspectDocument(document).value;
    const info = isRecord(root) && isRecord(root['info']) ? root['info'] : {};
    const description = text(info['description']) ?? document.description;
    if (description) result.description = description;
    if (document.format === 'openapi') {
      result.operations = openApiOperations(document.id, root);
    } else {
      result.operations =
        isRecord(root) && String(root['asyncapi'] ?? '').startsWith('2.')
          ? asyncApi2Operations(document.id, root)
          : asyncApiOperations(document.id, root);
    }
    result.definitions = schemaDefinitions(document.id, root);
  } else if (document.format === 'protobuf') {
    const file = parseProto(document.content);
    const comment = /^\s*\/\/\s*(.+)$/m.exec(document.content)?.[1];
    const description = file.services[0]?.comment ?? comment ?? document.description;
    if (description) result.description = description;
    result.operations = protoOperations(document.id, file);
    result.definitions = [
      ...[...file.messages.values()].map((message): ContractDefinition => ({
        key: `${document.id}#${message.name}`,
        documentId: document.id,
        name: message.name,
        kind: 'message',
        type: message.name,
        ...(message.comment ? { description: message.comment } : {}),
        list: false,
        fields: protoFields(file, message.name, []),
        usedBy: [],
      })),
      ...[...file.enums.values()].map((item): ContractDefinition => ({
        key: `${document.id}#${item.name}`,
        documentId: document.id,
        name: item.name,
        kind: 'enum',
        type: 'enum',
        ...(item.comment ? { description: item.comment } : {}),
        list: false,
        fields: [],
        values: item.values.map((value) => value.name),
        usedBy: [],
      })),
    ];
  } else if (document.format === 'graphql') {
    const schema = parseGraphql(document.content);
    const description =
      document.description ?? schema.types.get(schema.roots[0]?.type ?? '')?.description;
    if (description) result.description = description;
    result.operations = graphqlOperations(document.id, schema);
    result.definitions = graphqlDefinitions(document.id, schema);
  } else if (document.format === 'markdown') {
    const blocks = parseMarkdown(document.content);
    result.blocks = blocks;
    const read = markdownOperation(document, blocks);
    if (read) {
      result.operations = [read.operation];
      result.definitions = [read.definition];
      if (read.operation.summary) result.description = read.operation.summary;
    }
  } else if (document.description) {
    result.description = document.description;
  }
  return result;
}

function blankOperation(
  documentId: string,
  name: string,
  kind: ContractOperationKind,
): Omit<ContractOperation, 'title'> {
  return {
    key: `${documentId}/${name}`,
    documentId,
    name,
    kind,
    messages: [],
    deprecated: false,
    parameters: [],
    responses: [],
    uses: [],
    providers: [],
  };
}

// OpenAPI

function openApiOperations(documentId: string, root: unknown): ContractOperation[] {
  const operations: ContractOperation[] = [];
  // Paths and, in OpenAPI 3.1, webhooks hold operations the same way.
  for (const section of ['paths', 'webhooks'] as const) {
    const items = isRecord(root) && isRecord(root[section]) ? root[section] : {};
    for (const [path, rawItem] of Object.entries(items)) {
      const item = resolve(root, rawItem).value;
      if (!isRecord(item)) continue;
      for (const method of METHODS) {
        const op = item[method];
        if (!isRecord(op)) continue;
        operations.push(openApiOperation(documentId, root, section, path, method, item, op));
      }
    }
  }
  return operations;
}

function openApiOperation(
  documentId: string,
  root: unknown,
  section: 'paths' | 'webhooks',
  path: string,
  method: string,
  item: Record<string, unknown>,
  op: Record<string, unknown>,
): ContractOperation {
  const webhook = section === 'webhooks';
  const name = text(op['operationId']) ?? `${method.toUpperCase()} ${path}`;
  const summary = text(op['summary']);
  const description = text(op['description']);
  const operation: ContractOperation = {
    ...blankOperation(documentId, name, 'http'),
    method,
    path: webhook ? `webhook ${path}` : path,
    ...(webhook ? { webhook: true } : {}),
    title: summary ?? name,
    ...(summary ? { summary } : {}),
    ...(description ? { description } : {}),
    deprecated: op['deprecated'] === true,
    pointer: joinPointer('', section, path, method),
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
    const outcome: ContractOutcome = { status };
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
  return operation;
}

/** An operation's parameter replaces the path's parameter of the same name and place. */
function openApiParameters(root: unknown, ...lists: unknown[]): ContractField[] {
  const merged = new Map<string, ContractField>();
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
  base: Pick<ContractPayload, 'role' | 'label'>,
): ContractPayload | undefined {
  if (!isRecord(content)) return undefined;
  // JSON is what readers expect to see when a body comes in several media types.
  const entries = Object.entries(content);
  const [mediaType, media] =
    entries.find(([key]) => key.includes('json')) ?? entries[0] ?? ([] as unknown[]);
  if (typeof mediaType !== 'string' || !isRecord(media)) return undefined;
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

function schemaPayload(
  root: unknown,
  schema: unknown,
  base: Pick<ContractPayload, 'role' | 'label'>,
): ContractPayload {
  const shape = describeSchema(root, schema, []);
  const payload: ContractPayload = {
    ...base,
    type: shape.type,
    list: shape.repeated,
    fields: shape.children,
    examples: [],
    reaches: reachedDefinitions(root, schema),
  };
  if (shape.definition) payload.definition = shape.definition;
  if (shape.description) payload.description = shape.description;
  return payload;
}

const DEFINITION_POINTER = /^\/components\/(schemas|messages)\/[^/]+$/;

/** The named definitions a schema reaches through references, by name. */
function reachedDefinitions(root: unknown, schema: unknown, own: readonly string[] = []): string[] {
  if (schema === undefined) return unique(own.map(definitionName));
  const found =
    root === undefined
      ? []
      : referenceClosure(root, schema)
          .map((reference) => reference.pointer)
          .filter((pointer) => DEFINITION_POINTER.test(pointer));
  const direct = internalRef(schema);
  const all = [...own, ...(direct && DEFINITION_POINTER.test(direct) ? [direct] : []), ...found];
  return unique(all.filter((pointer) => DEFINITION_POINTER.test(pointer)).map(definitionName));
}

// AsyncAPI 3

function asyncApiOperations(documentId: string, root: unknown): ContractOperation[] {
  const operations: ContractOperation[] = [];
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
    const summary = text(op['summary']);
    const description = text(op['description']);
    const address = isRecord(channel) ? text(channel['address']) : undefined;
    const operation: ContractOperation = {
      ...blankOperation(documentId, name, op['action'] === 'receive' ? 'receive' : 'send'),
      title: name,
      ...(summary ? { summary } : {}),
      ...(description ? { description } : {}),
      ...(channelRef ? { channel: definitionName(channelRef) } : {}),
      ...(address ? { address } : {}),
      pointer: joinPointer('', 'operations', name),
    };
    addMessages(operation, root, messageRefs);
    operation.title = (operation.summary ?? name).replace(/\.$/, '');
    operations.push(operation);
  }
  return operations;
}

/**
 * AsyncAPI 2 describes operations from the application's side: on a publish operation others
 * publish and the application receives; on a subscribe operation the application sends.
 */
function asyncApi2Operations(
  documentId: string,
  root: Record<string, unknown>,
): ContractOperation[] {
  const operations: ContractOperation[] = [];
  const channels = isRecord(root['channels']) ? root['channels'] : {};
  for (const [channelName, rawChannel] of Object.entries(channels)) {
    const channel = resolve(root, rawChannel).value;
    if (!isRecord(channel)) continue;
    for (const verb of ['publish', 'subscribe'] as const) {
      const op = channel[verb];
      if (!isRecord(op)) continue;
      const name = text(op['operationId']) ?? `${channelName} ${verb}`;
      const summary = text(op['summary']);
      const description = text(op['description']);
      const operation: ContractOperation = {
        ...blankOperation(documentId, name, verb === 'publish' ? 'receive' : 'send'),
        title: name,
        ...(summary ? { summary } : {}),
        ...(description ? { description } : {}),
        channel: channelName,
        address: channelName,
        pointer: joinPointer('', 'channels', channelName, verb),
      };
      const raw = op['message'];
      const list =
        isRecord(raw) && Array.isArray(raw['oneOf'])
          ? raw['oneOf']
          : raw === undefined
            ? []
            : [raw];
      addMessages(operation, root, list);
      operation.title = (operation.summary ?? name).replace(/\.$/, '');
      operations.push(operation);
    }
  }
  return operations;
}

/** The messages of an AsyncAPI operation: the first as its payload, with headers and examples. */
function addMessages(operation: ContractOperation, root: unknown, refs: readonly unknown[]) {
  const resolved = refs.map((item) => ({ raw: item, ...resolve(root, item) }));
  operation.messages = resolved.flatMap(({ raw, value, refs: path }) => {
    const ref = internalRef(raw);
    const item = isRecord(value) ? value : {};
    const name =
      (ref ? definitionName(ref) : undefined) ??
      (path[0] ? definitionName(path[0]) : undefined) ??
      text(item['messageId']) ??
      text(item['name']);
    return name ? [name] : [];
  });
  if (operation.messages[0]) operation.message = operation.messages[0];
  const first = resolved[0];
  if (!first || !isRecord(first.value)) return;
  const message = first.value;
  if (!operation.summary) {
    const summary = text(message['summary']);
    if (summary) operation.summary = summary;
  }
  if (message['headers'] !== undefined) {
    operation.parameters = describeSchema(root, message['headers'], []).children.map((field) => ({
      ...field,
      location: 'header',
    }));
  }
  const payload = schemaPayload(root, message['payload'], {
    role: 'message',
    label: 'Message payload',
  });
  // A message defined under components is a definition of its own.
  const component = first.refs.find((ref) => ref.startsWith('/components/messages/'));
  if (component && !payload.definition) {
    payload.definition = definitionName(component);
    payload.type = payload.definition;
  }
  // Every message of the operation counts as used, with what its payload and headers reach.
  payload.reaches = unique([
    ...reachedDefinitions(
      root,
      message['payload'],
      resolved.flatMap(({ refs: path }) => path.filter((ref) => DEFINITION_POINTER.test(ref))),
    ),
    ...(message['headers'] !== undefined ? reachedDefinitions(root, message['headers']) : []),
  ]);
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

function schemaDefinitions(documentId: string, root: unknown): ContractDefinition[] {
  const components = isRecord(root) && isRecord(root['components']) ? root['components'] : {};
  const definitions: ContractDefinition[] = [];
  const schemas = isRecord(components['schemas']) ? components['schemas'] : {};
  for (const name of Object.keys(schemas)) {
    const pointer = joinPointer('', 'components', 'schemas', name);
    const shape = describeSchema(root, { $ref: `#${pointer}` }, []);
    const raw = resolve(root, schemas[name]).value;
    const values =
      isRecord(raw) && Array.isArray(raw['enum'])
        ? raw['enum'].map((item) => String(item))
        : undefined;
    definitions.push({
      key: `${documentId}#${name}`,
      documentId,
      name,
      kind: 'schema',
      type: shape.type,
      ...(shape.description ? { description: shape.description } : {}),
      list: shape.repeated,
      fields: shape.children,
      ...(values ? { values } : {}),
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

function protoOperations(documentId: string, file: ProtoFile): ContractOperation[] {
  return file.services.flatMap((service) =>
    service.rpcs.map((rpc) => {
      const qualified = file.package ? `${file.package}.${service.name}` : service.name;
      const request = protoPayload(file, rpc.request, 'request', rpc.requestStream);
      const response = protoPayload(file, rpc.response, 'response', rpc.responseStream);
      const operation: ContractOperation = {
        ...blankOperation(documentId, rpc.name, 'rpc'),
        // Two services of a file may both have a procedure of the same name.
        key: `${documentId}/${service.name}.${rpc.name}`,
        service: service.name,
        path: `${qualified}/${rpc.name}`,
        title: rpc.comment ? firstSentence(rpc.comment) : rpc.name,
        ...(rpc.comment ? { summary: rpc.comment } : {}),
        request,
        responses: [{ status: 'returns', payload: response }],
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
): ContractPayload {
  const found = findType(file, type);
  const name = found?.name ?? type;
  const fields = protoFields(file, name, []);
  const reaches = new Set(found ? [found.name] : []);
  const walk = (list: readonly ContractField[]) => {
    for (const field of list) {
      if (field.definition) reaches.add(field.definition);
      walk(field.children);
    }
  };
  walk(fields);
  return {
    role,
    label: `${role === 'request' ? 'Request' : 'Response'} message`,
    type: stream ? `stream of ${name}` : name,
    definition: name,
    ...(found?.comment ? { description: found.comment } : {}),
    list: stream,
    fields,
    examples: [],
    reaches: [...reaches],
  };
}

const PROTO_SCALARS: Record<string, string> = {
  string: 'string',
  bytes: 'bytes',
  bool: 'boolean',
  double: 'number (double)',
  float: 'number (float)',
};

function protoScalar(type: string): string {
  return PROTO_SCALARS[type] ?? `integer (${type})`;
}

function protoFields(
  file: ProtoFile,
  messageName: string,
  trail: readonly string[],
): ContractField[] {
  const message = file.messages.get(messageName);
  if (!message) return [];
  return message.fields.map((protoField) => {
    const repeated = protoField.label === 'repeated';
    const map = /^map<\s*([\w.]+)\s*,\s*([\w.]+)\s*>$/.exec(protoField.type);
    const valueType = map ? (map[2] ?? protoField.type) : protoField.type;
    const scalar = isScalar(valueType);
    const base = scalar ? protoScalar(valueType) : valueType;
    const type = map
      ? `map of ${protoScalar(map[1] ?? 'string')} to ${base}`
      : repeated
        ? `array of ${base}`
        : base;
    const field: ContractField = {
      name: protoField.name,
      type,
      required: false,
      constraints: [
        `field ${protoField.number}`,
        ...(protoField.label && !repeated ? [protoField.label] : []),
      ],
      repeated: repeated || map !== null,
      children: [],
      ...(protoField.comment ? { description: protoField.comment } : {}),
    };
    if (scalar) return field;
    const found = findType(file, valueType, messageName);
    if (!found) return field;
    field.definition = found.name;
    if ('values' in found) {
      field.values = found.values.map((value) => value.name);
    } else if (trail.includes(found.name) || found.name === messageName) {
      field.circular = true;
    } else {
      field.children = protoFields(file, found.name, [...trail, messageName]);
    }
    return field;
  });
}

// GraphQL

const GRAPHQL_SCALARS: Record<string, string> = {
  String: 'string',
  ID: 'string (ID)',
  Int: 'integer',
  Float: 'number',
  Boolean: 'boolean',
};
/** Types refer to each other in every direction, so a tree of them all would hardly end. */
const GRAPHQL_DEPTH = 4;

/** What a client can ask for: the fields of the types that the schema starts with. */
function graphqlOperations(documentId: string, schema: GraphqlSchema): ContractOperation[] {
  return schema.roots.flatMap(({ operation, type: root }) =>
    (schema.types.get(root)?.fields ?? []).map((field): ContractOperation => {
      const type = schema.types.get(field.type.name);
      return {
        ...blankOperation(documentId, field.name, 'graphql'),
        // A query and a mutation may have the same name.
        key: `${documentId}/${root}.${field.name}`,
        method: operation,
        service: root,
        path: `${root}.${field.name}`,
        title: field.description ? firstSentence(field.description) : field.name,
        ...(field.description ? { summary: field.description } : {}),
        deprecated: field.deprecated !== undefined,
        ...(field.arguments.length > 0
          ? {
              request: graphqlPayload(schema, field.arguments, {
                role: 'request',
                label: 'Arguments',
                type: 'object',
                list: false,
              }),
            }
          : {}),
        responses: [
          {
            status: 'returns',
            payload: {
              ...graphqlPayload(schema, type?.fields ?? [], {
                role: 'response',
                label: 'Result',
                type: graphqlTypeText(field.type),
                list: field.type.list,
                ...(type ? { definition: type.name } : {}),
              }),
              ...(type?.description ? { description: type.description } : {}),
            },
          },
        ],
      };
    }),
  );
}

function graphqlPayload(
  schema: GraphqlSchema,
  list: readonly GraphqlField[],
  about: Pick<ContractPayload, 'role' | 'label' | 'type' | 'list' | 'definition'>,
): ContractPayload {
  const known = about.definition === undefined ? [] : [about.definition];
  const fields = graphqlFields(schema, list, known);
  const reaches = new Set(known);
  const walk = (items: readonly ContractField[]) => {
    for (const field of items) {
      if (field.definition) reaches.add(field.definition);
      walk(field.children);
    }
  };
  walk(fields);
  return { ...about, fields, examples: [], reaches: [...reaches] };
}

function graphqlTypeText(type: GraphqlRef): string {
  const base = GRAPHQL_SCALARS[type.name] ?? type.name;
  return type.list ? `array of ${base}` : base;
}

/** The types that a value of a union or an interface can have. */
function graphqlMembers(schema: GraphqlSchema, name: string): string[] {
  const type = schema.types.get(name);
  if (type?.kind !== 'interface') return type?.members ?? [];
  return [...schema.types.values()]
    .filter((item) => item.implements.includes(name) && item.kind === 'object')
    .map((item) => item.name);
}

function graphqlFields(
  schema: GraphqlSchema,
  fields: readonly GraphqlField[],
  trail: readonly string[],
): ContractField[] {
  return fields.map((item) => {
    const type = schema.types.get(item.type.name);
    const members = graphqlMembers(schema, item.type.name);
    const field: ContractField = {
      name: item.name,
      type: graphqlTypeText(item.type),
      required: item.type.required && item.defaultValue === undefined,
      constraints: [
        ...(members.length > 0 ? [`one of ${members.join(', ')}`] : []),
        ...(item.arguments.length > 0
          ? [`arguments: ${item.arguments.map(({ name }) => name).join(', ')}`]
          : []),
        ...(item.defaultValue !== undefined ? [`default ${item.defaultValue}`] : []),
        ...(item.deprecated !== undefined
          ? [`deprecated${item.deprecated ? `: ${item.deprecated}` : ''}`]
          : []),
      ],
      repeated: item.type.list,
      children: [],
      ...(item.description ? { description: item.description } : {}),
    };
    if (!type) return field;
    field.definition = type.name;
    if (type.kind === 'enum') field.values = [...type.values];
    else if (trail.includes(type.name)) field.circular = true;
    else if (trail.length < GRAPHQL_DEPTH)
      field.children = graphqlFields(schema, type.fields, [...trail, type.name]);
    return field;
  });
}

function graphqlDefinitions(documentId: string, schema: GraphqlSchema): ContractDefinition[] {
  return [...schema.types.values()]
    .filter((type) => !schema.roots.some((root) => root.type === type.name))
    .map((type) => {
      const members = graphqlMembers(schema, type.name);
      const kind = { object: 'type', input: 'input type' }[type.kind as string] ?? type.kind;
      return {
        key: `${documentId}#${type.name}`,
        documentId,
        name: type.name,
        kind: type.kind === 'enum' ? 'enum' : 'schema',
        type: members.length > 0 ? `${kind} of ${members.join(', ')}` : kind,
        ...(type.description ? { description: type.description } : {}),
        list: false,
        fields: graphqlFields(schema, type.fields, [type.name]),
        ...(type.kind === 'enum' ? { values: [...type.values] } : {}),
        usedBy: [],
      };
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

/** A file format as one operation, "read the file", whose lines are its first table. */
function markdownOperation(document: Document, blocks: readonly Block[]) {
  const heading = blocks.find((block) => block.kind === 'heading');
  const title = heading?.kind === 'heading' ? plain(heading.content) : document.name;
  const paragraphs = blocks.filter((block) => block.kind === 'paragraph');
  const fileName = paragraphs
    .flatMap((block) => codes(block.content))
    .find((code) => /\.[a-z]{2,4}$/i.test(code));
  const table = blocks.find((block) => block.kind === 'table');
  const fields: ContractField[] =
    table?.kind === 'table'
      ? table.rows.map((row) => {
          const meaning = row.slice(1).flat();
          const values = codes(meaning);
          const description = row
            .slice(1)
            .map((cell) => plain(cell))
            .filter(Boolean)
            .join(' · ');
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
  const operation: ContractOperation = {
    ...blankOperation(document.id, name, 'file'),
    title: fileName ? `The ${fileName} file` : title,
    ...(summary ? { summary } : {}),
    ...(fileName ? { path: fileName } : {}),
  };
  const definition: ContractDefinition = {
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
      reaches: ['Line'],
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
function definitionName(pointer: string): string {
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

type Shape = Omit<ContractField, 'name' | 'required'>;

const descriptionOf = (value: unknown) =>
  isRecord(value) ? text(value['description']) : undefined;

const isNullSchema = (value: unknown) => isRecord(value) && value['type'] === 'null';

/** A schema in words, with the fields inside it; references are followed in place. */
function describeSchema(root: unknown, schema: unknown, trail: readonly string[]): Shape {
  const { value, refs } = resolve(root, schema);
  const last = refs.at(-1);
  const definition = last !== undefined ? definitionName(last) : undefined;
  const description = descriptionOf(schema) ?? descriptionOf(value);
  const base = {
    constraints: [] as string[],
    repeated: false,
    children: [] as ContractField[],
    ...(definition ? { definition } : {}),
    ...(description ? { description } : {}),
  };
  if (refs.some((ref) => trail.includes(ref)))
    return { ...base, type: definition ?? 'object', circular: true };
  const next = [...trail, ...refs];
  if (!isRecord(value)) return { ...base, type: value === true ? 'any value' : 'unknown' };
  const nullable = value['nullable'] === true;
  const orNull = (type: string) => (nullable ? `${type} or null` : type);

  if (Array.isArray(value['allOf'])) {
    const parts = value['allOf'].map((part) => describeSchema(root, part, next));
    const named = parts.find((part) => part.definition);
    return {
      ...base,
      ...(!definition && named?.definition && parts.length === 1
        ? { definition: named.definition }
        : {}),
      type: orNull(definition ?? parts.map((part) => part.type).join(' and ')),
      children: parts.flatMap((part) => part.children),
      ...(parts.some((part) => part.circular) ? { circular: true } : {}),
    };
  }
  for (const keyword of ['oneOf', 'anyOf']) {
    const options = value[keyword];
    if (Array.isArray(options)) {
      // A null alternative makes the rest nullable; fields of alternatives are optional.
      const real = options.filter((option) => !isNullSchema(option));
      const withNull = real.length < options.length || nullable;
      const shapes = real.map((option) => describeSchema(root, option, next));
      const children = new Map<string, ContractField>();
      for (const shape of shapes)
        for (const child of shape.children)
          if (!children.has(child.name)) children.set(child.name, { ...child, required: false });
      const named = shapes.length === 1 ? shapes[0]?.definition : undefined;
      const type = definition ?? shapes.map((shape) => shape.type).join(' or ');
      return {
        ...base,
        ...(!definition && named ? { definition: named } : {}),
        type: withNull ? `${type} or null` : type,
        children: [...children.values()],
      };
    }
  }

  const declared = Array.isArray(value['type'])
    ? value['type'].filter((item): item is string => typeof item === 'string')
    : typeof value['type'] === 'string'
      ? [value['type']]
      : [];
  const types = declared.filter((type) => type !== 'null');
  const withNull = declared.includes('null') || nullable;
  const maybeNull = (type: string) => (withNull ? `${type} or null` : type);
  const constraints = limits(value);

  if (types.includes('array') || (types.length === 0 && 'items' in value)) {
    const item = describeSchema(root, value['items'], next);
    return {
      ...base,
      ...(item.definition ? { definition: item.definition } : {}),
      ...(description ? {} : item.description ? { description: item.description } : {}),
      type: maybeNull(`array of ${item.type}`),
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
      type: maybeNull(definition ?? 'object'),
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
    return {
      ...base,
      type: maybeNull(`map of ${entry.type}`),
      constraints,
      children: entry.children,
    };
  }
  if (types.length === 0 && declared.includes('null')) return { ...base, type: 'null' };
  const format = text(value['format']);
  // A named object without listed properties reads best by its name.
  const scalar =
    definition && types.length === 1 && types[0] === 'object'
      ? definition
      : types.length > 0
        ? types.map((type) => (format ? `${type} (${format})` : type)).join(' or ')
        : 'const' in value
          ? `exactly ${JSON.stringify(value['const'])}`
          : Array.isArray(value['enum'])
            ? 'string'
            : (definition ?? 'any value');
  const values = Array.isArray(value['enum'])
    ? value['enum'].map((item) => (typeof item === 'string' ? item : JSON.stringify(item)))
    : undefined;
  return { ...base, type: maybeNull(scalar), constraints, ...(values ? { values } : {}) };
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
export function contractFieldKey(name: string): string {
  return name.replace(/[\s_-]/g, '').toLowerCase();
}

/** Every payload of an operation, parameters first, with a label for each. */
export function contractPayloads(
  operation: ContractOperation,
): { place: string; payload?: ContractPayload; fields: ContractField[] }[] {
  const result: { place: string; payload?: ContractPayload; fields: ContractField[] }[] = [];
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
  documents: readonly ContractDocumentFacts[],
  definitions: Map<string, ContractDefinition>,
): ContractFieldName[] {
  const byKey = new Map<string, ContractFieldName>();
  for (const document of documents) {
    for (const operation of document.operations) {
      const useDefinition = (name: string | undefined) => {
        const definition = name ? definitions.get(`${document.id}#${name}`) : undefined;
        if (definition && !definition.usedBy.includes(operation.key))
          definition.usedBy.push(operation.key);
      };
      for (const { place, payload, fields } of contractPayloads(operation)) {
        useDefinition(payload?.definition);
        const walk = (list: readonly ContractField[], path: string[], via: string[]) => {
          for (const field of list) {
            useDefinition(field.definition);
            const key = contractFieldKey(field.name);
            if (!key) continue;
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

/** The lines of the document an operation was read from, 1-based and inclusive. */
export function operationSourceLines(
  document: Pick<ContractDocumentFacts, 'content' | 'format'>,
  operation: ContractOperation,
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
  if (document.format === 'graphql')
    return parseGraphql(document.content)
      .types.get(operation.service ?? '')
      ?.fields.find((field) => field.name === operation.name)?.lines;
  if (document.format === 'markdown') return { start: 1, end: lines.length };
  const pointer = operation.pointer?.split('/').slice(1) ?? [];
  if (pointer.length === 0) return undefined;
  return yamlBlock(
    lines,
    pointer.map((segment) => segment.replaceAll('~1', '/').replaceAll('~0', '~')),
  );
}

/** The lines of a nested key in YAML indented by two spaces. */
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
