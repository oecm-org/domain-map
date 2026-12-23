import type { FilterContext } from '@domain-map/core';
import { useMemo, useRef } from 'react';
import { useModel } from '../app/dataset.tsx';
import { hasActiveFilter, useFilterContext } from '../app/filters.ts';
import { navigate, routeHash, useRoute, type Route } from '../app/router.ts';
import { dataRendererFor } from '../data/active.ts';
import type { DataSelection } from '../data/renderer.ts';
import { hiddenStores } from '../data/scope.ts';
import { domDataTestApi, useDataTestApi } from '../data/testApi.ts';
import { ViewMenu } from '../renderers/ViewMenu.tsx';
import {
  rendererChanges,
  useRendererState,
  type NavigateOptions,
  type RendererState,
} from '../renderers/state.ts';
import { NotFound } from './NotFound.tsx';
import { FilteredNote, PageTitle } from '../components/Hint.tsx';

/**
 * The data stores, their tables and who uses them, drawn by the data renderer named by the
 * "data" parameter. The path names the store or the table the page is about, the "component"
 * parameter a component that reads or writes them.
 */
export function DataView({ storeId, entityId }: { storeId?: string; entityId?: string }) {
  const { model } = useModel();
  const route = useRoute();
  const componentId = route.params.get('component') ?? undefined;
  if (storeId !== undefined && !model.dataStores.has(storeId))
    return <NotFound what={`data store '${storeId}'`} />;
  if (entityId !== undefined && model.dataEntities.get(entityId)?.store.id !== storeId)
    return <NotFound what={`table or collection '${entityId}'`} />;
  if (componentId !== undefined && !model.components.has(componentId))
    return <NotFound what={`component '${componentId}'`} />;
  const selection: DataSelection | undefined =
    componentId !== undefined
      ? { type: 'component', id: componentId }
      : entityId !== undefined
        ? { type: 'entity', id: entityId }
        : storeId !== undefined
          ? { type: 'store', id: storeId }
          : undefined;
  const page = {
    ...(storeId !== undefined ? { storeId } : {}),
    ...(entityId !== undefined ? { entityId } : {}),
  };
  return <DataPage page={page} selection={selection} />;
}

function DataPage({
  page,
  selection,
}: {
  page: { storeId?: string; entityId?: string };
  selection: DataSelection | undefined;
}) {
  const { model } = useModel();
  const context = useFilterContext();
  const route = useRoute();
  const { renderer, chosen, available } = dataRendererFor(route.params.get('data'), {
    ...page,
    ...(selection ? { selection } : {}),
  });
  const { state, setState } = useRendererState(renderer);
  const root = useRef<HTMLDivElement>(null);
  const api = useMemo(
    () =>
      renderer.createTestApi?.(() => root.current) ??
      domDataTestApi(() => root.current, renderer.id),
    [renderer],
  );
  useDataTestApi(api);

  const selectionHref = (next: DataSelection | undefined, nextState?: RendererState) =>
    routeHash(selectionRoute(model, route, next), {
      ...selectionChanges(next),
      ...(nextState ? rendererChanges(route.params, renderer.id, nextState) : {}),
    });
  const select = (
    next: DataSelection | undefined,
    options?: NavigateOptions & { state?: RendererState },
  ) => navigate(selectionHref(next, options?.state), options);
  const Renderer = renderer.Component;

  // The store a selected table or component belongs to, for the breadcrumbs.
  const entry = selection?.type === 'entity' ? model.dataEntities.get(selection.id) : undefined;
  const store = selection?.type === 'store' ? model.dataStores.get(selection.id) : entry?.store;
  const storeName = store ? (model.components.get(store.componentId)?.name ?? store.id) : undefined;
  const title =
    selection === undefined
      ? 'Data'
      : selection.type === 'store'
        ? storeName
        : selection.type === 'entity' && entry
          ? entry.entity.namespace
            ? `${entry.entity.namespace}.${entry.entity.name}`
            : entry.entity.name
          : (model.components.get(selection.id)?.name ?? selection.id);

  return (
    <article aria-labelledby="data-title" className="data-page">
      <header className="view-header">
        <PageTitle
          id="data-title"
          hint={
            selection === undefined
              ? 'The documented databases, their tables or collections, and who uses them.'
              : selection.type === 'component' && 'What this component reads and writes.'
          }
        >
          {title}
        </PageTitle>
        <StoresFiltered context={context} />
      </header>
      {chosen !== renderer && (
        <p className="notice" role="status">
          {chosen.label}: {chosen.unavailable ?? 'not available here'}. Showing {renderer.label}{' '}
          instead.
        </p>
      )}
      <ViewMenu renderers={available} current={renderer.id} param="data" label="Show as">
        <div ref={root} data-data-renderer={renderer.id}>
          <Renderer
            context={context}
            page={page}
            selection={selection}
            selectionHref={selectionHref}
            onSelect={select}
            state={state}
            onStateChange={setState}
          />
        </div>
      </ViewMenu>
    </article>
  );
}

/** The data page about a selection, keeping the parameters of the current one. */
function selectionRoute(
  model: ReturnType<typeof useModel>['model'],
  route: Route,
  selection: DataSelection | undefined,
): Route {
  const params = route.params;
  if (selection === undefined) return { name: 'data', params };
  if (selection.type === 'store') return { name: 'data', storeId: selection.id, params };
  if (selection.type === 'entity') {
    const storeId = model.dataEntities.get(selection.id)?.store.id;
    return storeId === undefined
      ? { name: 'data', params }
      : { name: 'data', storeId, entityId: selection.id, params };
  }
  // A component keeps the store or table the page is about.
  return route.name === 'data' ? route : { name: 'data', params };
}

/** A component goes into its parameter; a store or a table replaces it. */
function selectionChanges(
  selection: DataSelection | undefined,
): Record<string, string | undefined> {
  return {
    component: selection?.type === 'component' ? selection.id : undefined,
    // A snapshot belongs to one table's page in the list.
    ...(selection?.type === 'component' ? {} : { snapshot: undefined }),
  };
}

/** Says how many stores the filters leave, and what the readers and writers are narrowed to. */
function StoresFiltered({ context }: { context: FilterContext }) {
  if (!hasActiveFilter(context.filter)) return null;
  const { shown, total } = hiddenStores(context);
  return (
    <FilteredNote shown={shown} total={total} noun="data stores">
      The reads and writes are those that match the filters.
    </FilteredNote>
  );
}
