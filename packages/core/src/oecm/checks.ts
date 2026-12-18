import { SHAPES } from '@domain-map/schema';
import { createDiagnostic, type Diagnostic } from '../diagnostics.ts';
import { isRecord } from '../guards.ts';
import { joinPointer } from '../pointer.ts';
import { typeLabel, type EntityEntry, type EntityIndex } from './entities.ts';

/** The relationship types of the data module, with the entity types of their ends. */
const DATA_RELATIONSHIPS: Readonly<Record<string, { source: string[]; target: string[] }>> = {
  reads: { source: ['system', 'component'], target: ['data-store', 'table'] },
  writes: { source: ['system', 'component'], target: ['data-store', 'table'] },
};

/**
 * The checks of OECM that hold for every model, driven by the annotations of its schemas:
 * identifiers that name one entity, former identifiers, references and containment cycles.
 * They run on a model that follows the schemas.
 */
export function modelDiagnostics(model: Record<string, unknown>, index: EntityIndex): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];

  // A qualified identifier names exactly one entity, across all entity types.
  for (const entry of index.entries) {
    const first = index.byId.get(entry.id);
    if (first && first !== entry)
      diagnostics.push(
        createDiagnostic(
          'duplicate-id',
          entry.path,
          `ID '${entry.id}' is already used by the ${typeLabel(first.type)} at ${first.path}`,
          first.path,
        ),
      );
    if (index.namespace !== undefined && entry.key.includes('/'))
      diagnostics.push(
        createDiagnostic(
          'schema-violation',
          entry.path,
          `'${entry.key}' is not a local identifier; a model with a namespace has local keys`,
        ),
      );
  }

  // A former identifier is not the identifier of an entity, nor a former one of another.
  const claimed = new Map<string, EntityEntry>();
  for (const entry of index.entries)
    entry.formerIds.forEach((former, position) => {
      const path = joinPointer(entry.path, 'formerIds', position);
      const live = index.byId.get(former);
      const other = claimed.get(former);
      if (live) {
        diagnostics.push(
          createDiagnostic(
            'former-id-conflict',
            path,
            `former ID '${former}' is still used by the ${typeLabel(live.type)} at ${live.path}`,
            live.path,
          ),
        );
      } else if (other && other !== entry) {
        diagnostics.push(
          createDiagnostic(
            'former-id-conflict',
            path,
            `former ID '${former}' is also listed by the ${typeLabel(other.type)} at ${other.path}`,
            other.path,
          ),
        );
      } else {
        claimed.set(former, entry);
      }
    });

  // References, and the containment hierarchies they build.
  const parents = new Map<string, { target: string; path: string }[]>();
  const check = (reference: string, path: string, types: readonly string[]) => {
    const entry = index.resolve(reference);
    if (!entry) {
      diagnostics.push(
        createDiagnostic('unknown-reference', path, `unknown ID '${reference}'${expected(types)}`),
      );
      return undefined;
    }
    if (entry.id !== index.target(reference))
      diagnostics.push(
        createDiagnostic(
          'renamed-reference',
          path,
          `'${reference}' is a former ID of the ${typeLabel(entry.type)} '${entry.id}'; refer to it by its ID`,
          entry.path,
        ),
      );
    if (types.length > 0 && !types.includes(entry.type)) {
      diagnostics.push(
        createDiagnostic(
          'wrong-reference-type',
          path,
          `'${reference}' is ${typeLabel(entry.type, true)}${expected(types)}`,
          entry.path,
        ),
      );
      return undefined;
    }
    return entry;
  };

  const byPath = new Map(index.entries.map((entry) => [entry.path, entry]));
  const walk = (value: unknown, shapes: readonly number[], path: string, owner?: EntityEntry) => {
    for (const shapeIndex of shapes) {
      const shape = SHAPES[shapeIndex];
      if (!shape) continue;
      if (shape.r && typeof value === 'string') {
        const entry = check(value, path, shape.r);
        if (shape.c && owner && entry)
          parents.set(owner.id, [...(parents.get(owner.id) ?? []), { target: entry.id, path }]);
      }
      if (Array.isArray(value)) {
        if (shape.i)
          value.forEach((item, at) => walk(item, shape.i ?? [], joinPointer(path, at), owner));
        continue;
      }
      if (!isRecord(value)) continue;
      if (shape.k) {
        for (const [key, item] of Object.entries(value)) {
          const itemPath = joinPointer(path, key);
          walk(item, shape.a ?? [], itemPath, byPath.get(itemPath));
        }
        continue;
      }
      for (const [name, member] of Object.entries(value)) {
        const named = shape.p?.[name];
        const next = named ?? (name.startsWith('x-') ? undefined : shape.a);
        if (next) walk(member, next, joinPointer(path, name), owner);
      }
    }
  };
  walk(model, [0], '');

  // A relationship of a data type joins a system or component to a data store or table.
  const relationships = model['relationships'];
  if (isRecord(relationships))
    for (const [key, item] of Object.entries(relationships)) {
      if (!isRecord(item) || typeof item['type'] !== 'string') continue;
      const ends = DATA_RELATIONSHIPS[item['type']];
      if (!ends) continue;
      for (const end of ['source', 'target'] as const) {
        const reference = item[end];
        if (typeof reference !== 'string') continue;
        const entry = index.resolve(reference);
        if (entry && !ends[end].includes(entry.type))
          diagnostics.push(
            createDiagnostic(
              'wrong-reference-type',
              joinPointer('', 'relationships', key, end),
              `'${reference}' is ${typeLabel(entry.type, true)}; the ${end} of a '${item['type']}' relationship is ${ends[end].map((type) => typeLabel(type, true)).join(' or ')}`,
              entry.path,
            ),
          );
      }
    }

  diagnostics.push(...containmentCycles(parents, index));
  return diagnostics;
}

/** Reports each cycle of containment once, at the entity of the cycle that comes first. */
function containmentCycles(
  parents: ReadonlyMap<string, readonly { target: string; path: string }[]>,
  index: EntityIndex,
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const reported = new Set<string>();
  for (const entry of index.entries) {
    // Flows that run each other are reported by the checks of flows, as subflow cycles.
    if (reported.has(entry.id) || entry.type === 'flow') continue;
    // Follows every containment edge from the entity, depth first, until it comes back.
    const chain: { id: string; path: string }[] = [];
    const visited = new Set<string>();
    const search = (id: string): boolean => {
      for (const edge of parents.get(id) ?? []) {
        chain.push({ id, path: edge.path });
        if (edge.target === entry.id) return true;
        if (!visited.has(edge.target)) {
          visited.add(edge.target);
          if (search(edge.target)) return true;
        }
        chain.pop();
      }
      return false;
    };
    if (!search(entry.id)) continue;
    for (const link of chain) reported.add(link.id);
    const first = chain[0];
    if (!first) continue;
    diagnostics.push(
      createDiagnostic(
        'parent-cycle',
        first.path,
        `${typeLabel(entry.type)} '${entry.id}' is contained in itself: ${chain.map((link) => link.id).join(' -> ')} -> ${entry.id}`,
      ),
    );
  }
  return diagnostics;
}

function expected(types: readonly string[]): string {
  if (types.length === 0) return '';
  return ` (expected ${types.map((type) => typeLabel(type, true)).join(' or ')})`;
}
