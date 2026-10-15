import { fieldsRenderer } from './fields/index.tsx';
import { graphContractRenderer } from './graph/index.tsx';
import { payloadsRenderer } from './payloads/index.tsx';
import { rawContractRenderer } from './RawContractRenderer.tsx';
import { referenceRenderer } from './reference/index.tsx';
import type { ContractRenderer } from './renderer.ts';

/**
 * The contract renderers built into this viewer; the first one is the default. Plain text stays
 * available as the accessible view.
 */
export const CONTRACT_RENDERERS: readonly ContractRenderer[] = [
  referenceRenderer,
  graphContractRenderer,
  payloadsRenderer,
  fieldsRenderer,
  rawContractRenderer,
];

/**
 * The renderer that draws a page: the one named in the address when it can, otherwise the first
 * that can. `available` lists every renderer that can draw the page.
 */
export function contractRendererFor(
  wanted: string | null,
  page: { documentId?: string },
): { renderer: ContractRenderer; chosen: ContractRenderer; available: ContractRenderer[] } {
  const available = CONTRACT_RENDERERS.filter((renderer) => renderer.draws?.(page) ?? true);
  const fallback = available[0];
  if (!fallback) throw new Error('No contract renderer can draw this page');
  const chosen = CONTRACT_RENDERERS.find((renderer) => renderer.id === wanted) ?? fallback;
  return { renderer: available.includes(chosen) ? chosen : fallback, chosen, available };
}
