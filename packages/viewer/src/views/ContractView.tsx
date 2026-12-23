import {
  contractOperationFor,
  contractTargetOf,
  inspectDocument,
  locateTarget,
  type DatasetModel,
  type DocTarget,
  type FilterContext,
} from '@domain-map/core';
import { useMemo, useRef } from 'react';
import { useModel } from '../app/dataset.tsx';
import { hasActiveFilter, useFilterContext } from '../app/filters.ts';
import { navigate, parseHash, routeHash, useRoute, type Route } from '../app/router.ts';
import { contractRendererFor } from '../contracts/active.ts';
import { hasLocator, targetFromParams, targetLabel } from '../contracts/links.tsx';
import type { ContractSelection } from '../contracts/renderer.ts';
import { ContractFilterProvider, contractScope, hiddenDocuments } from '../contracts/scope.ts';
import { domContractTestApi, useContractTestApi } from '../contracts/testApi.ts';
import { ViewMenu } from '../renderers/ViewMenu.tsx';
import {
  rendererChanges,
  useRendererState,
  type NavigateOptions,
  type RendererState,
} from '../renderers/state.ts';
import { NotFound } from './NotFound.tsx';
import { FilteredNote, PageTitle } from '../components/Hint.tsx';

/** The parameters that name a part of a document, as contract links write them. */
const TARGET_PARAMS = ['op', 'method', 'path', 'channel', 'message', 'pointer', 'label'] as const;

/** The page of every contract document. */
export function ContractsView() {
  return <ContractPage />;
}

/** One contract document, or one operation, message or schema of it. */
export function ContractView({ documentId }: { documentId: string }) {
  const { model } = useModel();
  if (!model.documents.has(documentId)) return <NotFound what={`document '${documentId}'`} />;
  return <ContractPage documentId={documentId} />;
}

function ContractPage({ documentId }: { documentId?: string }) {
  const { model } = useModel();
  const context = useFilterContext();
  const route = useRoute();
  const key = route.params.toString();
  const target = useMemo(
    () => (documentId === undefined ? undefined : targetFromParams(documentId, route.params)),
    [documentId, key],
  );
  const document = documentId === undefined ? undefined : model.documents.get(documentId);
  const inspected = useMemo(() => (document ? inspectDocument(document) : undefined), [document]);
  const located = target && inspected ? locateTarget(inspected, target) : undefined;
  const named = target !== undefined && (hasLocator(target) || target.label !== undefined);
  const operation = named && target ? contractOperationFor(model, target) : undefined;
  const component = route.params.get('component') ?? undefined;
  const gap = route.params.get('gap') ?? undefined;
  const selection: ContractSelection | undefined =
    component !== undefined && model.components.has(component)
      ? { type: 'component', id: component }
      : gap !== undefined && model.interactions.has(gap)
        ? { type: 'gap', id: gap }
        : operation
          ? { type: 'operation', key: operation.key }
          : documentId !== undefined
            ? { type: 'document', id: documentId }
            : undefined;

  const { renderer, chosen, available } = contractRendererFor(
    route.params.get('contracts'),
    documentId === undefined ? {} : { documentId },
  );
  const { state, setState } = useRendererState(renderer);
  const root = useRef<HTMLDivElement>(null);
  const api = useMemo(
    () =>
      renderer.createTestApi?.(() => root.current) ??
      domContractTestApi(() => root.current, renderer.id),
    [renderer],
  );
  useContractTestApi(api);

  const selectionHref = (next: ContractSelection | undefined, nextState?: RendererState) => {
    const { route: to, changes } = selectionAddress(model, route, next);
    return routeHash(to, {
      ...changes,
      ...(nextState ? rendererChanges(route.params, renderer.id, nextState) : {}),
    });
  };
  const select = (
    next: ContractSelection | undefined,
    options?: NavigateOptions & { state?: RendererState },
  ) => navigate(selectionHref(next, options?.state), options);
  const Renderer = renderer.Component;

  const from = route.params.get('from');
  const back = from ? describeOrigin(from) : undefined;
  const missing = named && target !== undefined && !located && !operation;

  return (
    <article aria-labelledby="contract-title">
      {back && (
        <p className="back-link">
          <a href={`#${from}`}>{`Back to ${back}`}</a>
        </p>
      )}
      <header className="view-header">
        <PageTitle
          id="contract-title"
          hint={
            !document &&
            'The contract documents of the dataset: what each component offers, who uses it, and the calls no contract describes.'
          }
        >
          {document
            ? located && located.pointer !== ''
              ? located.label
              : operation
                ? operation.title
                : document.name
            : 'Contracts'}
        </PageTitle>
        {document && (
          <p className="label-line">
            <span>{document.name}</span>
            <span className="kind">{document.format}</span>
            {document.formatVersion && (
              <span className="muted">format {document.formatVersion}</span>
            )}
            {document.documentVersion && (
              <span className="muted">version {document.documentVersion}</span>
            )}
          </p>
        )}
        {missing && target && (
          <p className="notice">
            {targetLabel(model, target)} is not in this document; all of it is shown.
          </p>
        )}
        {documentId === undefined && <DocumentsFiltered context={context} />}
      </header>
      {chosen !== renderer && (
        <p className="notice" role="status">
          {chosen.label}: {chosen.unavailable ?? 'not available here'}. Showing {renderer.label}{' '}
          instead.
        </p>
      )}
      <ContractFilterProvider value={context}>
        <ViewMenu renderers={available} current={renderer.id} param="contracts" label="Show as">
          <div ref={root} className="ct-view" data-contract-renderer={renderer.id}>
            <Renderer
              context={context}
              {...(documentId !== undefined ? { documentId } : {})}
              {...(target !== undefined ? { target } : {})}
              selection={selection}
              selectionHref={selectionHref}
              onSelect={select}
              state={state}
              onStateChange={setState}
            />
          </div>
        </ViewMenu>
      </ContractFilterProvider>
    </article>
  );
}

