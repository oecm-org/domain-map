import type { Dataset } from '@domain-map/schema';
import { bundleSource } from './bundle.ts';
import { createDiagnostic, sortDiagnostics, type Diagnostic } from './diagnostics.ts';
import { isRecord } from './guards.ts';
import { parseText, type ParsedText } from './parse.ts';
import { joinPointer, parsePointer } from './pointer.ts';
import { COLLECTIONS } from './registry.ts';
import { validateDataset, type ValidationOptions } from './validate.ts';

/**
 * The files a source reaches. Paths are whatever the host uses to read them; diagnostics name
 * files by them.
 */
export interface SourceHost {
  /** The path of `target`, named in the file `from`, relative to that file's directory. */
  resolve(from: string, target: string): string;
  /** `path` relative to the directory of `from`, with forward slashes, for the dataset. */
  relative(from: string, path: string): string;
  /** The dataset files (.yaml, .yml, .json) of a directory in name order; undefined for a file. */
  list(path: string): string[] | undefined;
  /** The text of a file; undefined when it cannot be read. */
  read(path: string): string | undefined;
}

/** What the dataset records about a part it was assembled from. */
export interface PartSummary {
  /** Relative to the main source, with forward slashes. */
  path: string;
  name?: string;
  revision?: string;
  generatedAt?: string;
}

export interface AssembleResult {
  /** The assembled dataset, unless reading a file failed or a part is malformed. */
  value?: unknown;
  /** Present when the assembled dataset is structurally valid. */
  dataset?: Dataset;
  /** Located in the file each one is about, which `file` names. */
  diagnostics: Diagnostic[];
  parts: PartSummary[];
}

const PART_HEADER = new Set(['name', 'description', 'revision', 'generatedAt']);
const COLLECTION_KEYS = Object.keys(COLLECTIONS);

/** Whether a source is the main source of a dataset in parts. */
export function hasParts(value: unknown): boolean {
  return isRecord(value) && 'parts' in value;
}

/** Whether a file is one part of a dataset. */
export function isPart(value: unknown): boolean {
  return isRecord(value) && 'part' in value && !('dataset' in value);
}

/**
 * Assembles a dataset from its main source and the parts it lists, as `domain-map bundle` does:
 * the main source holds the dataset header and whatever the parts share, each part the objects
 * of one project; every document's `contentFile` is read relative to the file that names it.
 * The collections are joined in the order of the main source and its parts, and the result is
 * validated as one dataset. Diagnostics point at the file and line each problem comes from.
 */
