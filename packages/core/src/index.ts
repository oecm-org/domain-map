export { SPEC_VERSION } from '@domain-map/schema';
export type * from '@domain-map/schema';
export { bundleSource, type BundleOptions, type BundleResult } from './bundle.ts';
export {
  DIAGNOSTIC_SEVERITY,
  summarize,
  type Diagnostic,
  type DiagnosticCode,
  type DiagnosticSummary,
  type Location,
  type RelatedLocation,
  type Severity,
} from './diagnostics.ts';
export { inspectDocument, type InspectedDocument, type TargetIndex } from './documents.ts';
export {
  exportLikeC4,
  LIKEC4_WAYS_PER_FLOW,
  likec4Name,
  ViewerUrlError,
  type LikeC4Export,
  type LikeC4ExportOptions,
} from './export/likec4.ts';
export {
  LIKEC4_MANIFEST_VERSION,
  likec4ViewHref,
  parseLikeC4Manifest,
  type LikeC4Manifest,
  type LikeC4Views,
} from './export/likec4-index.ts';
export { DATASET_META, pageWithDataset, ViewerPageError } from './export/viewer-page.ts';
export { extensionsOf } from './extensions.ts';
export {
  parseInline,
  parseMarkdown,
  safeHref,
  type Block as MarkdownBlock,
  type Inline as MarkdownInline,
} from './formats/markdown.ts';
export * from './model/index.ts';
export { parseText, type ParsedText, type ParseResult } from './parse.ts';
export {
  assembleSource,
  checkPart,
  hasParts,
  isPart,
  type AssembleResult,
  type PartSummary,
  type SourceHost,
} from './parts.ts';
export { escapeSegment, joinPointer, parsePointer, resolvePointer } from './pointer.ts';
export {
  locateDiagnostics,
  validateDataset,
  validateText,
  type ValidationOptions,
  type ValidationResult,
} from './validate.ts';
