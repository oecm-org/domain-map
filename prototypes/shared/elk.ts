import elkBundled from 'elkjs/lib/elk.bundled.js';
import type { ElkNode } from 'elkjs/lib/elk-api.js';

// workaround: elkjs is CommonJS; under Node16 module resolution TypeScript sees its default
// export as a property of the module, and elkjs sets ELK.default = ELK for exactly this.
const ElkConstructor = elkBundled.default;
const elk = new ElkConstructor();

/** Lays out on the main thread, which is quick enough for the demo dataset. */
export function layout(graph: ElkNode): Promise<ElkNode> {
  return elk.layout(graph);
}

export type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api.js';