export function assembleSource(
  mainPath: string,
  text: string,
  host: SourceHost,
  options: ValidationOptions = {},
): AssembleResult {
  const files = new Map<string, ParsedText>();
  const diagnostics: Diagnostic[] = [];
  const main = parseText(text);
  if (!main.ok) return { diagnostics: inFile(main.diagnostics, mainPath), parts: [] };
  files.set(mainPath, main.parsed);
  const source = main.parsed.value;

  if (!isRecord(source)) {
    // Validation reports what is wrong with a value that is not an object.
    return located(validateDataset(source, options).diagnostics, mainPath, files, []);
  }
  if ('part' in source)
    diagnostics.push(
      createDiagnostic('invalid-part', '/part', 'the main source has a dataset, not a part header'),
    );

  // The main source's own documents may name content files as well.
  const own = bundleSource(withoutKey(source, 'parts'), {
    readFile: (path) => host.read(host.resolve(mainPath, path)),
  });
  diagnostics.push(...inFile(own.diagnostics, mainPath));

  const entries = partEntries(source['parts'], diagnostics);
  const parts: { path: string; value: Record<string, unknown> }[] = [];
  const summaries: PartSummary[] = [];
  const seen = new Set<string>([mainPath]);
  for (const { entry, index } of entries) {
    const pointer = joinPointer('', 'parts', index);
    const target = host.resolve(mainPath, entry);
    const found = host.list(target) ?? (host.read(target) === undefined ? undefined : [target]);
    if (found === undefined) {
      diagnostics.push(createDiagnostic('invalid-part', pointer, `cannot read '${entry}'`));
      continue;
    }
    for (const path of found) {
      if (seen.has(path)) {
        if (path !== mainPath)
          diagnostics.push(
            createDiagnostic(
              'invalid-part',
              pointer,
              `'${host.relative(mainPath, path)}' is listed twice`,
            ),
          );
        continue;
      }
      seen.add(path);
      const part = readPart(path, host, String(source['specVersion']), diagnostics, files);
      if (!part) continue;
      parts.push({ path, value: part });
      const header = isRecord(part['part']) ? part['part'] : {};
      summaries.push({
        path: host.relative(mainPath, path),
        ...pick(header, ['name', 'revision', 'generatedAt']),
      });
    }
  }
  if (diagnostics.some((item) => item.severity === 'error'))
    return located(diagnostics, mainPath, files, summaries);

  // Join the collections, remembering where each object came from.
  const origins = new Map<string, { file: string; index: number }[]>();
  const merged: Record<string, unknown> = {};
  const header = isRecord(own.value) ? own.value : {};
  for (const [key, value] of Object.entries(header)) {
    if (!COLLECTION_KEYS.includes(key)) merged[key] = value;
  }
  if (isRecord(merged['dataset']) && summaries.length > 0)
    merged['dataset'] = { ...merged['dataset'], 'x-parts': summaries };
  for (const key of COLLECTION_KEYS) {
    if (header[key] !== undefined && !Array.isArray(header[key])) {
      // A collection that is not a list fails validation where the main source has it.
      merged[key] = header[key];
      continue;
    }
    const items: unknown[] = [];
    const from: { file: string; index: number }[] = [];
    const add = (value: unknown, file: string) => {
      if (!Array.isArray(value)) return;
      value.forEach((item, index) => {
        items.push(item);
        from.push({ file, index });
      });
    };
    add(header[key], mainPath);
    for (const part of parts) add(part.value[key], part.path);
    if (header[key] !== undefined || items.length > 0) {
      merged[key] = items;
      origins.set(key, from);
    }
  }

  const outcome = validateDataset(merged, options);
  const mapped = outcome.diagnostics.map((diagnostic) => toOrigin(diagnostic, mainPath, origins));
  return {
    value: merged,
    ...(outcome.dataset ? { dataset: outcome.dataset } : {}),
    ...located(mapped, mainPath, files, summaries),
  };
}

/**
 * Checks one part on its own, as `domain-map validate` does for a part: its header, its content
 * files and its objects. References to objects it does not hold are warnings, since another
 * part may hold them; everything else is checked as in a whole dataset.
 */
export function checkPart(path: string, text: string, host: SourceHost): AssembleResult {
  const files = new Map<string, ParsedText>();
  const diagnostics: Diagnostic[] = [];
  const parsed = parseText(text);
  if (!parsed.ok) return { diagnostics: inFile(parsed.diagnostics, path), parts: [] };
  files.set(path, parsed.parsed);
  const part = checkHeader(parsed.parsed.value, undefined, diagnostics);
  if (!part) return located(diagnostics, path, files, []);
  const bundled = bundleSource(part, {
    readFile: (relative) => host.read(host.resolve(path, relative)),
  });
  diagnostics.push(...bundled.diagnostics);
  if (diagnostics.some((item) => item.severity === 'error'))
    return located(diagnostics, path, files, []);

  const value = isRecord(bundled.value) ? bundled.value : {};
  const header = isRecord(value['part']) ? value['part'] : {};
  const dataset: Record<string, unknown> = {
    specVersion: value['specVersion'],
    dataset: { id: 'part', name: typeof header['name'] === 'string' ? header['name'] : 'Part' },
  };
  for (const key of COLLECTION_KEYS) if (key in value) dataset[key] = value[key];
  const outcome = validateDataset(dataset);
  const checked = outcome.diagnostics.map((diagnostic) =>
    diagnostic.code === 'unknown-reference'
      ? createDiagnostic(
          'reference-in-other-part',
          diagnostic.path,
          `${diagnostic.message}; it must be in the main source or another part`,
        )
      : diagnostic,
  );
  return located(checked, path, files, []);
}

