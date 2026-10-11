import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import {
  bundleSource,
  locateDiagnostics,
  parseText,
  summarize,
  validateDataset,
  validateText,
  type Dataset,
  type Diagnostic,
} from '@domain-map/core';
import { stringify } from 'yaml';
import { formatDiagnostics, type OutputFormat } from './format.ts';

export interface Io {
  stdout(text: string): void;
  stderr(text: string): void;
}

/** Exit codes: 0 valid, 1 problems found, 2 usage or file errors. */
export const EXIT = { ok: 0, problems: 1, usage: 2 } as const;

const USAGE = `Usage:
  domain-map validate <dataset> [--previous <dataset>] [--format text|json] [--strict]
  domain-map bundle <source> --output <dataset> [--format text|json] [--strict]

Commands:
  validate   Check a dataset (JSON or YAML) against the format and its semantic rules.
  bundle     Build a self-contained dataset from a source whose documents use contentFile.

Options:
  --previous <file>   Previous revision of the dataset; warns about IDs that disappeared.
  --output <file>     Where bundle writes the dataset (.yaml, .yml or .json).
  --format <format>   How to print diagnostics: text (default) or json.
  --strict            Treat warnings as errors.
  --help              Show this help.

Exit codes: 0 valid, 1 problems found, 2 usage or file errors.
`;

class UsageError extends Error {}

export function run(argv: string[], io: Io): number {
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        previous: { type: 'string' },
        output: { type: 'string' },
        format: { type: 'string', default: 'text' },
        strict: { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
    });
    const [command, file, ...extra] = positionals;
    if (values.help || command === undefined) {
      io.stdout(USAGE);
      return values.help ? EXIT.ok : EXIT.usage;
    }
    if (values.format !== 'text' && values.format !== 'json') {
      throw new UsageError(`unknown format '${values.format}' (use text or json)`);
    }
    if (file === undefined) throw new UsageError(`${command} needs a file`);
    if (extra.length > 0) throw new UsageError(`unexpected argument '${extra[0]}'`);
    const options = { format: values.format as OutputFormat, strict: values.strict };

    switch (command) {
      case 'validate':
        return validateCommand(io, file, { ...options, previous: values.previous });
      case 'bundle':
        if (values.output === undefined) throw new UsageError('bundle needs --output <file>');
        return bundleCommand(io, file, { ...options, output: values.output });
      default:
        throw new UsageError(`unknown command '${command}'`);
    }
  } catch (error) {
    if (error instanceof UsageError || isNodeArgumentError(error)) {
      io.stderr(`domain-map: ${(error as Error).message}\n\n${USAGE}`);
      return EXIT.usage;
    }
    if (error instanceof FileError) {
      io.stderr(`domain-map: ${error.message}\n`);
      return EXIT.usage;
    }
    throw error;
  }
}

interface CommonOptions {
  format: OutputFormat;
  strict: boolean;
}

function validateCommand(
  io: Io,
  file: string,
  options: CommonOptions & { previous: string | undefined },
): number {
  let previous: Dataset | undefined;
  if (options.previous !== undefined) {
    const result = validateText(readText(options.previous));
    if (!result.dataset || result.summary.errors > 0) {
      io.stdout(formatDiagnostics(options.previous, result.diagnostics, options.format));
      io.stderr(`domain-map: the previous revision must be a valid dataset\n`);
      return EXIT.problems;
    }
    previous = result.dataset;
  }
  const result = validateText(readText(file), previous ? { previous } : {});
  io.stdout(formatDiagnostics(file, result.diagnostics, options.format));
  return exitCode(result.diagnostics, options.strict);
}

function bundleCommand(
  io: Io,
  source: string,
  options: CommonOptions & { output: string },
): number {
  const parsed = parseText(readText(source));
  if (!parsed.ok) {
    io.stdout(formatDiagnostics(source, parsed.diagnostics, options.format));
    return EXIT.problems;
  }

  const baseDirectory = dirname(resolve(source));
  const bundled = bundleSource(parsed.parsed.value, {
    readFile: (relativePath) => {
      const path = resolve(baseDirectory, relativePath);
      if (!path.startsWith(baseDirectory + sep)) return undefined;
      try {
        return readFileSync(path, 'utf8');
      } catch {
        return undefined;
      }
    },
  });
  const diagnostics =
    bundled.diagnostics.length > 0
      ? bundled.diagnostics
      : validateDataset(bundled.value).diagnostics;
  const located = locateDiagnostics(diagnostics, parsed.parsed);
  io.stdout(formatDiagnostics(source, located, options.format));
  const code = exitCode(located, options.strict);
  if (code !== EXIT.ok) return code;

  writeFileSync(options.output, serialize(bundled.value, source, options.output));
  if (options.format === 'text') io.stdout(`Wrote ${options.output}\n`);
  return EXIT.ok;
}

function serialize(value: unknown, source: string, output: string): string {
  if (extname(output).toLowerCase() === '.json') return `${JSON.stringify(value, null, 2)}\n`;
  const from = relative(dirname(resolve(output)), resolve(source))
    .split(sep)
    .join('/');
  const header = `# Generated by "domain-map bundle" from ${from}. Do not edit; edit the source instead.\n`;
  return (
    header + stringify(value, { lineWidth: 0, blockQuote: 'literal', aliasDuplicateObjects: false })
  );
}

function exitCode(diagnostics: readonly Diagnostic[], strict: boolean): number {
  const { errors, warnings } = summarize(diagnostics);
  return errors > 0 || (strict && warnings > 0) ? EXIT.problems : EXIT.ok;
}

class FileError extends Error {}

function readText(file: string): string {
  try {
    return readFileSync(file, 'utf8');
  } catch (error) {
    const reason = (error as NodeJS.ErrnoException).code ?? 'unreadable';
    throw new FileError(`cannot read ${file} (${reason})`);
  }
}

function isNodeArgumentError(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | undefined)?.code ?? '';
  return code.startsWith('ERR_PARSE_ARGS_');
}
