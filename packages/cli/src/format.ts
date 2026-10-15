import { summarize, type Diagnostic } from '@domain-map/core';

export type OutputFormat = 'text' | 'json';

/**
 * Formats diagnostics as editor-friendly text (file:line:column) or as JSON. A diagnostic names
 * its own file when the dataset was assembled from several; `file` is the one that was asked for.
 */
export function formatDiagnostics(
  file: string,
  diagnostics: readonly Diagnostic[],
  format: OutputFormat,
): string {
  const summary = summarize(diagnostics);
  if (format === 'json') {
    const valid = summary.errors === 0;
    return `${JSON.stringify({ file, valid, summary, diagnostics }, null, 2)}\n`;
  }

  const lines = diagnostics.map((diagnostic) => {
    const position =
      diagnostic.line === undefined ? '' : `:${diagnostic.line}:${diagnostic.column}`;
    const where = diagnostic.path === '' ? '' : `  at ${diagnostic.path}`;
    const own = diagnostic.file ?? file;
    let text = `${own}${position}  ${diagnostic.severity}  ${diagnostic.message}  [${diagnostic.code}]${where}`;
    const related = diagnostic.related;
    if (related?.line !== undefined)
      text += `\n    see ${related.file ?? own}:${related.line}:${related.column}`;
    return text;
  });
  lines.push(`${file}: ${describe(summary)}`);
  return `${lines.join('\n')}\n`;
}

function describe(summary: ReturnType<typeof summarize>): string {
  const count = (value: number, noun: string) => `${value} ${noun}${value === 1 ? '' : 's'}`;
  const parts = [count(summary.errors, 'error'), count(summary.warnings, 'warning')];
  if (summary.infos > 0) parts.push(count(summary.infos, 'note'));
  return summary.errors === 0 ? `valid (${parts.join(', ')})` : parts.join(', ');
}
