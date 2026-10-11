import type { DatasetModel } from '@domain-map/core';
import { parseHash } from '../app/router.ts';

/** A named link to a view, with its filters and options. */
export interface SavedView {
  id: string;
  name: string;
  /** The view's address, for example "#/component/ledger-service?env=production". */
  hash: string;
  createdAt: string;
}

/**
 * Saved views are kept apart from the dataset: in the browser and in an exportable overlay
 * file that refers to the dataset by its ID.
 */
export interface ViewOverlay {
  overlayVersion: 1;
  datasetId: string;
  views: SavedView[];
}

const STORAGE_PREFIX = 'domain-map:views:';

export function emptyOverlay(datasetId: string): ViewOverlay {
  return { overlayVersion: 1, datasetId, views: [] };
}

/** Browser storage is a convenience; it can be unavailable, so failures fall back to empty. */
export function loadOverlay(datasetId: string): ViewOverlay {
  try {
    const text = window.localStorage.getItem(STORAGE_PREFIX + datasetId);
    if (!text) return emptyOverlay(datasetId);
    return parseOverlay(text, datasetId).overlay ?? emptyOverlay(datasetId);
  } catch {
    return emptyOverlay(datasetId);
  }
}

export function storeOverlay(overlay: ViewOverlay): boolean {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + overlay.datasetId, JSON.stringify(overlay));
    return true;
  } catch {
    return false;
  }
}

export interface ParsedOverlay {
  overlay?: ViewOverlay;
  error?: string;
  warning?: string;
}

/** Reads an overlay file, accepting only well-formed views with in-app addresses. */
export function parseOverlay(text: string, datasetId: string): ParsedOverlay {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { error: 'The file is not valid JSON.' };
  }
  if (!isRecord(value) || value['overlayVersion'] !== 1 || !Array.isArray(value['views'])) {
    return { error: 'The file is not a DomainMap saved views file (overlayVersion 1).' };
  }
  const views = value['views'].filter(isSavedView);
  const result: ParsedOverlay = { overlay: { overlayVersion: 1, datasetId, views } };
  const source = value['datasetId'];
  if (typeof source === 'string' && source !== datasetId) {
    result.warning = `The views were saved for dataset '${source}', not '${datasetId}'.`;
  }
  if (views.length < value['views'].length) {
    result.warning = [result.warning, 'Some entries were skipped because they are malformed.']
      .filter(Boolean)
      .join(' ');
  }
  return result;
}

/** Adds imported views; a view with an ID that already exists replaces it. */
export function mergeOverlays(current: ViewOverlay, imported: ViewOverlay): ViewOverlay {
  const byId = new Map(current.views.map((view) => [view.id, view]));
  for (const view of imported.views) byId.set(view.id, view);
  return { ...current, views: [...byId.values()] };
}

/** Lists the objects a saved view refers to that this dataset does not contain. */
export function missingReferences(view: SavedView, model: DatasetModel): string[] {
  const route = parseHash(view.hash);
  const missing = (ids: (string | undefined)[], has: (id: string) => boolean) =>
    ids.filter((id): id is string => id !== undefined && !has(id));
  switch (route.name) {
    case 'component':
      return missing([route.id], (id) => model.components.has(id));
    case 'pair':
      return missing([route.first, route.second], (id) => model.components.has(id));
    case 'flow':
      return missing([route.id], (id) => model.flows.has(id));
    case 'contract':
      return missing([route.documentId], (id) => model.documents.has(id));
    case 'data':
      return [
        ...missing([route.storeId], (id) => model.dataStores.has(id)),
        ...missing([route.entityId], (id) => model.dataEntities.has(id)),
      ];
    default:
      return [];
  }
}

export function downloadOverlay(overlay: ViewOverlay): void {
  const blob = new Blob([`${JSON.stringify(overlay, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${overlay.datasetId}.views.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function isSavedView(value: unknown): value is SavedView {
  return (
    isRecord(value) &&
    typeof value['id'] === 'string' &&
    typeof value['name'] === 'string' &&
    typeof value['hash'] === 'string' &&
    value['hash'].startsWith('#/') &&
    typeof value['createdAt'] === 'string'
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
