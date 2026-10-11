import { createDiagnostic, type Diagnostic } from './diagnostics.ts';
import { isRecord } from './guards.ts';
import { joinPointer } from './pointer.ts';

export interface BundleOptions {
  /** Reads a file relative to the source file; returns undefined when it cannot be read. */
  readFile(relativePath: string): string | undefined;
}

export interface BundleResult {
  value: unknown;
  diagnostics: Diagnostic[];
}

/**
 * Turns a dataset source into a self-contained dataset: every document that names a
 * `contentFile` gets that file's text as its `content`. Only relative paths inside the
 * source directory are accepted, and nothing is ever fetched from the network.
 */
export function bundleSource(source: unknown, options: BundleOptions): BundleResult {
  if (!isRecord(source) || !Array.isArray(source['documents'])) {
    return { value: source, diagnostics: [] };
  }

  const diagnostics: Diagnostic[] = [];
  const documents = source['documents'].map((document: unknown, index: number) => {
    if (!isRecord(document) || !('contentFile' in document)) return document;
    const path = joinPointer('', 'documents', index, 'contentFile');
    const file = document['contentFile'];

    if (typeof file !== 'string' || !isSafeRelativePath(file)) {
      diagnostics.push(
        createDiagnostic(
          'invalid-content-file',
          path,
          'contentFile must be a relative path inside the directory of the source file',
        ),
      );
      return document;
    }
    if ('content' in document) {
      diagnostics.push(
        createDiagnostic(
          'invalid-content-file',
          path,
          'use either content or contentFile, not both',
        ),
      );
      return document;
    }
    const text = options.readFile(file);
    if (text === undefined) {
      diagnostics.push(createDiagnostic('invalid-content-file', path, `cannot read '${file}'`));
      return document;
    }
    // Keep the property order: content takes the place of contentFile.
    return Object.fromEntries(
      Object.entries(document).map(([key, value]) =>
        key === 'contentFile' ? ['content', text] : [key, value],
      ),
    );
  });

  return { value: { ...source, documents }, diagnostics };
}

function isSafeRelativePath(path: string): boolean {
  if (path === '' || path.includes('\0')) return false;
  // Rejects URL schemes and Windows drive letters.
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(path)) return false;
  if (path.startsWith('/') || path.startsWith('\\')) return false;
  return !path.split(/[\\/]/).includes('..');
}
