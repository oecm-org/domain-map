import type { Dataset } from '@domain-map/schema';
import { createDiagnostic, type Diagnostic } from './diagnostics.ts';
import { parsePointer, joinPointer } from './pointer.ts';
import { buildRegistry, entityLabel } from './registry.ts';

/**
 * Warns about IDs of the previous revision that disappeared without being listed in the
 * formerIds of a renamed object. Stable IDs keep links and saved views working.
 */
export function removedIdDiagnostics(previous: Dataset, current: Dataset): Diagnostic[] {
  const before = buildRegistry(previous).registry;
  const after = buildRegistry(current).registry;
  const diagnostics: Diagnostic[] = [];

  for (const entry of before.byId.values()) {
    if (after.byId.has(entry.id) || after.byFormerId.has(entry.id)) continue;
    const collection = parsePointer(entry.path)?.[0];
    diagnostics.push(
      createDiagnostic(
        'removed-id',
        collection === undefined ? '' : joinPointer('', collection),
        `${entityLabel(entry.type)} '${entry.id}' from the previous revision no longer exists; if it was renamed, add '${entry.id}' to formerIds of its new version`,
      ),
    );
  }
  return diagnostics;
}
