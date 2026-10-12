import elkApi, { type ELK, type ElkNode } from 'elkjs/lib/elk-api.js';
import workerUrl from 'elkjs/lib/elk-worker.min.js?url';

export type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api.js';

/** Lays out an ELK graph; diagrams take it as a parameter so that tests can run ELK directly. */
export type ElkLayout = (graph: ElkNode) => Promise<ElkNode>;

// workaround: elkjs is CommonJS; with Node16 module resolution TypeScript sees its default
// export as a property of the module. elkjs sets ELK.default = ELK, so this also holds at
// run time.
const ElkConstructor = elkApi.default;

let elk: ELK | undefined;

/**
 * Lays out in a web worker started from a file of the viewer, which the Content Security Policy
 * allows (worker-src 'self'), so that large layouts do not block the page.
 */
export const layoutInWorker: ElkLayout = (graph) => {
  elk ??= new ElkConstructor({ workerUrl });
  return elk.layout(graph);
};