/** The page and parameters that show a selection, keeping the rest of the current address. */
function selectionAddress(
  model: DatasetModel,
  route: Route,
  selection: ContractSelection | undefined,
): { route: Route; changes: Record<string, string | undefined> } {
  const clear: Record<string, string | undefined> = { component: undefined, gap: undefined };
  const noTarget = Object.fromEntries(TARGET_PARAMS.map((name) => [name, undefined]));
  const params = route.params;
  switch (selection?.type) {
    case undefined:
      return { route: { name: 'contracts', params }, changes: { ...clear, ...noTarget } };
    case 'document':
      return {
        route: { name: 'contract', documentId: selection.id, params },
        changes: { ...clear, ...noTarget },
      };
    case 'operation': {
      const operation = contractScope(model).operations.get(selection.key);
      if (!operation) return { route, changes: clear };
      return {
        route: { name: 'contract', documentId: operation.documentId, params },
        changes: { ...clear, ...noTarget, ...targetParams(contractTargetOf(model, operation)) },
      };
    }
    case 'component':
      return { route, changes: { gap: undefined, component: selection.id } };
    case 'gap':
      return { route, changes: { component: undefined, gap: selection.id } };
  }
}

function targetParams(target: DocTarget): Record<string, string | undefined> {
  return {
    op: target.operationId,
    method: target.method,
    path: target.path,
    channel: target.channel,
    message: target.message,
    pointer: target.pointer,
    label: hasLocator(target) ? undefined : target.label,
  };
}

/** A readable name for the view a contract was opened from. */
function describeOrigin(hash: string): string {
  const route = parseHash(hash);
  switch (route.name) {
    case 'flow':
      return route.stepId ? 'the flow step' : 'the flow';
    case 'component':
      return 'the component';
    case 'pair':
      return 'the interactions';
    default:
      return 'the previous view';
  }
}

/** Says how many documents the filters leave, and that the uses are narrowed too. */
function DocumentsFiltered({ context }: { context: FilterContext }) {
  if (!hasActiveFilter(context.filter)) return null;
  const { shown, total } = hiddenDocuments(context);
  return (
    <FilteredNote shown={shown} total={total} noun="documents">
      The uses and the calls without a contract are those that match the filters.
    </FilteredNote>
  );
}