/** The entries of `parts`: paths relative to the main source, never absolute or URLs. */
function partEntries(
  value: unknown,
  diagnostics: Diagnostic[],
): { entry: string; index: number }[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    diagnostics.push(
      createDiagnostic('invalid-part', '/parts', 'parts must be a list of files or directories'),
    );
    return [];
  }
  return value.flatMap((entry: unknown, index) => {
    if (typeof entry !== 'string' || !isPortablePath(entry)) {
      diagnostics.push(
        createDiagnostic(
          'invalid-part',
          joinPointer('', 'parts', index),
          'a part is a file or directory named relative to the main source',
        ),
      );
      return [];
    }
    return [{ entry, index }];
  });
}

function readPart(
  path: string,
  host: SourceHost,
  specVersion: string,
  diagnostics: Diagnostic[],
  files: Map<string, ParsedText>,
): Record<string, unknown> | undefined {
  const text = host.read(path);
  if (text === undefined) {
    diagnostics.push({
      ...createDiagnostic('invalid-part', '', `cannot read ${path}`),
      file: path,
    });
    return undefined;
  }
  const parsed = parseText(text);
  if (!parsed.ok) {
    diagnostics.push(...inFile(parsed.diagnostics, path));
    return undefined;
  }
  files.set(path, parsed.parsed);
  const found: Diagnostic[] = [];
  const part = checkHeader(parsed.parsed.value, specVersion, found);
  const bundled = part
    ? bundleSource(part, { readFile: (relative) => host.read(host.resolve(path, relative)) })
    : undefined;
  if (bundled) found.push(...bundled.diagnostics);
  diagnostics.push(...inFile(found, path));
  return bundled && isRecord(bundled.value) ? bundled.value : undefined;
}

/** Checks what makes a file a part: a header, the format version, and collections only. */
function checkHeader(
  value: unknown,
  specVersion: string | undefined,
  diagnostics: Diagnostic[],
): Record<string, unknown> | undefined {
  if (!isRecord(value)) {
    diagnostics.push(createDiagnostic('invalid-part', '', 'a part is an object of collections'));
    return undefined;
  }
  const before = diagnostics.length;
  const header = value['part'];
  if (!isRecord(header)) {
    diagnostics.push(
      createDiagnostic(
        'invalid-part',
        'part' in value ? '/part' : '',
        'a part starts with a part header, such as part: { name: Payments services }',
      ),
    );
  } else {
    for (const [key, item] of Object.entries(header)) {
      if (key.startsWith('x-')) continue;
      if (!PART_HEADER.has(key) || typeof item !== 'string')
        diagnostics.push(
          createDiagnostic(
            'invalid-part',
            joinPointer('', 'part', key),
            PART_HEADER.has(key)
              ? `${key} must be text`
              : `unknown field '${key}'; a part header has name, description, revision and generatedAt`,
          ),
        );
    }
  }
  if (specVersion !== undefined && value['specVersion'] !== specVersion)
    diagnostics.push(
      createDiagnostic(
        'invalid-part',
        'specVersion' in value ? '/specVersion' : '',
        `the part must name the format of the main source: specVersion: '${specVersion}'`,
      ),
    );
  for (const key of Object.keys(value)) {
    if (COLLECTION_KEYS.includes(key) && !Array.isArray(value[key]))
      diagnostics.push(
        createDiagnostic('invalid-part', joinPointer('', key), `${key} must be a list`),
      );
    if (key === 'specVersion' || key === 'part' || COLLECTION_KEYS.includes(key)) continue;
    diagnostics.push(
      createDiagnostic(
        'invalid-part',
        joinPointer('', key),
        key === 'dataset' || key === 'parts'
          ? `only the main source has ${key}`
          : `unknown field '${key}'; a part holds collections such as components and interactions`,
      ),
    );
  }
  return diagnostics.length === before ? value : undefined;
}

