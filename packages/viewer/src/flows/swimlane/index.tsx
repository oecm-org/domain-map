import { lazy, Suspense } from 'react';
import {
  FLOW_RENDERER_API_VERSION,
  type FlowRenderer,
  type FlowRendererProps,
} from '../renderer.ts';

// The chart loads only when it is shown.
const Chart = lazy(() => import('./Swimlane.tsx'));

function LazySwimlane(props: FlowRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the flowchart...</p>}>
      <Chart {...props} />
    </Suspense>
  );
}

/**
 * A flow as a swimlane flowchart, left to right, with a lane for each component that handles a
 * step, or for each domain with swimlane.lanes=domain. The details of the selected step stand
 * next to it.
 */
export const swimlaneRenderer: FlowRenderer = {
  id: 'swimlane',
  label: 'Swimlane',
  apiVersion: FLOW_RENDERER_API_VERSION,
  Component: LazySwimlane,
  params: ['lanes'],
};
