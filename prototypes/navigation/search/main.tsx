import {
  StrictMode,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createRoot } from 'react-dom/client';
import { model } from '../../shared/data.ts';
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
import { FAMILIES, page as findPage, pageOf, related, type Family } from '../../shared/nav/site.ts';
import { ViewStage } from '../../shared/nav/ViewStage.tsx';
import { pickView, viewsFor } from '../../shared/nav/views.ts';
import './search.css';

/**
 * Search first: the home page is a search box, Ctrl+K opens the same search on every page,
 * and each page ends in the pages related to it, ready for the next jump.
 */
function App() {
  const { key, view: wanted } = useRoute();
  const current = pageOf(key);
  const [palette, setPalette] = useState(false);
  const recent = useRecent(key);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = (event.target as HTMLElement | null)?.closest?.('input, select, textarea');
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPalette(true);
      } else if (event.key === '/' && !typing) {
        event.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => setPalette(false), [key]);

  return (
    <div className="sf-app">
      {key === 'home' ? (
        <Home recent={recent} />
      ) : (
        <header className="sf-bar">
          <a className="sf-logo" href={href('home')} title="Start over">
            DM
          </a>
          <button type="button" className="sf-trigger" onClick={() => setPalette(true)}>
            <LineIcon name="search" size={16} />
            <span>Search or jump to…</span>
            <kbd>Ctrl K</kbd>
          </button>
        </header>
      )}
      <PageView pageKey={key} wanted={wanted} hidden={key === 'home'} />
      {palette && <Palette pageKey={key} recent={recent} onClose={() => setPalette(false)} />}
    </div>
  );
}