/** Points a diagnostic of the assembled dataset at the file and object it came from. */
function toOrigin(
  diagnostic: Diagnostic,
  mainPath: string,
  origins: Map<string, { file: string; index: number }[]>,
): Diagnostic {
  const place = (path: string): { file: string; path: string } => {
    const segments = parsePointer(path);
    const [key, index, ...rest] = segments ?? [];
    const from = key === undefined ? undefined : origins.get(key);
    if (!from || index === undefined || !/^\d+$/.test(index)) return { file: mainPath, path };
    const origin = from[Number(index)];
    if (!origin) return { file: mainPath, path };
    return { file: origin.file, path: joinPointer('', key ?? '', origin.index, ...rest) };
  };
  const at = place(diagnostic.path);
  const result: Diagnostic = { ...diagnostic, path: at.path, file: at.file };
  if (diagnostic.related) {
    const related = place(diagnostic.related.path);
    result.related = { path: related.path, file: related.file };
  }
  // Messages name other places by their path in the assembled dataset; name them in their file.
  result.message = diagnostic.message.replace(
    / at (\/[^\s]+)/g,
    (_match, path: string) => ` at ${place(path).path}`,
  );
  return result;
}

function inFile(diagnostics: readonly Diagnostic[], file: string): Diagnostic[] {
  return diagnostics.map((diagnostic) => ({
    ...diagnostic,
    file: diagnostic.file ?? file,
    ...(diagnostic.related
      ? { related: { ...diagnostic.related, file: diagnostic.related.file ?? file } }
      : {}),
  }));
}

/** Adds lines and columns from the file each diagnostic names, and sorts them by file. */
function located(
  diagnostics: readonly Diagnostic[],
  mainPath: string,
  files: Map<string, ParsedText>,
  parts: PartSummary[],
): AssembleResult {
  const order = [...files.keys()];
  const result = inFile(diagnostics, mainPath).map((diagnostic) => {
    const parsed = files.get(diagnostic.file ?? mainPath);
    if (parsed && diagnostic.line === undefined)
      Object.assign(diagnostic, parsed.locate(diagnostic.path));
    if (diagnostic.related && diagnostic.related.line === undefined) {
      const other = files.get(diagnostic.related.file ?? mainPath);
      if (other) Object.assign(diagnostic.related, other.locate(diagnostic.related.path));
    }
    return diagnostic;
  });
  // The main source first, then the parts in the order they were read.
  const byFile = new Map<string, Diagnostic[]>();
  for (const diagnostic of result) {
    const file = diagnostic.file ?? mainPath;
    byFile.set(file, [...(byFile.get(file) ?? []), diagnostic]);
  }
  const rank = (file: string) => (order.includes(file) ? order.indexOf(file) : order.length);
  const sorted = [...byFile.keys()].sort((a, b) => rank(a) - rank(b));
  return { diagnostics: sorted.flatMap((file) => sortDiagnostics(byFile.get(file) ?? [])), parts };
}

/** A relative path that works on every machine: no URL scheme, no drive, no leading slash. */
function isPortablePath(path: string): boolean {
  if (path === '' || path.includes('\0')) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(path)) return false;
  return !path.startsWith('/') && !path.startsWith('\\');
}

function withoutKey(value: Record<string, unknown>, key: string): Record<string, unknown> {
  const { [key]: _removed, ...rest } = value;
  return rest;
}

function pick(value: Record<string, unknown>, keys: readonly string[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of keys) if (typeof value[key] === 'string') result[key] = value[key];
  return result;
}
