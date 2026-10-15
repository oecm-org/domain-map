import { lazy, Suspense } from 'react';
import {
  CONTRACT_RENDERER_API_VERSION,
  type ContractRenderer,
  type ContractRendererProps,
} from '../renderer.ts';

// The explorer loads only when it is shown.
const Explorer = lazy(() => import('./PayloadExplorer.tsx'));

function LazyExplorer(props: ContractRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the payloads...</p>}>
      <Explorer {...props} />
    </Suspense>
  );
}

/**
 * The payloads by operation: every operation with its parameters, request and answers; the
 * chosen payload field by field with type, limits and description, and how often each field
 * occurs elsewhere; and for a chosen field, every place it is used and whether its type agrees.
 */
export const payloadsRenderer: ContractRenderer = {
  id: 'payloads',
  label: 'Payloads',
  apiVersion: CONTRACT_RENDERER_API_VERSION,
  Component: LazyExplorer,
  params: ['payload', 'definition', 'field', 'focus'],
};
