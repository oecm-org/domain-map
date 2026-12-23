import { OECM_VERSIONS, type OecmModel } from '@domain-map/schema';
import { removedIdDiagnostics } from './compare.ts';
import {
  createDiagnostic,
  sortDiagnostics,
  summarize,
  type Diagnostic,
  type DiagnosticSummary,
} from './diagnostics.ts';
import { documentDiagnostics } from './documents.ts';
import { isRecord } from './guards.ts';
import { modelDiagnostics } from './oecm/checks.ts';
import { indexEntities } from './oecm/entities.ts';
import type { PointerMap } from './oecm/pointers.ts';
import { readModel } from './oecm/read.ts';
import { parseText, type ParsedText } from './parse.ts';
import { joinPointer } from './pointer.ts';
import { buildRegistry } from './registry.ts';
import { ruleDiagnostics } from './rules.ts';
import { structuralDiagnostics } from './structural.ts';
import type { Dataset } from './view/types.ts';

export interface ValidationOptions {
  /** The previous revision of the model, as parsed, to detect IDs that disappeared. */
  previous?: unknown;
}

export interface ValidationResult {
  diagnostics: Diagnostic[];
  summary: DiagnosticSummary;
  /**
   * The view model of the model, present when the model follows the schemas, even if other
   * errors were found.
   */
  dataset?: Dataset;
}

/** Parses and validates model text (JSON or YAML) and adds line and column information. */
export function validateText(text: string, options: ValidationOptions = {}): ValidationResult {
  const parsed = parseText(text);
  if (!parsed.ok) return result(parsed.diagnostics);
  const outcome = validateModel(parsed.parsed.value, options);
  return { ...outcome, diagnostics: locateDiagnostics(outcome.diagnostics, parsed.parsed) };
}

/**
 * Validates a parsed OECM model: its version first, then that it is one resolved document, then
 * the schemas, then the checks of OECM, then the checks of DomainMap on its view model. The
 * checks after the schemas only run on a model that follows them.
 */
export function validateModel(value: unknown, options: ValidationOptions = {}): ValidationResult {
  const version = versionDiagnostic(value);
  if (version) return result([version]);
  const unresolved = unresolvedDiagnostics(value);
  if (unresolved.length > 0) return result(unresolved);

  const structural = structuralDiagnostics(value);
  if (structural.length > 0) return result(structural);

  const record = value as Record<string, unknown>;
  const model = value as OecmModel;
  const index = indexEntities(record);
  const diagnostics = modelDiagnostics(record, index);
  const read = readModel(model, index);
  const dataset = read.dataset;
  diagnostics.push(...read.diagnostics);

  const { registry } = buildRegistry(dataset);
  const viewDiagnostics = [...ruleDiagnostics(dataset, registry), ...documentDiagnostics(dataset)];
  diagnostics.push(...viewDiagnostics.map((diagnostic) => toModel(diagnostic, read.pointers)));
  if (options.previous !== undefined && isRecord(options.previous))
    diagnostics.push(...removedIdDiagnostics(indexEntities(options.previous), index));
  return result(diagnostics, dataset);
}

/** Adds positions to diagnostics (and their related locations) and sorts them. */
export function locateDiagnostics(diagnostics: Diagnostic[], parsed: ParsedText): Diagnostic[] {
  for (const diagnostic of diagnostics) {
    if (diagnostic.line === undefined) Object.assign(diagnostic, parsed.locate(diagnostic.path));
    if (diagnostic.related && diagnostic.related.line === undefined) {
      Object.assign(diagnostic.related, parsed.locate(diagnostic.related.path));
    }
  }
  return sortDiagnostics(diagnostics);
}

/** Moves a diagnostic of the view model to the place of the model it comes from. */
function toModel(diagnostic: Diagnostic, pointers: PointerMap): Diagnostic {
  const moved: Diagnostic = { ...diagnostic, path: pointers.toModel(diagnostic.path) };
  if (diagnostic.related)
    moved.related = { ...diagnostic.related, path: pointers.toModel(diagnostic.related.path) };
  return moved;
}

/** The versions in words, and the one that messages give as an example: the earliest. */
const VERSIONS = OECM_VERSIONS.join(' and ');
const [FIRST_VERSION] = OECM_VERSIONS;

function versionDiagnostic(value: unknown): Diagnostic | undefined {
  if (!isRecord(value)) {
    return createDiagnostic('schema-violation', '', 'an OECM model must be an object');
  }
  if (!('oecm' in value)) {
    if ('specVersion' in value)
      return createDiagnostic(
        'unsupported-version',
        '/specVersion',
        `this is a dataset of DomainMap ${String(value['specVersion'])}; DomainMap now reads OECM ${VERSIONS} models: write the model in OECM, with oecm: '${FIRST_VERSION}'`,
      );
    return createDiagnostic(
      'missing-version',
      '',
      `missing 'oecm': an OECM model states its version, such as oecm: '${FIRST_VERSION}'`,
    );
  }
  const version = value['oecm'];
  const versions: readonly string[] = OECM_VERSIONS;
  if (typeof version === 'string' && versions.includes(version)) return undefined;
  // YAML reads an unquoted 1.0 as the number 1.
  const meant = versions.find((item) => version === Number(item));
  if (meant !== undefined)
    return createDiagnostic(
      'schema-violation',
      '/oecm',
      `oecm must be a string; write oecm: '${meant}'`,
    );
  return createDiagnostic(
    'unsupported-version',
    '/oecm',
    `OECM version '${String(version)}' is not supported; this version of DomainMap reads ${VERSIONS}`,
  );
}

/**
 * DomainMap reads one resolved document: includes and nested models are resolved by an OECM
 * tool first, which writes the normalized form.
 */
function unresolvedDiagnostics(value: unknown): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const hint =
    "resolve the model first, for example with 'oecm export --format oecm' of the OECM tooling";
  if (isRecord(value) && 'models' in value)
    diagnostics.push(
      createDiagnostic('unresolved-model', '/models', `the model nests other models; ${hint}`),
    );
  const walk = (node: unknown, path: string) => {
    if (Array.isArray(node)) {
      node.forEach((item, index) => walk(item, joinPointer(path, index)));
      return;
    }
    if (!isRecord(node)) return;
    for (const [key, item] of Object.entries(node)) {
      if (key.startsWith('x-')) continue;
      if (key === '$include' || key === '$includeText') {
        diagnostics.push(
          createDiagnostic(
            'unresolved-model',
            joinPointer(path, key),
            `the model includes '${String(item)}', which DomainMap does not read; ${hint}`,
          ),
        );
        continue;
      }
      if (path === '' && key === 'models') continue;
      walk(item, joinPointer(path, key));
    }
  };
  walk(value, '');
  return diagnostics;
}

function result(diagnostics: Diagnostic[], dataset?: Dataset): ValidationResult {
  const sorted = sortDiagnostics(diagnostics);
  const outcome: ValidationResult = { diagnostics: sorted, summary: summarize(sorted) };
  if (dataset) outcome.dataset = dataset;
  return outcome;
}
