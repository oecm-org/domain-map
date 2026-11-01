import { neighborsOf, pickedComponents, type DatasetModel } from '@domain-map/core';
import { useMemo } from 'react';
import { useModel } from './dataset.tsx';
import { useRoute } from './router.ts';

/**
 * The map's own scope, picked by hand and kept in the address so that it can be linked: the
 * domains, systems and components it shows, and whether what they talk with stands around them.
 */
export interface MapScope {
  /** The IDs picked, as the address lists them. */
  ids: readonly string[];
  /** The components the map shows: those picked, and around them those they talk with. */
  componentIds: ReadonlySet<string>;
  /** The components shown only because something picked talks with them. */
  around: ReadonlySet<string>;
  /** IDs in the address that name no domain, system or component of this dataset. */
  unknown: readonly string[];
}

/** The IDs a `show` parameter lists. */
export function scopeIds(value: string | null): string[] {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/** The scope a list of IDs makes, with or without what they talk with. */
export function mapScope(model: DatasetModel, ids: readonly string[], around: boolean): MapScope {
  const picked = pickedComponents(model, ids);
  const neighbors = around ? neighborsOf(model, picked.componentIds) : new Set<string>();
  return {
    ids,
    componentIds: new Set([...picked.componentIds, ...neighbors]),
    around: neighbors,
    unknown: picked.unknown,
  };
}

/** The map's scope from the address, or undefined when it shows everything. */
export function useMapScope(): MapScope | undefined {
  const { model } = useModel();
  const { params } = useRoute();
  const show = params.get('show');
  const around = params.get('around') === '1';
  return useMemo(() => {
    const ids = scopeIds(show);
    return ids.length === 0 ? undefined : mapScope(model, ids, around);
  }, [model, show, around]);
}
