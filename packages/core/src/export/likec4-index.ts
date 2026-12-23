/**
 * The index of the views in an exported LikeC4 model (ADR 0005), which the viewer reads to link
 * to them. It lives apart from the export, so that the viewer's first load carries only this.
 */

export const LIKEC4_MANIFEST_VERSION = 1;

/** The LikeC4 views that were written, by what they show. */
export interface LikeC4Views {
  landscape: string;
  /** Missing when the model has too many components for one picture. */
  all?: string;
  /** Domain ID to view name. */
  domains: Record<string, string>;
  /** Component ID to view name. */
  components: Record<string, string>;
  /** Environment ID to view name. */
  environments: Record<string, string>;
  /** Flow ID to the name of the dynamic view of its usual way; empty in older indexes. */
  flows: Record<string, string>;
}

export interface LikeC4Manifest {
  manifestVersion: typeof LIKEC4_MANIFEST_VERSION;
  /** The dataset the views were made from; the viewer links only to views of its dataset. */
  datasetId: string;
  revision?: string;
  views: LikeC4Views;
}

/** The address of a view in a LikeC4 page built with hash history. */
export function likec4ViewHref(view: string): string {
  return `#/view/${view}/`;
}

/**
 * Reads a view index written by exportLikeC4. Undefined when the text is not an index of this
 * version, belongs to another dataset, or names views that are not plain names.
 */
export function parseLikeC4Manifest(text: string, datasetId: string): LikeC4Manifest | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isObject(value) || value['manifestVersion'] !== LIKEC4_MANIFEST_VERSION) return undefined;
  if (value['datasetId'] !== datasetId) return undefined;
  const views = value['views'];
  if (!isObject(views)) return undefined;
  const plain = (name: unknown): name is string =>
    typeof name === 'string' && /^[a-z0-9_]+$/i.test(name);
  const table = (field: string): Record<string, string> | undefined => {
    const entries = views[field];
    if (!isObject(entries)) return undefined;
    const result: Record<string, string> = Object.create(null) as Record<string, string>;
    for (const [key, name] of Object.entries(entries)) {
      if (!plain(name)) return undefined;
      result[key] = name;
    }
    return result;
  };
  const domains = table('domains');
  const components = table('components');
  const environments = table('environments');
  // Indexes written before flows were exported have no flows.
  const flows = views['flows'] === undefined ? {} : table('flows');
  const landscape = views['landscape'];
  const all = views['all'];
  if (!domains || !components || !environments || !flows || !plain(landscape)) return undefined;
  if (all !== undefined && !plain(all)) return undefined;
  const revision = value['revision'];
  return {
    manifestVersion: LIKEC4_MANIFEST_VERSION,
    datasetId,
    ...(typeof revision === 'string' ? { revision } : {}),
    views: {
      landscape,
      ...(all === undefined ? {} : { all }),
      domains,
      components,
      environments,
      flows,
    },
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
