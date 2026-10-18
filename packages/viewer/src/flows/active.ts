import { listFlowRenderer } from './ListFlowRenderer.tsx';
import type { FlowRenderer } from './renderer.ts';
import { routeRenderer } from './route/index.tsx';
import { sequenceRenderer } from './sequence/index.tsx';
import { swimlaneRenderer } from './swimlane/index.tsx';

/**
 * The flow renderers built into this viewer; the first one is the default. The list stays
 * available as the accessible view.
 */
export const FLOW_RENDERERS: readonly FlowRenderer[] = [
  routeRenderer,
  swimlaneRenderer,
  sequenceRenderer,
  listFlowRenderer,
];
