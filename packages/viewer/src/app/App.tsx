import { lazy, Suspense, useEffect, useState } from 'react';
import { FilterBar } from '../components/FilterBar.tsx';
import { Breadcrumbs, Sidebar } from '../nav/Frame.tsx';
import { Palette } from '../nav/Palette.tsx';
import { ScopeChip, useSectionCounts } from '../nav/ScopeBar.tsx';
import { SavedViews } from '../saved/SavedViews.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';
import { ComponentView } from '../views/ComponentView.tsx';
import { SystemView } from '../views/SystemView.tsx';
import { DiagnosticsView } from '../views/DiagnosticsView.tsx';
import { FlowsView } from '../views/FlowsView.tsx';
import { GlossaryView } from '../views/GlossaryView.tsx';
import { NotFound } from '../views/NotFound.tsx';
import { Overview } from '../views/Overview.tsx';
import { PairView } from '../views/PairView.tsx';
import { StartScreen, Unavailable } from '../views/StartScreen.tsx';
import { demoById } from '../loading/load.ts';
import { DatasetProvider, useDataset } from './dataset.tsx';
import { PageBoundary } from './PageBoundary.tsx';
import { buildHash, FILTER_PARAMS, navigate, useRoute } from './router.ts';
import { EnvironmentSwitch } from './EnvironmentSwitch.tsx';

// A flow page and its renderers load when a flow is opened, as the first view does not need them.
const FlowView = lazy(() =>
  import('../views/FlowView.tsx').then((module) => ({ default: module.FlowView })),
);
// The same holds for the contract pages and the data pages, with their facts.
const ContractView = lazy(() =>
  import('../views/ContractView.tsx').then((module) => ({ default: module.ContractView })),
);
const ContractsView = lazy(() =>
  import('../views/ContractView.tsx').then((module) => ({ default: module.ContractsView })),
);
const DeploymentView = lazy(() =>
  import('../views/DeploymentView.tsx').then((module) => ({ default: module.DeploymentView })),
);
const InventoryView = lazy(() =>
  import('../views/InventoryView.tsx').then((module) => ({ default: module.InventoryView })),
);
const DataView = lazy(() =>
  import('../views/DataView.tsx').then((module) => ({ default: module.DataView })),
);

export function App() {
  return (
    <DatasetProvider>
      <Guarded />
    </DatasetProvider>
  );
}

/** The whole viewer, with a last guard against a part that fails, such as the tree of pages. */
function Guarded() {
  useRoute();
  return (
    <PageBoundary address={window.location.hash}>
      <Shell />
    </PageBoundary>
  );
}

