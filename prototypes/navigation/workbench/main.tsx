import {
  StrictMode,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createRoot } from 'react-dom/client';
import { model } from '../../shared/data.ts';
import { Details } from '../../shared/Details.tsx';
import '../../shared/theme.css';
import '../../shared/controls.css';
import '../../shared/nav/nav.css';
import {
  LineIcon,
  LinkedViews,
  PageIcon,
  PageLabel,
  Placeholder,
} from '../../shared/nav/PageParts.tsx';
import { go, href, useRoute } from '../../shared/nav/route.ts';
import { search } from '../../shared/nav/search.ts';
import { FAMILIES, pageOf, related, trail, type Page } from '../../shared/nav/site.ts';
import { Tree, type OpenHow } from '../../shared/nav/Tree.tsx';
import { ViewStage } from '../../shared/nav/ViewStage.tsx';
import { pickView, viewsFor, type ViewName } from '../../shared/nav/views.ts';
import './workbench.css';

interface Tab {
  key: string;
  view?: string | undefined;
  /** A tab opened with one click is a preview: the next one replaces it. */
  kept: boolean;
}

const FLOW_VIEWS = new Set<ViewName>(['swimlane', 'route', 'sequence']);

/**
 * Workbench: an IDE. The page tree on the left, every opened page a tab in the middle with
 * a switch between its views, the details on the right and the references below.
 */
