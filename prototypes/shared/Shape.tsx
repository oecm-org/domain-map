import type { ReactNode } from 'react';
import type { Field, Payload } from './contracts.ts';

/**
 * A payload drawn as the JSON it stands for, with the type of each value in place of the
 * value: what a developer would send or get back. Examples from the document are shown as
 * they are.
 */
export function PayloadShape({ payload }: { payload: Payload }) {
  const lines: ReactNode[] = [];
  if (payload.fields.length === 0) {
    lines.push(<span className="shape-type">{payload.type || 'no body'}</span>);
  } else {
    const list = payload.type.startsWith('array of') || payload.type.startsWith('stream of');
    if (list) lines.push('[');
    objectLines(pad(list ? 1 : 0), payload.fields, list ? 1 : 0, lines, '');
    if (list) lines.push(']');
  }
  return (
    <pre className="shape">
      {lines.map((line, index) => (
        <span key={index} className="shape-line">
          {line}
          {'\n'}
        </span>
      ))}
    </pre>
  );
}

/** An example value from the document, as JSON. */
export function ExampleValue({ value }: { value: unknown }) {
  return <pre className="shape shape-example">{JSON.stringify(value, null, 2)}</pre>;
}

const pad = (depth: number) => '  '.repeat(depth);

/** An object: the opening brace after the prefix, one line per field, the closing brace. */
function objectLines(
  prefix: ReactNode,
  fields: readonly Field[],
  depth: number,
  lines: ReactNode[],
  trailing: string,
) {
  lines.push(
    <>
      {prefix}
      {'{'}
    </>,
  );
  fields.forEach((field, index) =>
    fieldLines(field, depth + 1, lines, index === fields.length - 1),
  );
  lines.push(`${pad(depth)}}${trailing}`);
}

function fieldLines(field: Field, depth: number, lines: ReactNode[], last: boolean) {
  const key = (
    <>
      {pad(depth)}
      <span className="shape-key">"{field.name}"</span>
      {field.required ? <span className="shape-required">*</span> : null}:{' '}
    </>
  );
  const comma = last ? '' : ',';
  if (field.children.length === 0) {
    lines.push(
      <>
        {key}
        <span className="shape-type">{valueText(field)}</span>
        {comma}
      </>,
    );
  } else if (field.type.startsWith('array of')) {
    lines.push(<>{key}[</>);
    objectLines(pad(depth + 1), field.children, depth + 1, lines, '');
    lines.push(`${pad(depth)}]${comma}`);
  } else if (field.type.startsWith('map of')) {
    // A map holds one such object per key.
    lines.push(
      <>
        {key}
        {'{'}
      </>,
    );
    objectLines(
      <>
        {pad(depth + 1)}
        <span className="shape-key">"&lt;key&gt;"</span>:{' '}
      </>,
      field.children,
      depth + 1,
      lines,
      '',
    );
    lines.push(`${pad(depth)}}${comma}`);
  } else {
    objectLines(key, field.children, depth, lines, comma);
  }
}

function valueText(field: Field): string {
  if (field.recursive) return `${field.type} …`;
  // A list of plain values shows one of them in brackets.
  const list = /^array of (.+)$/.exec(field.type);
  const one = (type: string) => {
    if (field.values && field.values.length > 0) return field.values.join(' | ');
    const format = /^string \((.+)\)$/.exec(type);
    return format ? `<${format[1]}>` : `<${type}>`;
  };
  return list ? `[${one(list[1] ?? '')}]` : one(field.type);
}
