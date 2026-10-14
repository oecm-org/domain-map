// From the structured contract view on archive/candidate/contract-custom, unchanged apart from this line.
/** The parts of a protobuf file that matter to a reader: services, messages and enums. */
export interface ProtoFile {
  package?: string;
  services: ProtoService[];
  messages: Map<string, ProtoMessage>;
  enums: Map<string, ProtoEnum>;
}

export interface ProtoService {
  name: string;
  comment?: string;
  rpcs: ProtoRpc[];
}

export interface ProtoRpc {
  name: string;
  request: string;
  response: string;
  requestStream: boolean;
  responseStream: boolean;
  comment?: string;
}

export interface ProtoField {
  name: string;
  type: string;
  number: number;
  label?: string;
  comment?: string;
}

export interface ProtoMessage {
  name: string;
  comment?: string;
  fields: ProtoField[];
}

export interface ProtoEnum {
  name: string;
  comment?: string;
  values: { name: string; number: number; comment?: string }[];
}

/**
 * Reads services, messages and enums from protobuf source. It is a reader for display, not a
 * validating parser: unknown statements are skipped.
 */
export function parseProto(source: string): ProtoFile {
  const file: ProtoFile = { services: [], messages: new Map(), enums: new Map() };
  type Scope =
    | { kind: 'service'; service: ProtoService }
    | { kind: 'message'; message: ProtoMessage }
    | { kind: 'enum'; protoEnum: ProtoEnum }
    | { kind: 'oneof'; name: string; message: ProtoMessage }
    | { kind: 'other' };
  const scopes: Scope[] = [];
  const outerMessage = () =>
    scopes.flatMap((scope) => (scope.kind === 'message' ? [scope.message.name] : [])).at(-1);
  const nested = (name: string) => {
    const outer = outerMessage();
    return outer ? `${outer}.${name}` : name;
  };

  for (const token of tokenize(source)) {
    if (token.kind === 'close') {
      scopes.pop();
      continue;
    }
    const scope = scopes.at(-1);
    const text = token.text;
    const comment = token.comment;
    let match: RegExpExecArray | null;
    let opened: Scope = { kind: 'other' };

    if ((match = /^package\s+([\w.]+)$/.exec(text))) {
      file.package = match[1];
    } else if ((match = /^service\s+(\w+)$/.exec(text))) {
      const service: ProtoService = { name: match[1] ?? '', rpcs: [] };
      if (comment) service.comment = comment;
      file.services.push(service);
      opened = { kind: 'service', service };
    } else if ((match = /^message\s+(\w+)$/.exec(text))) {
      const message: ProtoMessage = { name: nested(match[1] ?? ''), fields: [] };
      if (comment) message.comment = comment;
      file.messages.set(message.name, message);
      opened = { kind: 'message', message };
    } else if ((match = /^enum\s+(\w+)$/.exec(text))) {
      const protoEnum: ProtoEnum = { name: nested(match[1] ?? ''), values: [] };
      if (comment) protoEnum.comment = comment;
      file.enums.set(protoEnum.name, protoEnum);
      opened = { kind: 'enum', protoEnum };
    } else if ((match = /^oneof\s+(\w+)$/.exec(text)) && scope?.kind === 'message') {
      opened = { kind: 'oneof', name: match[1] ?? '', message: scope.message };
    } else if (
      (match =
        /^rpc\s+(\w+)\s*\(\s*(stream\s+)?([\w.]+)\s*\)\s*returns\s*\(\s*(stream\s+)?([\w.]+)\s*\)$/.exec(
          text,
        )) &&
      scope?.kind === 'service'
    ) {
      const rpc: ProtoRpc = {
        name: match[1] ?? '',
        request: match[3] ?? '',
        response: match[5] ?? '',
        requestStream: Boolean(match[2]),
        responseStream: Boolean(match[4]),
      };
      if (comment) rpc.comment = comment;
      scope.service.rpcs.push(rpc);
    } else if (
      (match =
        /^(repeated\s+|optional\s+)?(map\s*<\s*[\w.]+\s*,\s*[\w.]+\s*>|[\w.]+)\s+(\w+)\s*=\s*(\d+)/.exec(
          text,
        )) &&
      (scope?.kind === 'message' || scope?.kind === 'oneof')
    ) {
      const field: ProtoField = {
        name: match[3] ?? '',
        type: (match[2] ?? '').replace(/\s+/g, ''),
        number: Number(match[4]),
      };
      const label = scope.kind === 'oneof' ? `one of ${scope.name}` : match[1]?.trim();
      if (label) field.label = label;
      if (comment) field.comment = comment;
      scope.message.fields.push(field);
    } else if ((match = /^(\w+)\s*=\s*(-?\d+)/.exec(text)) && scope?.kind === 'enum') {
      const value: ProtoEnum['values'][number] = { name: match[1] ?? '', number: Number(match[2]) };
      if (comment) value.comment = comment;
      scope.protoEnum.values.push(value);
    }
    if (token.kind === 'open') scopes.push(opened);
  }
  return file;
}