function Shell() {
  const { state, fixed, openDemo, openFixed, openAnyway, close } = useDataset();
  const route = useRoute();
  // A deployed viewer shows its own dataset, whatever demo an address names.
  const wanted = fixed ? undefined : demoById(route.params.get('dataset'))?.id;
  // The demo named in the address opens, also in place of another demo.
  const open =
    state.status === 'ready' || state.status === 'invalid'
      ? state.dataset.demo
      : state.status === 'loading'
        ? state.demo
        : undefined;
  const loaded = state.status === 'ready' || state.status === 'invalid';

  useEffect(() => {
    if (wanted === undefined) return;
    if (state.status === 'empty' || (loaded && open !== undefined && open !== wanted))
      openDemo(wanted);
  }, [wanted, open, loaded, state.status, openDemo]);

  // A dataset opened without an address starts on the home page.
  useEffect(() => {
    if (state.status !== 'ready') return;
    if (['', '#', '#/'].includes(window.location.hash)) navigate('#/home', { replace: true });
  }, [state.status]);
  const [folded, setFolded] = useFolded();
  // The filters fold away behind a button; active ones keep them open until folded by hand.
  // The environment is a point of view of its own, in the top bar.
  const activeFilters = FILTER_PARAMS.filter(
    (key) => key !== 'env' && route.params.getAll(key).length > 0,
  ).length;
  const [filtersToggled, setFiltersToggled] = useState<boolean>();
  // The inventory is where the filters are used most; they stay open there.
  const filtersOpen = route.name === 'inventory' || (filtersToggled ?? activeFilters > 0);

  switch (state.status) {
    case 'empty':
      return <StartScreen />;
    case 'loading':
      return (
        <main className="start" aria-busy="true">
          <p>Reading and checking {state.name}...</p>
        </main>
      );
    case 'failed': {
      const message = `${state.name} could not be opened: ${state.message}`;
      return fixed ? (
        <Unavailable message={message} retry={openFixed} />
      ) : (
        <StartScreen message={message} />
      );
    }
    case 'invalid':
      return (
        <main className="page">
          <DiagnosticsView name={state.dataset.name} result={state.dataset.result} />
          <p className="actions">
            {state.dataset.result.dataset && (
              <button
                type="button"
                className="secondary"
                title="Some views may be incomplete"
                onClick={openAnyway}
              >
                Open anyway
              </button>
            )}{' '}
            {!fixed && (
              <button type="button" className="secondary" onClick={() => leave(close)}>
                Open another
              </button>
            )}
          </p>
        </main>
      );
    case 'ready':
      break;
  }

  const { dataset } = state;
  const { errors, warnings } = dataset.result.summary;
  // A deployed dataset is shown under its own name, as its file name tells the reader little.
  const name = (fixed && dataset.result.dataset?.dataset.name) || dataset.name;
  const diagnosticsHref = buildHash(['diagnostics'], route.params);
  // One menu at a time: the tree of pages stands beside every page, the home page too, and the
  // top bar lists the sections only when the tree is hidden.
  const tree = !folded;

  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href={buildHash(['home'], route.params)}>
          DomainMap
        </a>
        <span className="dataset-name" title={name}>
          {name}
        </span>
        {!tree && <SectionsNav />}
        <Palette />
        <EnvironmentSwitch />
        <button
          type="button"
          className="filters-toggle"
          aria-expanded={filtersOpen}
          onClick={() => setFiltersToggled(!filtersOpen)}
        >
          Filters{activeFilters > 0 && <span className="filters-count">{activeFilters}</span>}
        </button>
        <SavedViews />
        <ThemeToggle />
        <a className="diagnostics-link" href={diagnosticsHref}>
          {errors + warnings === 0
            ? 'Valid'
            : [count(errors, 'error'), count(warnings, 'warning')].filter(Boolean).join(', ')}
        </a>
        {!fixed && (
          <button type="button" className="link-button" onClick={() => leave(close)}>
            Open another
          </button>
        )}
      </header>
      {filtersOpen && <FilterBar />}
      {dataset.degraded && (
        <p className="notice banner" role="status">
          Validation errors: some views may be incomplete. <a href={diagnosticsHref}>Report</a>
        </p>
      )}
      <div className={`nav-frame${folded ? ' nav-folded' : ''}`}>
        {!folded && <Sidebar onHide={() => setFolded(true)} />}
        <main className="page nav-main" id="main">
          <div className="nav-top">
            <Breadcrumbs />
            <ScopeChip />
            {folded && (
              <button
                type="button"
                className="link-button nav-fold"
                onClick={() => setFolded(false)}
              >
                Show pages
              </button>
            )}
          </div>
          <PageBoundary address={window.location.hash}>
            <Page />
          </PageBoundary>
        </main>
      </div>
    </div>
  );
}

/**
 * The sections in the top bar, while the tree of pages is folded away, with how many each holds.
 */
