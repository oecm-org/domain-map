import { listFlowRenderer } from './ListFlowRenderer.tsx';
import type { FlowRenderer } from './renderer.ts';
import { swimlaneRenderer } from './swimlane/index.tsx';

/**
 * The flow renderers built into this viewer; the first one is the default. The list stays
 * available as the accessible view.
 */
export const FLOW_RENDERERS: readonly FlowRenderer[] = [listFlowRenderer, swimlaneRenderer];