function Home({ recent }: { recent: string[] }) {
  return (
    <main className="sf-home">
      <p className="sf-eyebrow">DomainMap · {model.dataset.dataset.name}</p>
      <h1>What are you looking for?</h1>
      <Finder autoFocus big />
      <div className="sf-starts">
        <section>
          <h2>Try</h2>
          <p className="sf-tries">
            {['card', 'purse', 'kafka', 'staging', 'balances', 'refund'].map((word) => (
              <button
                key={word}
                type="button"
                onClick={() => {
                  const input = document.querySelector<HTMLInputElement>('.sf-home .sf-input');
                  if (!input) return;
                  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
                    input,
                    word,
                  );
                  input.dispatchEvent(new Event('input', { bubbles: true }));
                  input.focus();
                }}
              >
                {word}
              </button>
            ))}
          </p>
        </section>
        {recent.length > 0 && (
          <section>
            <h2>Recently visited</h2>
            <ul className="sf-recent">
              {recent.map((item) => (
                <li key={item}>
                  <a href={href(item)} className="page-link">
                    <PageLabel pageKey={item} />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h2>Or browse</h2>
          <ul className="sf-families">
            {FAMILIES.map((family) => (
              <li key={family.family}>
                <a href={href(`section/${family.family}`)}>
                  <LineIcon name={family.family} size={16} />
                  {family.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}

type Row =
  | { type: 'page'; key: string; why?: string | undefined; view?: string }
  | { type: 'command'; label: string; key: string; view?: string };

/** The search box with its results, for the home page and the palette. */
function Finder({
  autoFocus,
  big,
  pageKey,
  recent = [],
  onDone,
}: {
  autoFocus?: boolean;
  big?: boolean;
  pageKey?: string;
  recent?: string[];
  onDone?(): void;
}) {
  const [query, setQuery] = useState('');
  const [family, setFamily] = useState<Family>();
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  const sections = useMemo(
    () => rowsFor(query, family, pageKey, recent),
    [query, family, pageKey, recent],
  );
  const rows = sections.flatMap((section) => section.rows);
  const selected = rows[Math.min(active, rows.length - 1)];
  useEffect(() => setActive(0), [query, family]);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const open = (row: Row | undefined) => {
    if (!row) return;
    go(row.key, row.view);
    onDone?.();
  };
  const onKey = (event: ReactKeyboardEvent) => {
    if (event.key === 'ArrowDown') setActive((index) => Math.min(rows.length - 1, index + 1));
    else if (event.key === 'ArrowUp') setActive((index) => Math.max(0, index - 1));
    else if (event.key === 'Enter') open(selected);
    else if (event.key === 'Tab') {
      const order: (Family | undefined)[] = [undefined, ...FAMILIES.map((item) => item.family)];
      const next =
        order[(order.indexOf(family) + (event.shiftKey ? order.length - 1 : 1)) % order.length];
      setFamily(next);
    } else if (event.key === 'Escape') onDone?.();
    else return;
    event.preventDefault();
  };

  return (
    <div className={`sf-finder${big ? ' is-big' : ''}`}>
      <div className="sf-field">
        <LineIcon name="search" size={big ? 22 : 18} />
        <input
          className="sf-input"
          autoFocus={autoFocus}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKey}
          placeholder={
            pageKey
              ? 'Search, or type > for commands'
              : 'A component, flow, table, contract, server…'
          }
          aria-label="Search"
          aria-controls="sf-results"
          role="combobox"
          aria-expanded={rows.length > 0}
        />
      </div>
      <div className="sf-filters" role="group" aria-label="Only show">
        {[undefined, ...FAMILIES.map((item) => item.family)].map((item) => (
          <button
            key={item ?? 'all'}
            type="button"
            aria-pressed={family === item}
            onClick={() => setFamily(item)}
          >
            {item ? FAMILIES.find((entry) => entry.family === item)?.title : 'Everything'}
          </button>
        ))}
        <span className="muted sf-keys">↑↓ move · Enter open · Tab filter</span>
      </div>
      {(query || pageKey) && (
        <div className="sf-results-wrap">
          <ul className="sf-results" id="sf-results" role="listbox" ref={list}>
            {rows.length === 0 && <li className="sf-none">Nothing matches “{query}”.</li>}
            {sections.map((section) => (
              <li key={section.title} role="presentation">
                <p className="sf-group">{section.title}</p>
                <ul role="presentation">
                  {section.rows.map((row) => {
                    const index = rows.indexOf(row);
                    return (
                      <li
                        key={`${row.type}-${row.key}-${row.view ?? ''}-${index}`}
                        role="option"
                        aria-selected={row === selected}
                        onMouseMove={() => setActive(index)}
                        onClick={() => open(row)}
                      >
                        {row.type === 'page' ? (
                          <>
                            <PageLabel pageKey={row.key} />
                            <span className="sf-why">{row.why ?? pageOf(row.key).label}</span>
                          </>
                        ) : (
                          <>
                            <span className="sf-command">›</span>
                            <span>{row.label}</span>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
          {selected && <Preview row={selected} />}
        </div>
      )}
    </div>
  );
}

function rowsFor(
  query: string,
  family: Family | undefined,
  pageKey: string | undefined,
  recent: string[],
): { title: string; rows: Row[] }[] {
  const current = pageKey ? findPage(pageKey) : undefined;
  if (query.startsWith('>')) {
    const words = query.slice(1).trim().toLowerCase();
    const commands: Row[] = [
      ...(current
        ? viewsFor(current).map((view) => ({
            type: 'command' as const,
            label: `Show as ${view.label}`,
            key: current.key,
            view: view.view,
          }))
        : []),
      ...(current?.parent
        ? [
            {
              type: 'command' as const,
              label: `Go up to ${pageOf(current.parent).title}`,
              key: current.parent,
            },
          ]
        : []),
      ...FAMILIES.map((item) => ({
        type: 'command' as const,
        label: `Browse ${item.title.toLowerCase()}`,
        key: `section/${item.family}`,
      })),
      { type: 'command', label: 'Start over at the search page', key: 'home' },
    ];
    return [
      {
        title: 'Commands',
        rows: commands.filter(
          (row) => row.type === 'command' && row.label.toLowerCase().includes(words),
        ),
      },
    ];
  }
  if (!query.trim()) {
    if (!current) return [];
    const sections = related(current.key)
      .map((group) => ({
        title: `${group.title} · from ${current.title}`,
        rows: group.links
          .filter((link) => !family || pageOf(link.key).family === family)
          .map((link): Row => ({ type: 'page', key: link.key, why: link.note })),
      }))
      .filter((section) => section.rows.length > 0);
    const recentRows = recent
      .filter((item) => item !== current.key && (!family || pageOf(item).family === family))
      .map((item): Row => ({ type: 'page', key: item }));
    return recentRows.length > 0
      ? [...sections, { title: 'Recently visited', rows: recentRows }]
      : sections;
  }
  const hits = search(query, family);
  const groups = new Map<string, Row[]>();
  for (const hit of hits) {
    const title = FAMILIES.find((item) => item.family === pageOf(hit.key).family)?.title ?? 'Pages';
    groups.set(title, [...(groups.get(title) ?? []), { type: 'page', key: hit.key, why: hit.why }]);
  }
  return [...groups].map(([title, rows]) => ({ title, rows: rows.slice(0, 8) }));
}

/** What the highlighted result is, and where it leads, before you go there. */
function Preview({ row }: { row: Row }) {
  const item = pageOf(row.key);
  const groups = related(row.key).filter((group) => group.title !== 'In this section');
  return (
    <aside className={`sf-preview s${item.slot}`} aria-label="Preview">
      <header>
        <span className="sf-preview-icon">
          <PageIcon page={item} size={20} />
        </span>
        <div>
          <h2>{item.title}</h2>
          <p className="muted">{item.label}</p>
        </div>
      </header>
      {item.summary && <p>{item.summary}</p>}
      {viewsFor(item).length > 0 && (
        <p className="sf-preview-views">
          Open as{' '}
          {viewsFor(item).map((view) => (
            <a key={view.view} href={href(item.key, view.view)}>
              {view.label}
            </a>
          ))}
        </p>
      )}
      <dl>
        {groups.slice(0, 6).map((group) => (
          <div key={group.title}>
            <dt>{group.title}</dt>
            <dd>
              {group.links
                .slice(0, 4)
                .map((link) => pageOf(link.key).title)
                .join(', ')}
              {group.links.length > 4 && ` +${group.links.length - 4}`}
            </dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}

function Palette({
  pageKey,
  recent,
  onClose,
}: {
  pageKey: string;
  recent: string[];
  onClose(): void;
}) {
  return (
    <div
      className="sf-scrim"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="sf-palette" role="dialog" aria-modal="true" aria-label="Search">
        <Finder autoFocus pageKey={pageKey} recent={recent} onDone={onClose} />
      </div>
    </div>
  );
}

/** A page: its view or stand-in, and what to look at next. */
function PageView({
  pageKey,
  wanted,
  hidden,
}: {
  pageKey: string;
  wanted?: string | undefined;
  hidden: boolean;
}) {
  const current = pageOf(pageKey);
  const view = hidden ? undefined : pickView(current, wanted);
  const [picked, setPicked] = useState<string>();
  useEffect(() => setPicked(undefined), [pageKey]);
  return (
    <div className="sf-page" hidden={hidden}>
      <div className={`sf-title s${current.slot}`}>
        <span className="sf-title-icon">
          <PageIcon page={current} size={20} />
        </span>
        <div>
          <h1>{current.title}</h1>
          <p className="muted">{current.label}</p>
        </div>
        {viewsFor(current).length > 1 && (
          <nav className="view-tabs" aria-label="Show as">
            {viewsFor(current).map((item) => (
              <a
                key={item.view}
                href={href(pageKey, item.view)}
                aria-current={item.view === view?.view}
              >
                {item.label}
              </a>
            ))}
          </nav>
        )}
        <LinkedViews page={current} />
      </div>
      <div className="sf-body">
        <div className="sf-main">
          <ViewStage
            view={view?.view}
            drive={view?.drive}
            className={view ? '' : 'is-idle'}
            onSelect={(key) => setPicked(key === pageKey ? undefined : key)}
          />
          {!view && !hidden && (
            <div className="sf-standin">
              {current.summary && <p className="sf-summary">{current.summary}</p>}
              <Placeholder page={current} />
            </div>
          )}
        </div>
        <NextSteps pageKey={pageKey} picked={picked} />
      </div>
    </div>
  );
}

/** Related pages as the next jumps, with the selection in the view first. */
function NextSteps({ pageKey, picked }: { pageKey: string; picked: string | undefined }) {
  const groups = related(pageKey);
  return (
    <aside className="sf-next" aria-label="Related">
      {picked && (
        <section className="sf-picked">
          <h2>Selected in the view</h2>
          <a className="sf-card" href={href(picked)}>
            <PageLabel pageKey={picked} />
          </a>
        </section>
      )}
      <h2 className="sf-next-title">Related</h2>
      {groups.map((group) => (
        <section key={group.title}>
          <h3>{group.title}</h3>
          <ul>
            {group.links.map((link) => (
              <li key={link.key}>
                <a className="sf-card" href={href(link.key)}>
                  <PageLabel pageKey={link.key} note={link.note} />
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="muted sf-hint">
        <kbd>Ctrl K</kbd> with an empty query lists these too.
      </p>
    </aside>
  );
}

const RECENT_KEY = 'domainmap-nav-recent';

/** The last pages visited, kept in this browser when it allows. */
function useRecent(key: string): string[] {
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as unknown;
      return Array.isArray(stored)
        ? stored.filter((item): item is string => !!findPage(String(item)))
        : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    if (key === 'home') return;
    setRecent((list) => {
      const next = [key, ...list.filter((item) => item !== key)].slice(0, 6);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // Without storage, the list lasts as long as the page.
      }
      return next;
    });
  }, [key]);
  return recent;
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
