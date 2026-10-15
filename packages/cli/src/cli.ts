import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import {
  assembleSource,
  buildModel,
  checkPart,
  exportLikeC4,
  hasParts,
  isPart,
  parseText,
  summarize,
  validateText,
  ViewerUrlError,
  type Dataset,
  type Diagnostic,
  type SourceHost,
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
  domain-map export likec4 <dataset> --output <directory> [--viewer-url <url>]

Commands:
  validate        Check a dataset (JSON or YAML) against the format and its semantic rules.
                  A source with parts is checked as the dataset it assembles; a part on its
                  own, with references to other parts as warnings.
  bundle          Build a self-contained dataset from a source: its parts joined and every
                  contentFile read, relative to the file that names it.
  export likec4   Write a valid dataset as a LikeC4 model (<dataset id>.c4) with an index of
                  its views (views.json), from which LikeC4 builds a page of its own.

Options:
  --previous <file>   Previous revision of the dataset; warns about IDs that disappeared.
  --output <path>     bundle: the dataset to write (.yaml, .yml or .json).
                      export: the directory to write the model and the view index to.
  --viewer-url <url>  export: where the DomainMap viewer runs, as an http(s) URL or a path
                      starting with /, ./ or ../; LikeC4 elements then link to their viewer pages.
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
        'viewer-url': { type: 'string' },
        format: { type: 'string', default: 'text' },
        strict: { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
    });
    const [command, ...rest] = positionals;
    if (values.help || command === undefined) {
      io.stdout(USAGE);
      return values.help ? EXIT.ok : EXIT.usage;
    }
    if (values.format !== 'text' && values.format !== 'json') {
      throw new UsageError(`unknown format '${values.format}' (use text or json)`);
    }
    const options = { format: values.format as OutputFormat, strict: values.strict };
    if (command === 'export') {
      const [target, file, ...extra] = rest;
      if (target !== 'likec4') {
        throw new UsageError(
          target === undefined
            ? 'export needs a format (likec4)'
            : `unknown export format '${target}' (use likec4)`,
        );
      }
      if (file === undefined) throw new UsageError('export likec4 needs a dataset');
      if (extra.length > 0) throw new UsageError(`unexpected argument '${extra[0]}'`);
      if (values.output === undefined) throw new UsageError('export likec4 needs --output <dir>');
      return exportCommand(io, file, {
        ...options,
        output: values.output,
        viewerUrl: values['viewer-url'],
      });
    }
    const [file, ...extra] = rest;
    if (file === undefined) throw new UsageError(`${command} needs a file`);
    if (extra.length > 0) throw new UsageError(`unexpected argument '${extra[0]}'`);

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
  const text = readText(file);
  const parsed = parseText(text);
  const value = parsed.ok ? parsed.parsed.value : undefined;
  const diagnostics = isPart(value)
    ? checkPart(file, text, HOST).diagnostics
    : hasParts(value) || hasContentFiles(value)
      ? assembleSource(file, text, HOST, previous ? { previous } : {}).diagnostics
      : validateText(text, previous ? { previous } : {}).diagnostics;
  io.stdout(formatDiagnostics(file, diagnostics, options.format));
  return exitCode(diagnostics, options.strict);
}

/** The files a source reaches, by paths relative to the working directory. */
const HOST: SourceHost = {
  resolve: (from, target) => join(dirname(from), target),
  relative: (from, path) =>
    relative(dirname(resolve(from)), resolve(path))
      .split(sep)
      .join('/'),
  list: (path) => {
    try {
      if (!statSync(path).isDirectory()) return undefined;
      return readdirSync(path)
        .filter((name) => /\.(ya?ml|json)$/i.test(name))
        .sort()
        .map((name) => join(path, name));
    } catch {
      return undefined;
    }
  },
  read: (path) => {
    try {
      return statSync(path).isFile() ? readFileSync(path, 'utf8') : undefined;
    } catch {
      return undefined;
    }
  },
};

function hasContentFiles(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const documents = (value as { documents?: unknown }).documents;
  return (
    Array.isArray(documents) &&
    documents.some((item) => typeof item === 'object' && item !== null && 'contentFile' in item)
  );
}

function bundleCommand(
  io: Io,
  source: string,
  options: CommonOptions & { output: string },
): number {
  const assembled = assembleSource(source, readText(source), HOST);
  io.stdout(formatDiagnostics(source, assembled.diagnostics, options.format));
  const code = exitCode(assembled.diagnostics, options.strict);
  if (code !== EXIT.ok || assembled.value === undefined)
    return code === EXIT.ok ? EXIT.problems : code;

  writeFileSync(options.output, serialize(assembled.value, source, options.output));
  if (options.format === 'text') io.stdout(`Wrote ${options.output}\n`);
  return EXIT.ok;
}

function exportCommand(
  io: Io,
  file: string,
  options: CommonOptions & { output: string; viewerUrl: string | undefined },
): number {
  const result = validateText(readText(file));
  io.stdout(formatDiagnostics(file, result.diagnostics, options.format));
  const code = exitCode(result.diagnostics, options.strict);
  if (code !== EXIT.ok || !result.dataset) return code === EXIT.ok ? EXIT.problems : code;

  let exported;
  try {
    exported = exportLikeC4(
      buildModel(result.dataset),
      options.viewerUrl === undefined ? {} : { viewerUrl: options.viewerUrl },
    );
  } catch (error) {
    if (error instanceof ViewerUrlError) throw new UsageError(`--viewer-url: ${error.message}`);
    throw error;
  }
  const name = `${exported.manifest.datasetId}.c4`;
  // LikeC4 reads every model in a folder and its subfolders, so another model there would be
  // read together with this one.
  const others = modelsIn(options.output).filter((file) => file !== name);
  if (others.length > 0)
    throw new UsageError(
      `--output already holds another LikeC4 model (${others.join(', ')}); use an empty directory`,
    );
  const model = join(options.output, name);
  const views = join(options.output, 'views.json');
  writeText(model, exported.source);
  writeText(views, `${JSON.stringify(exported.manifest, null, 2)}\n`);
  if (options.format === 'text') {
    io.stdout(`Wrote ${model} and ${views}\n`);
    for (const note of exported.notes) io.stdout(`Note: ${note}\n`);
  }
  return EXIT.ok;
}

/** The LikeC4 models in a directory and its subfolders, none when it does not exist. */
function modelsIn(directory: string): string[] {
  try {
    return readdirSync(directory, { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.(c4|likec4|like-c4)$/i.test(file))
      .map((file) => file.split('\\').join('/'))
      .sort();
  } catch {
    return [];
  }
}

function writeText(file: string, content: string): void {
  try {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  } catch (error) {
    const reason = (error as NodeJS.ErrnoException).code ?? 'unwritable';
    throw new FileError(`cannot write ${file} (${reason})`);
  }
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
