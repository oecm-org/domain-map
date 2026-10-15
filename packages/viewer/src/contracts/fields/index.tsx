import { lazy, Suspense } from 'react';
import {
  CONTRACT_RENDERER_API_VERSION,
  type ContractRenderer,
  type ContractRendererProps,
} from '../renderer.ts';

// The explorer loads only when it is shown.
const Explorer = lazy(() => import('./FieldIndex.tsx'));

function LazyExplorer(props: ContractRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the fields...</p>}>
      <Explorer {...props} />
    </Suspense>
  );
}

/**
 * The payloads by contract: every payload as a tree of fields under its contract, a search over
 * field names whatever their spelling, the fields that travel through many contracts, the names
 * used with different types, and definitions of the same name side by side.
 */
export const fieldsRenderer: ContractRenderer = {
  id: 'fields',
  label: 'Field index',
  apiVersion: CONTRACT_RENDERER_API_VERSION,
  Component: LazyExplorer,
  params: ['item', 'name'],
};
