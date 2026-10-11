import { rawContractRenderer } from './RawContractRenderer.tsx';
import type { ContractRenderer } from './renderer.ts';
import { swaggerAsyncApiRenderer } from './swagger-asyncapi/index.tsx';

/**
 * The contract renderers built into this viewer; the first one is the default. A candidate
 * branch puts its renderer first here. Plain text stays available.
 */
export const CONTRACT_RENDERERS: readonly ContractRenderer[] = [
  swaggerAsyncApiRenderer,
  rawContractRenderer,
];
