import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  buildModel,
  exportLikeC4,
  pageWithDataset,
  parseIntegrations,
  parseText,
  summarize,
  validateText,
  ViewerPageError,
  ViewerUrlError,
  type Diagnostic,
  type Integration,
} from '@domain-map/core';
import { formatDiagnostics, type OutputFormat } from './format.ts';

export interface Io {
  stdout(text: string): void;
  stderr(text: string): void;
}

/** Exit codes: 0 valid, 1 problems found, 2 usage or file errors. */
export const EXIT = { ok: 0, problems: 1, usage: 2 } as const;

const USAGE = `Usage:
  domain-map validate <model> [--previous <model>] [--format text|json] [--strict]
  domain-map export likec4 <model> --output <directory> [--viewer-url <url>]
  domain-map site <model> --output <directory> [--viewer <directory>] [--likec4 <directory>]
                  [--integrations <file>]

A model is one OECM 1.0 or 1.1 document (JSON or YAML) without includes or nested models, such as
the normalized form that an OECM tool writes.

Commands:
  validate        Check a model against the OECM schemas, the rules of OECM and the checks
                  of DomainMap.
  export likec4   Write a valid model as a LikeC4 model (<model id>.c4) with an index of its
                  views (views.json), from which LikeC4 builds a page of its own.
  site            Write a static site that opens one model on its own: the built viewer and
                  the model, without the start page and the demos. Any web server can serve
                  the directory as it is.

Options:
  --previous <file>   Previous revision of the model; warns about IDs that disappeared.
  --output <path>     export: the directory to write the LikeC4 model and the view index to.
                      site: the directory to write the site to; it must be empty, missing or
                      a site written before, which is then replaced.
  --viewer <dir>      site: the built viewer (default: packages/viewer/dist).
  --likec4 <dir>      site: a built LikeC4 page to serve under likec4/ next to the viewer.
  --integrations <file>
                      site: the learning apps the glossary offers its terms to, as JSON
                      ({"integrations": [{"title", "url", "format"}]}) instead of the viewer's
                      list; an empty list offers none.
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
        viewer: { type: 'string' },
        likec4: { type: 'string' },
        integrations: { type: 'string' },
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
      if (file === undefined) throw new UsageError('export likec4 needs a model');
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
      case 'site':
        if (values.output === undefined) throw new UsageError('site needs --output <directory>');
        return siteCommand(io, file, {
          ...options,
          output: values.output,
          viewer: values.viewer ?? DEFAULT_VIEWER,
          likec4: values.likec4,
          integrations: values.integrations,
        });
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
  let previous: unknown;
  if (options.previous !== undefined) {
    const result = validateText(readText(options.previous));
    if (!result.dataset || result.summary.errors > 0) {
      io.stdout(formatDiagnostics(options.previous, result.diagnostics, options.format));
      io.stderr(`domain-map: the previous revision must be a valid model\n`);
      return EXIT.problems;
    }
    const parsed = parseText(readText(options.previous));
    previous = parsed.ok ? parsed.parsed.value : undefined;
  }
  const diagnostics = validateText(
    readText(file),
    previous === undefined ? {} : { previous },
  ).diagnostics;
  io.stdout(formatDiagnostics(file, diagnostics, options.format));
  return exitCode(diagnostics, options.strict);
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

/** Where the viewer is built in this repository. */
export const DEFAULT_VIEWER = resolve(import.meta.dirname, '..', '..', 'viewer', 'dist');

/** The file of a site that holds its model, next to the viewer's page. */
export const SITE_DATASET = 'dataset.json';

/** The file next to the viewer's page that lists the glossary's learning apps (ADR 0020). */
export const SITE_INTEGRATIONS = 'integrations.json';

/** The demo models of a viewer build, which a site leaves out. */
const DEMO_FILE = /\.oecm-[\w-]+\.ya?ml$/;

function siteCommand(
  io: Io,
  file: string,
  options: CommonOptions & {
    output: string;
    viewer: string;
    likec4: string | undefined;
    integrations: string | undefined;
  },
): number {
  const page = readViewerPage(options.viewer);
  if (options.likec4 !== undefined && !existsSync(join(options.likec4, 'index.html')))
    throw new UsageError(`--likec4: no LikeC4 page in ${options.likec4}`);
  const integrations =
    options.integrations === undefined ? undefined : readIntegrations(options.integrations);
  const previous = previousSite(options.output);

  const text = readText(file);
  const result = validateText(text);
  io.stdout(formatDiagnostics(file, result.diagnostics, options.format));
  const code = exitCode(result.diagnostics, options.strict);
  const parsed = parseText(text);
  if (code !== EXIT.ok || !result.dataset || !parsed.ok)
    return code === EXIT.ok ? EXIT.problems : code;

  try {
    // A site written before is replaced only once the new model passed its checks.
    for (const name of previous) rmSync(join(options.output, name), { recursive: true });
    cpSync(options.viewer, options.output, {
      recursive: true,
      filter: (path) => !DEMO_FILE.test(path),
    });
    if (options.likec4 !== undefined)
      cpSync(options.likec4, join(options.output, 'likec4'), { recursive: true });
  } catch (error) {
    const reason = (error as NodeJS.ErrnoException).code ?? 'unwritable';
    throw new FileError(`cannot write ${options.output} (${reason})`);
  }
  writeText(join(options.output, SITE_DATASET), JSON.stringify(parsed.parsed.value));
  if (integrations !== undefined)
    writeText(
      join(options.output, SITE_INTEGRATIONS),
      `${JSON.stringify({ integrations }, null, 2)}\n`,
    );
  writeText(join(options.output, 'index.html'), pageWithDataset(page, SITE_DATASET));
  if (options.format === 'text')
    io.stdout(
      `Wrote ${options.output}; serve it with a web server, since a page opened from the disk ` +
        `cannot read its model\n`,
    );
  return EXIT.ok;
}

/** The learning apps of an --integrations file; any entry that cannot be used is an error. */
function readIntegrations(file: string): Integration[] {
  const { integrations, problems } = parseIntegrations(readText(file));
  if (problems.length > 0) throw new UsageError(`--integrations ${file}: ${problems.join('; ')}`);
  return integrations;
}

/** The page of a built viewer, checked to be one a site can be made from. */
function readViewerPage(viewer: string): string {
  let page: string;
  try {
    page = readFileSync(join(viewer, 'index.html'), 'utf8');
  } catch {
    throw new FileError(`no built viewer in ${viewer}; run "npm run viewer:build" first`);
  }
  try {
    pageWithDataset(page, SITE_DATASET);
  } catch (error) {
    if (error instanceof ViewerPageError)
      throw new FileError(`${viewer} holds no DomainMap viewer of this version (${error.message})`);
    throw error;
  }
  return page;
}

/**
 * The entries of a site written before, which a new one replaces; none for a missing or empty
 * directory. Hidden entries, such as a Git checkout's .git, are kept. A directory holding
 * anything else is refused rather than overwritten.
 */
function previousSite(output: string): string[] {
  let entries: string[];
  try {
    entries = readdirSync(output).filter((name) => !name.startsWith('.'));
  } catch {
    return [];
  }
  if (entries.length > 0 && !(entries.includes(SITE_DATASET) && entries.includes('index.html')))
    throw new UsageError(
      `--output ${output} holds other files; use an empty directory or a site written before`,
    );
  return entries;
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
