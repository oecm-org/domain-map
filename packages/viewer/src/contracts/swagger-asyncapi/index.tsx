import { lazy, Suspense } from 'react';
import {
  CONTRACT_RENDERER_API_VERSION,
  type ContractRenderer,
  type ContractRendererProps,
} from '../renderer.ts';

// Swagger UI and the AsyncAPI component load only when a contract is shown.
const Renderer = lazy(() => import('./SwaggerAsyncApi.tsx'));

function LazyRenderer(props: ContractRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the contract...</p>}>
      <Renderer {...props} />
    </Suspense>
  );
}

/** Swagger UI for OpenAPI and the AsyncAPI React component for AsyncAPI documents. */
export const swaggerAsyncApiRenderer: ContractRenderer = {
  id: 'swagger-asyncapi',
  label: 'Formatted',
  apiVersion: CONTRACT_RENDERER_API_VERSION,
  Component: LazyRenderer,
};
