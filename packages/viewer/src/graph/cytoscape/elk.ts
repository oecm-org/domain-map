import elkApi, { type ELK, type ElkNode } from 'elkjs/lib/elk-api.js';
import workerUrl from 'elkjs/lib/elk-worker.min.js?url';

// workaround: elkjs is CommonJS; with Node16 module resolution TypeScript sees its default
// export as a property of the module. elkjs sets ELK.default = ELK, so this also holds at
// run time.
const ElkConstructor = elkApi.default;

let elk: ELK | undefined;

/** Lays out in a web worker, so that large layouts do not block the page. */
export function layoutInWorker(graph: ElkNode): Promise<ElkNode> {
  elk ??= new ElkConstructor({ workerUrl });
  return elk.layout(graph);
}
