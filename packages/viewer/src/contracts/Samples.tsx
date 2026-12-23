import type { ReactNode } from 'react';
import type {
  ContractOperation as Operation,
  ContractOutcome as Outcome,
  ContractPayload as Payload,
} from '@domain-map/core';
import { exampleOf, exampleValue, placeOf } from './present.ts';

/** JSON with keys, strings, numbers and literals colored; nothing is interpreted as HTML. */
export function highlightJson(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern =
    /("(?:[^"\\]|\\.)*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/gi;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index;
    if (index > last) parts.push(text.slice(last, index));
    if (match[1] !== undefined) {
      parts.push(
        <span key={index} className={match[2] ? 'tok-key' : 'tok-string'}>
          {match[1]}
        </span>,
      );
      if (match[2]) parts.push(match[2]);
    } else if (match[3] !== undefined) {
      parts.push(
        <span key={index} className="tok-literal">
          {match[3]}
        </span>,
      );
    } else {
      parts.push(
        <span key={index} className="tok-number">
          {match[4]}
        </span>,
      );
    }
    last = index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export function pretty(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

/** A file payload as a CSV header and one made-up line. */
function csvSample(payload: Payload): string {
  const names = payload.fields.map((field) => field.name);
  const line = payload.fields.map((field) =>
    String(
      field.values?.[0] ??
        exampleValue(field.type === 'text column' ? 'string' : field.type, field.name),
    ),
  );
  return `${names.join(',')}\n${line.join(',')}`;
}

export interface Sample {
  /** The first lines, such as "POST /top-ups" and headers; plain text. */
  head: string;
  /** The body, as JSON text, or CSV for a file. */
  body?: string;
  /** "json" or "csv". */
  language: 'json' | 'csv';
  /** Whether the body comes from the document's own example. */
  written: boolean;
}

/** What a caller sends: the request line and headers, and an example body. */
export function requestSample(operation: Operation, exampleIndex = 0): Sample {
  const request = operation.request;
  const example =
    request && request.examples[exampleIndex]
      ? { value: request.examples[exampleIndex].value, written: true }
      : request
        ? exampleOf(request)
        : undefined;
  const headerLines = operation.parameters
    .filter((field) => field.location === 'header')
    .map((field) => `${field.name}: ${String(exampleValue(field.type, field.name))}`);
  switch (operation.kind) {
    case 'http': {
      let path = operation.path ?? '';
      const query: string[] = [];
      for (const field of operation.parameters) {
        const value = String(exampleValue(field.type, field.name));
        if (field.location === 'path') path = path.replace(`{${field.name}}`, value);
        if (field.location === 'query') query.push(`${field.name}=${encodeURIComponent(value)}`);
      }
      const lines = [
        `${(operation.method ?? 'get').toUpperCase()} ${path}${query.length ? `?${query.join('&')}` : ''}`,
        ...headerLines,
        ...(request?.mediaType ? [`Content-Type: ${request.mediaType}`] : []),
      ];
      return {
        head: lines.join('\n'),
        ...(example ? { body: pretty(example.value) } : {}),
        language: 'json',
        written: example?.written ?? false,
      };
    }
    case 'rpc':
    case 'graphql':
      return {
        head: `${placeOf(operation)}  ${request?.definition ?? ''}`.trim(),
        ...(example ? { body: pretty(example.value) } : {}),
        language: 'json',
        written: example?.written ?? false,
      };
    case 'send':
    case 'receive': {
      const headers = operation.parameters.length
        ? `\nHeaders: ${operation.parameters
            .map((field) => `${field.name}=${String(exampleValue(field.type, field.name))}`)
            .join(', ')}`
        : '';
      return {
        head: `${operation.kind === 'send' ? 'Send to' : 'Receive from'} ${placeOf(operation)}${operation.message ? ` · ${operation.message}` : ''}${headers}`,
        ...(example ? { body: pretty(example.value) } : {}),
        language: 'json',
        written: example?.written ?? false,
      };
    }
    case 'file':
      return {
        head: placeOf(operation),
        ...(request ? { body: csvSample(request) } : {}),
        language: 'csv',
        written: false,
      };
  }
}

/** What comes back for one outcome. */
export function responseSample(outcome: Outcome): Sample {
  const payload = outcome.payload;
  if (!payload)
    return {
      head: outcome.status === 'returns' ? 'Returns' : `${outcome.status} · no body`,
      language: 'json',
      written: false,
    };
  const example = exampleOf(payload);
  return {
    head:
      outcome.status === 'returns'
        ? `Returns ${payload.type}`
        : `${outcome.status}${payload.mediaType ? ` · ${payload.mediaType}` : ''}`,
    body: pretty(example.value),
    language: 'json',
    written: example.written,
  };
}

/** A sample in a code block. */
export function SampleCode({ sample, className }: { sample: Sample; className?: string }) {
  return (
    <pre className={`sample-code${className ? ` ${className}` : ''}`}>
      <span className="sample-head">{sample.head}</span>
      {sample.body !== undefined && (
        <>
          {'\n\n'}
          {sample.language === 'json' ? highlightJson(sample.body) : sample.body}
        </>
      )}
    </pre>
  );
}
