import { isMap, isScalar, isSeq, LineCounter, parseDocument, type Document, type Node } from 'yaml';
import { createDiagnostic, type Diagnostic, type Location } from './diagnostics.ts';
import { parsePointer } from './pointer.ts';

/** Limits alias expansion, which protects against "billion laughs" style inputs. */
const MAX_ALIAS_COUNT = 100;

export interface ParsedText {
  value: unknown;
  /**
   * Returns the position of the value at a JSON Pointer. For object properties this is the
   * position of the key. Falls back to the closest existing ancestor.
   */
  locate(path: string): Location | undefined;
}

export type ParseResult =
  { ok: true; parsed: ParsedText } | { ok: false; diagnostics: Diagnostic[] };

/**
 * Parses JSON or YAML text. YAML 1.2 is a superset of JSON, so one parser serves both and
 * gives positions for diagnostics. Duplicate keys and unknown tags are errors.
 */
export function parseText(text: string): ParseResult {
  const lineCounter = new LineCounter();
  const document = parseDocument(text, {
    lineCounter,
    prettyErrors: false,
    schema: 'core',
    uniqueKeys: true,
  });

  const problems = [...document.errors, ...document.warnings];
  if (problems.length > 0) {
    return {
      ok: false,
      diagnostics: problems.map((problem) => {
        const [start] = problem.pos;
        const result =
          problem.code === 'DUPLICATE_KEY'
            ? createDiagnostic('duplicate-key', '', `duplicate key '${keyAt(text, start)}'`)
            : createDiagnostic('parse-error', '', firstLine(problem.message));
        const position = lineCounter.linePos(start);
        return Object.assign(result, { line: position.line, column: position.col });
      }),
    };
  }

  let value: unknown;
  try {
    value = document.toJS({ maxAliasCount: MAX_ALIAS_COUNT });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, diagnostics: [createDiagnostic('parse-error', '', message)] };
  }

  return {
    ok: true,
    parsed: { value, locate: (path) => locate(document, lineCounter, path) },
  };
}

/** Reads the (possibly quoted) mapping key that starts at an offset. */
function keyAt(text: string, offset: number): string {
  const match = /^("([^"]*)"|'([^']*)'|[^:\s,{}[\]]+)/.exec(text.slice(offset));
  return match?.[2] ?? match?.[3] ?? match?.[1] ?? '';
}

/** The first line of a parser message, without the trailing colon that introduces a code frame. */
export function firstLine(message: string): string {
  return (message.split('\n')[0] ?? message).replace(/:\s*$/, '');
}

function locate(document: Document, lineCounter: LineCounter, path: string): Location | undefined {
  const segments = parsePointer(path) ?? [];
  let node: unknown = document.contents;
  let offset = (document.contents as Node | null)?.range?.[0];

  for (const segment of segments) {
    if (isMap(node)) {
      const pair = node.items.find(
        (item) => isScalar(item.key) && String(item.key.value) === segment,
      );
      if (!pair) break;
      offset = (pair.key as Node).range?.[0] ?? offset;
      node = pair.value;
    } else if (isSeq(node)) {
      const item = node.items[Number(segment)] as Node | undefined;
      if (!item) break;
      offset = item.range?.[0] ?? offset;
      node = item;
    } else {
      break;
    }
  }

  if (offset === undefined) return undefined;
  const position = lineCounter.linePos(offset);
  return { line: position.line, column: position.col };
}
