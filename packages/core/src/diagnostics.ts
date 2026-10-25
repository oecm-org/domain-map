export type Severity = 'error' | 'warning' | 'info';

/** Every diagnostic code with its severity. Codes are stable and documented in docs/diagnostics.md. */
export const DIAGNOSTIC_SEVERITY = {
  'parse-error': 'error',
  'duplicate-key': 'error',
  'unsupported-spec-version': 'error',
  'schema-violation': 'error',
  'duplicate-id': 'error',
  'duplicate-entry': 'error',
  'unknown-reference': 'error',
  'wrong-reference-type': 'error',
  'former-id-conflict': 'error',
  'parent-cycle': 'error',
  'subflow-cycle': 'error',
  'unknown-field': 'error',
  'unknown-phase-step': 'error',
  'invalid-doc-target': 'error',
  'unknown-doc-target': 'error',
  'document-parse-error': 'error',
  'invalid-content-file': 'error',
  'invalid-part': 'error',
  'conflicting-environments': 'error',
  'external-reference': 'warning',
  'broken-reference': 'warning',
  'self-interaction': 'warning',
  'removed-id': 'warning',
  'reference-in-other-part': 'warning',
  'phase-order': 'warning',
  'missing-domain': 'warning',
  'missing-targets': 'warning',
  'missing-contract': 'warning',
  'environment-mismatch': 'warning',
  'isolated-component': 'warning',
  'system-domain-mismatch': 'warning',
  'empty-system': 'warning',
  'uncovered-component': 'info',
  'system-candidate': 'info',
  'flow-without-phases': 'info',
  'migrated-spec-version': 'info',
} as const satisfies Record<string, Severity>;

export type DiagnosticCode = keyof typeof DIAGNOSTIC_SEVERITY;

export interface Location {
  /** 1-based line number. */
  line: number;
  /** 1-based column number. */
  column: number;
}

export interface RelatedLocation extends Partial<Location> {
  /** JSON Pointer to the related value. */
  path: string;
  /** The file it is in, when a dataset is assembled from several files. */
  file?: string;
}

export interface Diagnostic extends Partial<Location> {
  code: DiagnosticCode;
  severity: Severity;
  message: string;
  /** JSON Pointer to the offending value; an empty string is the document root. */
  path: string;
  /** Another place involved, for example the first use of a duplicate ID. */
  related?: RelatedLocation;
  /** The file it is in, when a dataset is assembled from several files. */
  file?: string;
}

export function createDiagnostic(
  code: DiagnosticCode,
  path: string,
  message: string,
  relatedPath?: string,
): Diagnostic {
  const result: Diagnostic = { code, severity: DIAGNOSTIC_SEVERITY[code], message, path };
  if (relatedPath !== undefined) result.related = { path: relatedPath };
  return result;
}

export interface DiagnosticSummary {
  errors: number;
  warnings: number;
  infos: number;
}

export function summarize(diagnostics: readonly Diagnostic[]): DiagnosticSummary {
  return {
    errors: diagnostics.filter((item) => item.severity === 'error').length,
    warnings: diagnostics.filter((item) => item.severity === 'warning').length,
    infos: diagnostics.filter((item) => item.severity === 'info').length,
  };
}

/** Orders diagnostics by position, then by path, so output follows the document. */
export function sortDiagnostics(diagnostics: Diagnostic[]): Diagnostic[] {
  return diagnostics.sort(
    (a, b) =>
      (a.line ?? Number.MAX_SAFE_INTEGER) - (b.line ?? Number.MAX_SAFE_INTEGER) ||
      (a.column ?? 0) - (b.column ?? 0) ||
      a.path.localeCompare(b.path),
  );
}