function SectionsNav() {
  const route = useRoute();
  const counts = useSectionCounts();
  return (
    <nav className="main-nav" aria-label="Views">
      <a
        href={buildHash([], route.params, { domain: undefined })}
        aria-current={route.name === 'overview' ? 'page' : undefined}
      >
        Architecture
      </a>
      <a
        href={buildHash(['flows'], route.params)}
        aria-current={route.name === 'flows' || route.name === 'flow' ? 'page' : undefined}
      >
        Flows{counts && <span className="nav-count"> {counts.flows}</span>}
      </a>
      <a
        href={buildHash(['contracts'], route.params)}
        aria-current={route.name === 'contracts' || route.name === 'contract' ? 'page' : undefined}
      >
        Contracts{counts && <span className="nav-count"> {counts.contracts}</span>}
      </a>
      <a
        href={buildHash(['data'], route.params)}
        aria-current={route.name === 'data' ? 'page' : undefined}
      >
        Data{counts && <span className="nav-count"> {counts.data}</span>}
      </a>
      <a
        href={buildHash(['deployment'], route.params)}
        aria-current={route.name === 'deployment' ? 'page' : undefined}
      >
        Deployment{counts && <span className="nav-count"> {counts.deployment}</span>}
      </a>
      <a
        href={buildHash(['inventory'], route.params)}
        aria-current={route.name === 'inventory' ? 'page' : undefined}
      >
        Inventory
      </a>
      <a
        href={buildHash(['glossary'], route.params)}
        aria-current={route.name === 'glossary' ? 'page' : undefined}
      >
        Glossary
      </a>
    </nav>
  );
}

/** Leads an old address to where its page went, in place of it in the history. */
function MovedTo({ hash }: { hash: string }) {
  useEffect(() => navigate(hash, { replace: true }), [hash]);
  return null;
}

/** The view of the current route, below the frame. */
function Page() {
  const route = useRoute();
  const { state } = useDataset();
  if (state.status !== 'ready') return null;
  const { dataset } = state;
  return (
    <>
      {(route.name === 'overview' || route.name === 'home') && <Overview />}
      {route.name === 'component' && <ComponentView key={route.id} id={route.id} />}
      {route.name === 'system' && <SystemView key={route.id} id={route.id} />}
      {route.name === 'pair' && <PairView first={route.first} second={route.second} />}
      {route.name === 'flows' && <FlowsView />}
      {route.name === 'flow' && (
        <Suspense fallback={<p className="empty">Loading the flow...</p>}>
          <FlowView key={route.id} id={route.id} stepId={route.stepId} />
        </Suspense>
      )}
      {route.name === 'contracts' && (
        <Suspense fallback={<p className="empty">Loading the contracts...</p>}>
          <ContractsView />
        </Suspense>
      )}
      {route.name === 'contract' && (
        <Suspense fallback={<p className="empty">Loading the contract...</p>}>
          <ContractView documentId={route.documentId} />
        </Suspense>
      )}
      {route.name === 'data' && (
        <Suspense fallback={<p className="empty">Loading the data...</p>}>
          <DataView storeId={route.storeId} entityId={route.entityId} />
        </Suspense>
      )}
      {route.name === 'deployment' && (
        <Suspense fallback={<p className="empty">Loading the deployment...</p>}>
          <DeploymentView />
        </Suspense>
      )}
      {/* The coverage page became a part of the inventory; its address leads there. */}
      {route.name === 'coverage' && (
        <MovedTo hash={buildHash(['inventory'], route.params, { sort: 'coverage' })} />
      )}
      {route.name === 'inventory' && (
        <Suspense fallback={<p className="empty">Loading the inventory...</p>}>
          <InventoryView />
        </Suspense>
      )}
      {route.name === 'glossary' && <GlossaryView />}
      {route.name === 'diagnostics' && (
        <DiagnosticsView name={dataset.name} result={dataset.result} />
      )}
      {route.name === 'not-found' && <NotFound what="such view" />}
    </>
  );
}

const FOLDED_KEY = 'domainmap.pages-folded';

/** Whether the tree of pages is hidden, remembered in this browser when it can be. */
function useFolded(): [boolean, (value: boolean) => void] {
  const [folded, setFolded] = useState(() => {
    try {
      return window.localStorage.getItem(FOLDED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  return [
    folded,
    (value) => {
      setFolded(value);
      try {
        window.localStorage.setItem(FOLDED_KEY, String(value));
      } catch {
        // Without storage the choice lasts until the page is reloaded.
      }
    },
  ];
}

function leave(close: () => void) {
  navigate('#/');
  close();
}

/** "3 warnings", "1 error", or nothing for none, so that the top bar says only what there is. */
function count(value: number, noun: string): string {
  return value === 0 ? '' : `${value} ${noun}${value === 1 ? '' : 's'}`;
}
