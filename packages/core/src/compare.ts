import { createDiagnostic, type Diagnostic } from './diagnostics.ts';
import { typeLabel, type EntityIndex } from './oecm/entities.ts';
import { joinPointer } from './pointer.ts';

/**
 * Warns about IDs of the previous revision that disappeared without being listed in the
 * formerIds of a renamed entity. Stable IDs keep links and saved views working.
 */
export function removedIdDiagnostics(previous: EntityIndex, current: EntityIndex): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  for (const entry of previous.byId.values()) {
    if (current.byId.has(entry.id) || current.byFormerId.has(entry.id)) continue;
    diagnostics.push(
      createDiagnostic(
        'removed-id',
        joinPointer('', entry.collection),
        `${typeLabel(entry.type)} '${entry.id}' from the previous revision no longer exists; if it was renamed, add '${entry.id}' to formerIds of its new version`,
      ),
    );
  }
  return diagnostics;
}
