// Reads GraphQL schemas well enough to describe their queries, mutations, subscriptions and types.

export type GraphqlKind = 'object' | 'interface' | 'input' | 'union' | 'enum' | 'scalar';

export interface GraphqlType {
  name: string;
  kind: GraphqlKind;
  description?: string;
  fields: GraphqlField[];
  /** The values of an enum. */
  values: string[];
  /** The types of a union. */
  members: string[];
  /** The interfaces that it implements. */
  implements: string[];
}

export interface GraphqlField {
  name: string;
  type: GraphqlRef;
  description?: string;
  /** The arguments; none for a field of an input type. */
  arguments: GraphqlField[];
  /** The default of an argument or of a field of an input type, as written. */
  defaultValue?: string;
  /** Why it should not be used any more; empty when the schema does not say. */
  deprecated?: string;
  /** The lines of the field, 1-based and inclusive, with its description. */
  lines: { start: number; end: number };
}

/** The type of a field: the named type, and the lists and "!" around it. */
export interface GraphqlRef {
  name: string;
  /** As written, such as "[Order!]!". */
  text: string;
  list: boolean;
  /** It is never null. */
  required: boolean;
}

export interface GraphqlSchema {
  types: Map<string, GraphqlType>;
  /** The types whose fields a client can ask for, by the operation that asks. */
  roots: { operation: string; type: string }[];
}

const KINDS: Record<string, GraphqlKind> = {
  type: 'object',
  interface: 'interface',
  input: 'input',
  union: 'union',
  enum: 'enum',
  scalar: 'scalar',
};

const TOKEN =
  /"""(?:\\"""|[^])*?"""|"(?:\\.|[^"\\\n])*"|#[^\n]*|\.\.\.|[A-Za-z_]\w*|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[!$&()[\]{}:=@|]/g;

/**
 * Reads the types of a schema in the schema definition language. It is a reader for display, not a
 * validating parser: what it does not know is skipped.
 */
export function parseGraphql(source: string): GraphqlSchema {
  const tokens = [...source.matchAll(TOKEN)]
    .map((match) => ({ text: match[0], start: match.index, end: match.index + match[0].length }))
    .filter((token) => !token.text.startsWith('#'));
  const types = new Map<string, GraphqlType>();
  const roots = new Map([
    ['query', 'Query'],
    ['mutation', 'Mutation'],
    ['subscription', 'Subscription'],
  ]);
  let at = 0;

  const peek = () => tokens[at]?.text;
  const take = () => tokens[at++]?.text ?? '';
  const skip = (text: string) => {
    if (peek() !== text) return false;
    at++;
    return true;
  };
  const isName = (text: string | undefined) => text !== undefined && /^\w/.test(text);
  /** Calls `read` until the closing token; what it does not take is skipped. */
  const until = (close: string, read: () => void) => {
    while (at < tokens.length && !skip(close)) {
      const before = at;
      read();
      if (at === before) at++;
    }
  };
  const description = () => (peek()?.startsWith('"') ? textOf(take()) : undefined);
  const line = (offset: number) => source.slice(0, offset).split('\n').length;

  /** Any value, which may be a list or an object; its text as written. */
  const value = (): string => {
    const start = tokens[at]?.start ?? source.length;
    if (skip('[')) until(']', value);
    else if (skip('{'))
      until('}', () => {
        take();
        if (skip(':')) value();
      });
    else at++;
    return source.slice(start, tokens[at - 1]?.end);
  };
  /** The directives of a definition; the reason of "deprecated", if it is one of them. */
  const directives = (): string | undefined => {
    let deprecated: string | undefined;
    while (skip('@')) {
      const name = take();
      if (name === 'deprecated') deprecated = '';
      if (skip('('))
        until(')', () => {
          const argument = take();
          const given = skip(':') ? value() : '';
          if (name === 'deprecated' && argument === 'reason') deprecated = textOf(given);
        });
    }
    return deprecated;
  };
  const reference = (): GraphqlRef => {
    const start = tokens[at]?.start ?? source.length;
    const list = skip('[');
    const name = list ? reference().name : take();
    if (list) skip(']');
    const required = skip('!');
    const text = source.slice(start, tokens[at - 1]?.end).replace(/\s+/g, '');
    return { name, text, list, required };
  };
  const fields = (close: string): GraphqlField[] => {
    const found: GraphqlField[] = [];
    until(close, () => {
      const start = tokens[at]?.start ?? 0;
      const text = description();
      if (!isName(peek())) return;
      const name = take();
      const args = skip('(') ? fields(')') : [];
      if (!skip(':')) return;
      const type = reference();
      const defaultValue = skip('=') ? value() : undefined;
      const deprecated = directives();
      found.push({
        name,
        type,
        arguments: args,
        lines: { start: line(start), end: line(tokens[at - 1]?.end ?? start) },
        ...(text ? { description: text } : {}),
        ...(defaultValue !== undefined ? { defaultValue } : {}),
        ...(deprecated !== undefined ? { deprecated } : {}),
      });
    });
    return found;
  };

  while (at < tokens.length) {
    const text = description();
    skip('extend');
    const keyword = take();
    if (keyword === 'schema') {
      directives();
      if (skip('{'))
        until('}', () => {
          const operation = take();
          if (skip(':')) roots.set(operation, take());
        });
      continue;
    }
    const kind = KINDS[keyword];
    if (!kind || !isName(peek())) continue;
    const name = take();
    // An extension adds to the type, whichever of them comes first.
    const type = types.get(name) ?? {
      name,
      kind,
      fields: [],
      values: [],
      members: [],
      implements: [],
    };
    types.set(name, type);
    if (text) type.description = text;
    if (skip('implements'))
      do {
        skip('&');
        type.implements.push(take());
      } while (peek() === '&');
    directives();
    if (kind === 'union' && skip('='))
      do {
        skip('|');
        type.members.push(take());
      } while (peek() === '|');
    if (kind === 'enum' && skip('{'))
      until('}', () => {
        description();
        type.values.push(take());
        directives();
      });
    else if (skip('{')) type.fields.push(...fields('}'));
  }
  return {
    types,
    roots: [...roots]
      .map(([operation, type]) => ({ operation, type }))
      .filter(({ type }) => types.has(type)),
  };
}

/** The text of a string, or of a block string without the indentation that its lines share. */
function textOf(token: string): string {
  if (!token.startsWith('"""')) return token.slice(1, -1).replace(/\\(["\\/])/g, '$1');
  const lines = token.slice(3, -3).replaceAll('\\"""', '"""').split('\n');
  const indents = lines.slice(1).filter((line) => line.trim() !== '');
  const indent = Math.min(...indents.map((line) => line.length - line.trimStart().length));
  return lines
    .map((line, index) => (index === 0 ? line : line.slice(indent)))
    .join('\n')
    .trim();
}
