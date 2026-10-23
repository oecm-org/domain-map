import { SPEC_VERSION, type Dataset } from '@domain-map/schema';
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
import { migrateDataset } from './migrate.ts';
import { parseText, type ParsedText } from './parse.ts';
import { referenceDiagnostics } from './references.ts';
import { buildRegistry } from './registry.ts';
import { ruleDiagnostics } from './rules.ts';
import { structuralDiagnostics } from './structural.ts';

export interface ValidationOptions {
  /** The previous revision of the dataset, to detect IDs that disappeared. */
  previous?: Dataset;
}

export interface ValidationResult {
  diagnostics: Diagnostic[];
  summary: DiagnosticSummary;
  /** Present when the dataset is structurally valid, even if semantic errors were found. */
  dataset?: Dataset;
}

/** Parses and validates dataset text (JSON or YAML) and adds line and column information. */
export function validateText(text: string, options: ValidationOptions = {}): ValidationResult {
  const parsed = parseText(text);
  if (!parsed.ok) return result(parsed.diagnostics);
  const outcome = validateDataset(parsed.parsed.value, options);
  return { ...outcome, diagnostics: locateDiagnostics(outcome.diagnostics, parsed.parsed) };
}

/**
 * Validates a parsed dataset: format version first, then structure, then semantic rules.
 * Semantic rules only run on structurally valid data.
 */
export function validateDataset(value: unknown, options: ValidationOptions = {}): ValidationResult {
  // A dataset of an older format is converted first, and says so.
  const migration = migrateDataset(value);
  const written = isRecord(value) ? String(value['specVersion']) : '';
  const changes =
    written === '0.1'
      ? 'a coverage level per component replaces the evidence of each fact, and flows have phases'
      : written === '0.2'
        ? 'the phases of flows are read from x-phases'
        : written === '0.5'
          ? 'nothing changes; a component with parts that do not run inside it can become a system'
          : 'nothing changes, as the newer formats only add fields';
  const notes = migration.migrated
    ? [
        createDiagnostic(
          'migrated-spec-version',
          '/specVersion',
          `the dataset is written in format ${written} and was read as ${SPEC_VERSION}: ${changes}`,
        ),
      ]
    : [];
  const version = specVersionDiagnostic(migration.value);
  if (version) return result([version]);

  const structural = structuralDiagnostics(migration.value);
  if (structural.length > 0) return result([...notes, ...structural]);

  const dataset = migration.value as Dataset;
  const { registry, diagnostics } = buildRegistry(dataset);
  diagnostics.push(...notes);
  diagnostics.push(
    ...referenceDiagnostics(dataset, registry),
    ...ruleDiagnostics(dataset, registry),
    ...documentDiagnostics(dataset),
  );
  if (options.previous) diagnostics.push(...removedIdDiagnostics(options.previous, dataset));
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

function specVersionDiagnostic(value: unknown): Diagnostic | undefined {
  if (!isRecord(value) || !('specVersion' in value)) return undefined;
  const version = value['specVersion'];
  if (version === SPEC_VERSION) return undefined;
  if (String(version) === SPEC_VERSION) {
    return createDiagnostic(
      'schema-violation',
      '/specVersion',
      `specVersion must be a string; write specVersion: '${SPEC_VERSION}'`,
    );
  }
  return createDiagnostic(
    'unsupported-spec-version',
    '/specVersion',
    `specVersion '${String(version)}' is not supported; this version of DomainMap reads ${SPEC_VERSION}`,
  );
}

function result(diagnostics: Diagnostic[], dataset?: Dataset): ValidationResult {
  const sorted = sortDiagnostics(diagnostics);
  const outcome: ValidationResult = { diagnostics: sorted, summary: summarize(sorted) };
  if (dataset) outcome.dataset = dataset;
  return outcome;
}
