import { CONTRACT_RENDERER_API_VERSION, type ContractRenderer } from '../renderer.ts';
import { StructuredContract } from './StructuredContract.tsx';

/** A renderer written for DomainMap: one target at a time, as structured text. */
export const structuredContractRenderer: ContractRenderer = {
  id: 'structured',
  label: 'Formatted',
  apiVersion: CONTRACT_RENDERER_API_VERSION,
  Component: StructuredContract,
};