interface Token {
  kind: 'statement' | 'open' | 'close';
  text: string;
  comment?: string;
}

/**
 * Splits protobuf source into statements (ending with ";"), block openings ("{") and
 * closings ("}"). Comments on the lines before a statement, or after it on its line,
 * become its comment.
 */
function tokenize(text: string): Token[] {
  const source = text.replace(/\r\n?/g, '\n');
  const tokens: Token[] = [];
  let buffer = '';
  let pending: string[] = [];
  let line = 1;
  let lastEnd: { token: Token; line: number } | undefined;
  const emit = (kind: Token['kind']) => {
    const text = buffer.replace(/\s+/g, ' ').trim();
    buffer = '';
    if (kind !== 'close' && text === '') {
      if (kind === 'open') tokens.push({ kind, text });
      return;
    }
    const token: Token = { kind, text };
    if (pending.length > 0 && kind !== 'close') token.comment = pending.join(' ');
    if (kind !== 'close') pending = [];
    tokens.push(token);
    lastEnd = { token, line };
  };
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    const next = source[index + 1];
    if (char === '/' && next === '/') {
      const end = source.indexOf('\n', index);
      const text = source.slice(index + 2, end === -1 ? undefined : end).trim();
      if (
        lastEnd &&
        lastEnd.line === line &&
        buffer.trim() === '' &&
        lastEnd.token.kind !== 'close'
      ) {
        lastEnd.token.comment ??= text;
      } else if (text) {
        pending.push(text);
      }
      index = (end === -1 ? source.length : end) - 1;
    } else if (char === '/' && next === '*') {
      const end = source.indexOf('*/', index + 2);
      const text = source.slice(index + 2, end === -1 ? undefined : end);
      line += (text.match(/\n/g) ?? []).length;
      pending.push(text.replace(/^\s*\*\s?/gm, '').trim());
      index = end === -1 ? source.length : end + 1;
    } else if (char === '"' || char === "'") {
      const end = source.indexOf(char, index + 1);
      buffer += source.slice(index, end === -1 ? undefined : end + 1);
      index = end === -1 ? source.length : end;
    } else if (char === '{') {
      emit('open');
    } else if (char === '}') {
      emit('statement');
      emit('close');
    } else if (char === ';') {
      emit('statement');
    } else {
      if (char === '\n') {
        line++;
        if (buffer.trim() === '' && pending.length > 0 && source[index + 1] === '\n') pending = [];
      }
      buffer += char;
    }
  }
  return tokens;
}

/** Finds a message or enum by the name a field or procedure uses, looking in nested scopes too. */
export function findType(
  file: ProtoFile,
  name: string,
  within?: string,
): ProtoMessage | ProtoEnum | undefined {
  let bare = name.replace(/^\./, '');
  if (file.package && bare.startsWith(`${file.package}.`))
    bare = bare.slice(file.package.length + 1);
  const candidates = within ? [`${within}.${bare}`, bare] : [bare];
  for (const candidate of candidates) {
    const found = file.messages.get(candidate) ?? file.enums.get(candidate);
    if (found) return found;
  }
  return undefined;
}

const SCALARS = new Set([
  'double',
  'float',
  'int32',
  'int64',
  'uint32',
  'uint64',
  'sint32',
  'sint64',
  'fixed32',
  'fixed64',
  'sfixed32',
  'sfixed64',
  'bool',
  'string',
  'bytes',
]);

export function isScalar(type: string): boolean {
  return SCALARS.has(type);
}
