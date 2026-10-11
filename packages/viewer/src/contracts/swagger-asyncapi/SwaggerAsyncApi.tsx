import { lazy, Suspense } from 'react';
import { rawContractRenderer } from '../RawContractRenderer.tsx';
import type { ContractRendererProps } from '../renderer.ts';

// Each library loads only for its own format.
const SwaggerView = lazy(() => import('./SwaggerView.tsx'));
const AsyncApiView = lazy(() => import('./AsyncApiView.tsx'));

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * OpenAPI documents in Swagger UI, reduced to the target operation; AsyncAPI documents in
 * the AsyncAPI React component; everything else as plain text.
 */
export default function SwaggerAsyncApi(props: ContractRendererProps) {
  const { document, inspected, located } = props;
  const loading = <p className="empty">Loading the contract...</p>;
  if (document.format === 'openapi' && isRecord(inspected.value)) {
    return (
      <Suspense fallback={loading}>
        <SwaggerView spec={focus(inspected.value, located?.pointer)} />
      </Suspense>
    );
  }
  if (document.format === 'asyncapi') {
    return (
      <Suspense fallback={loading}>
        <AsyncApiView source={document.content} />
      </Suspense>
    );
  }
  const Raw = rawContractRenderer.Component;
  return <Raw {...props} />;
}

/** Keeps only the operation a pointer such as /paths/~1charges/post names. */
function focus(
  spec: Record<string, unknown>,
  pointer: string | undefined,
): Record<string, unknown> {
  const match = /^\/paths\/([^/]+)\/([a-z]+)$/.exec(pointer ?? '');
  if (!match || !isRecord(spec['paths'])) return spec;
  const path = (match[1] ?? '').replaceAll('~1', '/').replaceAll('~0', '~');
  const method = match[2] ?? '';
  const item = spec['paths'][path];
  if (!isRecord(item)) return spec;
  const kept: Record<string, unknown> = { [method]: item[method] };
  if (item['parameters'] !== undefined) kept['parameters'] = item['parameters'];
  return { ...spec, paths: { [path]: kept } };
}
