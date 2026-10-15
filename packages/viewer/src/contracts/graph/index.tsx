import { lazy, Suspense } from 'react';
import { controllerIn } from '../../diagram/registry.ts';
import {
  CONTRACT_RENDERER_API_VERSION,
  type ContractRenderer,
  type ContractRendererProps,
} from '../renderer.ts';
import { domContractTestApi } from '../testApi.ts';

// The graph and its layout load only when it is shown.
const Chart = lazy(() => import('./ContractGraph.tsx'));

function LazyGraph(props: ContractRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the graph...</p>}>
      <Chart {...props} />
    </Suspense>
  );
}

/**
 * Each contract as a box with its operations, between the components that use them and the one
 * that offers it, filtered by kind (HTTP, gRPC, events, files), with a switch that lights up only
 * what is missing: interactions without a contract and operations nobody uses.
 */
export const graphContractRenderer: ContractRenderer = {
  id: 'graph',
  label: 'Graph',
  apiVersion: CONTRACT_RENDERER_API_VERSION,
  Component: LazyGraph,
  params: ['family', 'gaps'],
  // Items are read from their marks; bringing one into view pans the graph.
  createTestApi: (root) => ({
    ...domContractTestApi(root, 'graph'),
    reveal: (item) => controllerIn(root(), '.cgr-stage')?.reveal(item),
  }),
};
