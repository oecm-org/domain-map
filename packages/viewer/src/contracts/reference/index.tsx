import { lazy, Suspense } from 'react';
import {
  CONTRACT_RENDERER_API_VERSION,
  type ContractRenderer,
  type ContractRendererProps,
} from '../renderer.ts';

// The reference loads only when it is shown.
const Page = lazy(() => import('./Reference.tsx'));

function LazyReference(props: ContractRendererProps) {
  return (
    <Suspense fallback={<p className="empty">Loading the reference...</p>}>
      <Page {...props} />
    </Suspense>
  );
}

/**
 * An API reference in the style of API documentation: on the page of every contract, an
 * overview of the documents and the calls without a contract; on a document's page, its
 * operations with who calls each one, their parameters, payloads and answers, and a request and
 * response example made from the schema. The side list goes by document or, with `nav=paths`,
 * by path, procedure and channel across every document; `path` lists everything under one.
 */
export const referenceRenderer: ContractRenderer = {
  id: 'reference',
  label: 'Reference',
  apiVersion: CONTRACT_RENDERER_API_VERSION,
  Component: LazyReference,
  params: ['nav', 'path'],
};