function App() {
  const route = useRoute();
  const [tabs, setTabs] = useState<Tab[]>([{ key: route.key, view: route.view, kept: true }]);
  const [side, setSide] = useState<'explorer' | 'search'>('explorer');
  const [bottom, setBottom] = useState(true);
  const [quick, setQuick] = useState(false);
  const [picked, setPicked] = useState<string>();
  const keep = useRef(false);

  // The address is the active tab: a page not open yet takes the preview tab.
  useEffect(() => {
    // Read now: the update below runs later, after the flag is reset.
    const kept = keep.current;
    setTabs((list) => {
      const known = list.findIndex((tab) => tab.key === route.key);
      if (known >= 0)
        return list.map((tab, index) =>
          index === known ? { ...tab, view: route.view ?? tab.view, kept: tab.kept || kept } : tab,
        );
      const fresh: Tab = { key: route.key, view: route.view, kept };
      const preview = list.findIndex((tab) => !tab.kept);
      return preview >= 0
        ? list.map((tab, index) => (index === preview ? fresh : tab))
        : [...list, fresh];
    });
    keep.current = false;
    setPicked(undefined);
  }, [route.key, route.view]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'p') {
        event.preventDefault();
        setQuick(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const open = (key: string, how: OpenHow = 'click') => {
    keep.current = how === 'keep';
    if (key === route.key) {
      if (how === 'keep')
        setTabs((list) => list.map((tab) => (tab.key === key ? { ...tab, kept: true } : tab)));
    } else go(key);
  };
  const close = (key: string) => {
    const index = tabs.findIndex((tab) => tab.key === key);
    const rest = tabs.filter((tab) => tab.key !== key);
    if (rest.length === 0) {
      setTabs([{ key: 'home', kept: true }]);
      go('home');
      return;
    }
    setTabs(rest);
    if (key === route.key) {
      const next = rest[Math.min(index, rest.length - 1)] as Tab;
      go(next.key, next.view);
    }
  };

  const current = pageOf(route.key);
  const view = pickView(current, route.view);

  return (
    <div className={`wb${bottom ? '' : ' no-bottom'}`}>
      <nav className="wb-activity" aria-label="Side panel">
        <button
          type="button"
          aria-pressed={side === 'explorer'}
          title="Explorer"
          onClick={() => setSide('explorer')}
        >
          <LineIcon name="architecture" size={20} />
        </button>
        <button
          type="button"
          aria-pressed={side === 'search'}
          title="Search"
          onClick={() => setSide('search')}
        >
          <LineIcon name="search" size={20} />
        </button>
      </nav>

      <aside className="wb-side" aria-label={side === 'explorer' ? 'Explorer' : 'Search'}>
        <p className="wb-panel-title">{side === 'explorer' ? 'Explorer' : 'Search'}</p>
        {side === 'explorer' ? (
          <Tree
            activeKey={route.key}
            rootKeys={['home', ...pageOf('home').children]}
            onOpen={open}
            className="tree wb-tree"
            dense
          />
        ) : (
          <SidePanelSearch onOpen={open} />
        )}
        <p className="wb-side-hint muted">Click to preview, double-click to keep the tab.</p>
      </aside>

      <main className="wb-editor">
        <div className="wb-tabs" role="tablist" aria-label="Open pages">
          {tabs.map((tab) => {
            const item = pageOf(tab.key);
            const active = tab.key === route.key;
            return (
              <div
                key={tab.key}
                className={`wb-tab s${item.slot}${active ? ' is-active' : ''}${tab.kept ? '' : ' is-preview'}`}
                role="tab"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                title={trail(tab.key)
                  .map((part) => part.title)
                  .join(' › ')}
                onClick={() => go(tab.key, tab.view)}
                onDoubleClick={() => open(tab.key, 'keep')}
                onAuxClick={(event) => event.button === 1 && close(tab.key)}
              >
                <PageIcon page={item} size={14} />
                <span>{item.title}</span>
                <button
                  type="button"
                  className="wb-tab-close"
                  aria-label={`Close ${item.title}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    close(tab.key);
                  }}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
        <div className="wb-toolbar">
          <nav className="wb-path" aria-label="Path">
            {trail(route.key).map((part, index, all) => (
              <span key={part.key}>
                {index > 0 && <span className="muted"> › </span>}
                {index === all.length - 1 ? (
                  <strong>{part.title}</strong>
                ) : (
                  <a href={href(part.key)}>{part.title}</a>
                )}
              </span>
            ))}
          </nav>
          {viewsFor(current).length > 0 && (
            <div className="view-tabs" role="group" aria-label="View">
              {viewsFor(current).map((item) => (
                <button
                  key={item.view}
                  type="button"
                  aria-pressed={item.view === view?.view}
                  onClick={() => go(current.key, item.view)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
          <LinkedViews page={current} />
        </div>
        <div className="wb-canvas">
          <ViewStage
            view={view?.view}
            drive={view?.drive}
            hideDetails={(name) => !FLOW_VIEWS.has(name)}
            className={view ? '' : 'is-idle'}
            onSelect={(key) => setPicked(key === route.key ? undefined : key)}
          />
          {!view && (
            <div className="wb-standin">
              <Placeholder page={current} />
            </div>
          )}
        </div>
        {bottom && <References page={current} onOpen={open} />}
      </main>

      <Inspector
        page={current}
        picked={picked}
        onOpen={open}
        onUnpick={() => setPicked(undefined)}
      />

      <footer className="wb-status">
        <span>{model.dataset.dataset.name}</span>
        <span>{FAMILIES.find((item) => item.family === current.family)?.title ?? 'Overview'}</span>
        {view && <span>{view.label}</span>}
        <span>{tabs.length} open</span>
        <button type="button" onClick={() => setBottom(!bottom)}>
          {bottom ? 'Hide' : 'Show'} references
        </button>
        <button type="button" onClick={() => setQuick(true)}>
          Quick open <kbd>Ctrl P</kbd>
        </button>
      </footer>

      {quick && <QuickOpen onClose={() => setQuick(false)} onOpen={open} />}
    </div>
  );
}

/** The page's facts, or what is selected in the view, on the right. */
function Inspector({
  page,
  picked,
  onOpen,
  onUnpick,
}: {
  page: Page;
  picked: string | undefined;
  onOpen(key: string, how?: OpenHow): void;
  onUnpick(): void;
}) {
  const target = picked ? pageOf(picked) : page;
  const selection =
    target.kind === 'component'
      ? ({ type: 'component', id: target.id } as const)
      : target.kind === 'domain' && target.id !== 'shared'
        ? ({ type: 'domain', id: target.id } as const)
        : undefined;
  return (
    <aside className="wb-inspector" aria-label="Inspector">
      <p className="wb-panel-title">
        {picked ? 'Selected in the view' : 'Details'}
        {picked && (
          <button type="button" onClick={onUnpick}>
            Back to {page.title}
          </button>
        )}
      </p>
      {picked && (
        <p className="wb-inspector-open">
          <button type="button" onClick={() => onOpen(picked, 'keep')}>
            Open {target.title} in a tab
          </button>
        </p>
      )}
      {selection ? (
        <Details
          selection={selection}
          onSelect={(next) =>
            onOpen(next.type === 'component' ? `component/${next.id}` : `domain/${next.id}`)
          }
        />
      ) : (
        <div className="wb-properties">
          <header className={`s${target.slot}`}>
            <span className="wb-properties-icon">
              <PageIcon page={target} size={20} />
            </span>
            <div>
              <h2>{target.title}</h2>
              <p className="muted">{target.label}</p>
            </div>
          </header>
          {target.summary && <p>{target.summary}</p>}
          <dl>
            {related(target.key).map((group) => (
              <div key={group.title}>
                <dt>{group.title}</dt>
                <dd>{group.links.length}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </aside>
  );
}

/** Everything that points to or from the page, like a list of references in an IDE. */
function References({ page, onOpen }: { page: Page; onOpen(key: string, how?: OpenHow): void }) {
  const groups = related(page.key);
  const count = groups.reduce((sum, group) => sum + group.links.length, 0);
  return (
    <section className="wb-references" aria-label="References">
      <p className="wb-panel-title">
        References <span className="muted">{count}</span>
      </p>
      <table>
        <tbody>
          {groups.flatMap((group) =>
            group.links.map((link, index) => (
              <tr
                key={`${group.title}-${link.key}`}
                onClick={() => onOpen(link.key)}
                onDoubleClick={() => onOpen(link.key, 'keep')}
              >
                <td className="muted">{index === 0 ? group.title : ''}</td>
                <td>
                  <a
                    href={href(link.key)}
                    onClick={(event) => {
                      event.preventDefault();
                    }}
                  >
                    <PageLabel pageKey={link.key} />
                  </a>
                </td>
                <td className="muted">{link.note ?? pageOf(link.key).label}</td>
              </tr>
            )),
          )}
        </tbody>
      </table>
    </section>
  );
}

function SidePanelSearch({ onOpen }: { onOpen(key: string, how?: OpenHow): void }) {
  const [query, setQuery] = useState('');
  const hits = search(query);
  return (
    <div className="wb-search">
      <input
        className="search"
        type="search"
        placeholder="Search every page"
        aria-label="Search every page"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <ul>
        {hits.map((hit) => (
          <li key={hit.key}>
            <a
              className="tree-row"
              href={href(hit.key)}
              onClick={(event) => {
                event.preventDefault();
                onOpen(hit.key, event.detail > 1 ? 'keep' : 'click');
              }}
            >
              <PageLabel pageKey={hit.key} />
            </a>
            {hit.why && <span className="wb-why">{hit.why}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function QuickOpen({
  onClose,
  onOpen,
}: {
  onClose(): void;
  onOpen(key: string, how?: OpenHow): void;
}) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const hits = search(query, undefined, 12);
  useEffect(() => setActive(0), [query]);
  const onKey = (event: ReactKeyboardEvent) => {
    if (event.key === 'ArrowDown') setActive((index) => Math.min(hits.length - 1, index + 1));
    else if (event.key === 'ArrowUp') setActive((index) => Math.max(0, index - 1));
    else if (event.key === 'Enter' && hits[active]) {
      onOpen(hits[active].key, 'keep');
      onClose();
    } else if (event.key === 'Escape') onClose();
    else return;
    event.preventDefault();
  };
  return (
    <div
      className="wb-quick-scrim"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="wb-quick" role="dialog" aria-label="Quick open">
        <input
          autoFocus
          className="search"
          value={query}
          placeholder="Go to a page by name"
          aria-label="Go to a page by name"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKey}
        />
        <ul role="listbox">
          {hits.map((hit, index) => (
            <li
              key={hit.key}
              role="option"
              aria-selected={index === active}
              onMouseMove={() => setActive(index)}
              onClick={() => {
                onOpen(hit.key, 'keep');
                onClose();
              }}
            >
              <PageLabel pageKey={hit.key} />
              <span className="wb-why">{hit.why ?? pageOf(hit.key).label}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
