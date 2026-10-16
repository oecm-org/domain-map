import { lazy, Suspense } from 'react';
import {
  FLOW_RENDERER_API_VERSION,
  type FlowRenderer,
  type FlowRendererProps,
} from '../renderer.ts';

// The diagram loads only when it is shown.
const Chart = lazy(() => import('./Sequence.tsx'));

function LazySequence(props: FlowRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the sequence diagram...</p>}>
      <Chart {...props} />
    </Suspense>
  );
}

/**
 * A flow as a sequence diagram: the components that take part side by side, time running down,
 * with alt, par, loop and break frames for choices, parallel steps, retries and failure paths,
 * and a ref for each subflow. The details of the selected step stand next to it.
 */
export const sequenceRenderer: FlowRenderer = {
  id: 'sequence',
  label: 'Sequence',
  apiVersion: FLOW_RENDERER_API_VERSION,
  Component: LazySequence,
};
