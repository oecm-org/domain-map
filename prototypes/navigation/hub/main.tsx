import { StrictMode, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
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
  PageLink,
  Placeholder,
} from '../../shared/nav/PageParts.tsx';
import { go, href, useRoute } from '../../shared/nav/route.ts';
import {
  componentsIn,
  FAMILIES,
  pageOf,
  related,
  relatedKeys,
  type Family,
  type Page,
} from '../../shared/nav/site.ts';
import { ViewStage } from '../../shared/nav/ViewStage.tsx';
import { pickView, viewsFor } from '../../shared/nav/views.ts';
import './hub.css';

/**
 * Hub: one big landscape is the home page and every page opens from it. A page is a room
 * with exits to the pages it leads to, and a small map that brings you back.
 */
function App() {
  const route = useRoute();
  const home = route.key === 'home';
  return (
    <div className="hub-app">
      {home && <Hub />}
      {/* The room stays mounted, so the embedded views keep their state between visits. */}
      <Room pageKey={home ? undefined : route.key} wanted={route.view} />
    </div>
  );
}

const DISTRICTS = [
  'domain/customer-experience',
  'domain/payments',
  'domain/accounting',
  'domain/shared',
];

/** The gates around the landscape, each leading out to one family of views. */
const GATES: { family: Exclude<Family, 'architecture'>; side: string; items: () => string[] }[] = [
  { family: 'flows', side: 'top', items: () => pageOf('section/flows').children },
  {
    family: 'data',
    side: 'right',
    items: () => pageOf('section/data').children.flatMap((key) => [key, ...pageOf(key).children]),
  },
  { family: 'contracts', side: 'bottom', items: () => pageOf('section/contracts').children },
  {
    family: 'deployment',
    side: 'left',
    items: () =>
      pageOf('section/deployment').children.flatMap((key) => [
        key,
        ...pageOf(key).children.flatMap((child) => [child, ...pageOf(child).children]),
      ]),
  },
];

function Hub() {
  const [hover, setHover] = useState<string>();
  const lit = hover ? new Set([hover, ...litFor(hover)]) : undefined;
  const board = useRef<HTMLDivElement>(null);
  const lines = useLines(board, hover, lit);
  const state = (key: string) => (lit ? (lit.has(key) ? 'is-lit' : 'is-dim') : '');
  const hoverProps = (key: string) => ({
    onMouseEnter: () => setHover(key),
    onMouseLeave: () => setHover(undefined),
    onFocus: () => setHover(key),
    onBlur: () => setHover(undefined),
    'data-key': key,
  });

  return (
    <main className="hub">
      <header className="hub-head">
        <div>
          <p className="hub-eyebrow">DomainMap</p>
          <h1>{model.dataset.dataset.name}</h1>
        </div>
        <p className="muted">
          Everything starts here. Point at anything to see where it leads; open it to go there.
        </p>
      </header>
      <div className="hub-board" ref={board}>
        <svg className="hub-lines" aria-hidden="true">
          {lines.map((line, index) => (
            <path key={index} d={line} />
          ))}
        </svg>
        {GATES.map((gate) => {
          const info = FAMILIES.find((item) => item.family === gate.family);
          return (
            <section key={gate.family} className={`hub-gate gate-${gate.side}`}>
              <h2>
                <a href={href(`section/${gate.family}`)}>
                  <LineIcon name={gate.family} size={16} /> {info?.title}
                  <span aria-hidden="true"> →</span>
                </a>
              </h2>
              <ul>
                {gate.items().map((key) => {
                  const item = pageOf(key);
                  const nested = item.parent && !item.parent.startsWith('section/');
                  return (
                    <li key={key}>
                      <a
                        href={href(key)}
                        className={`hub-pin s${item.slot} ${state(key)}${nested ? ' is-nested' : ''}`}
                        {...hoverProps(key)}
                      >
                        <PageIcon page={item} size={13} />
                        <span>{item.title}</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
        <section className="hub-land" aria-label="Landscape">
          <div className="hub-land-head">
            <h2>
              <a href={href('section/architecture')}>Architecture</a>
            </h2>
            <span className="hub-open">
              Open the landscape as{' '}
              {viewsFor(pageOf('section/architecture')).map((view) => (
                <a key={view.view} href={href('section/architecture', view.view)}>
                  {view.label}
                </a>
              ))}
            </span>
          </div>
          <div className="hub-districts">
            {DISTRICTS.map((key) => {
              const district = pageOf(key);
              return (
                <div key={key} className={`hub-district s${district.slot} ${state(key)}`}>
                  <a className="hub-district-name" href={href(key)} {...hoverProps(key)}>
                    {district.title}
                  </a>
                  <ul>
                    {componentsIn(district.id).map((id) => {
                      const tile = pageOf(`component/${id}`);
                      return (
                        <li key={id}>
                          <a
                            href={href(tile.key)}
                            className={`hub-tile ${state(tile.key)}`}
                            {...hoverProps(tile.key)}
                          >
                            <PageIcon page={tile} size={15} />
                            <span>{tile.title}</span>
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}

/** What lights up when the reader points at a page: what it leads to, components first. */
function litFor(key: string): string[] {
  const keys = [...relatedKeys(key)];
  const item = pageOf(key);
  // A domain also lights its components' links; a store its tables.
  if (item.kind === 'domain' || item.kind === 'store')
    for (const child of item.children) keys.push(child, ...relatedKeys(child));
  return keys;
}

/** Lines from the page pointed at to everything it leads to, drawn over the board. */
function useLines(
  board: RefObject<HTMLDivElement | null>,
  hover: string | undefined,
  lit: Set<string> | undefined,
) {
  const [lines, setLines] = useState<string[]>([]);
  useLayoutEffect(() => {
    const element = board.current;
    if (!element || !hover || !lit) {
      setLines([]);
      return;
    }
    const origin = element.getBoundingClientRect();
    const box = (key: string) =>
      element
        .querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)
        ?.getBoundingClientRect();
    const from = box(hover);
    if (!from) return;
    const start = {
      x: from.left + from.width / 2 - origin.left,
      y: from.top + from.height / 2 - origin.top,
    };
    const paths: string[] = [];
    for (const key of relatedKeys(hover)) {
      const to = box(key);
      if (!to) continue;
      const end = {
        x: to.left + to.width / 2 - origin.left,
        y: to.top + to.height / 2 - origin.top,
      };
      const bend = Math.abs(end.x - start.x) > Math.abs(end.y - start.y);
      const control = bend
        ? `C${(start.x + end.x) / 2},${start.y} ${(start.x + end.x) / 2},${end.y}`
        : `C${start.x},${(start.y + end.y) / 2} ${end.x},${(start.y + end.y) / 2}`;
      paths.push(`M${start.x},${start.y} ${control} ${end.x},${end.y}`);
    }
    setLines(paths);
  }, [board, hover, lit?.size]);
  return lines;
}

/** Any page other than the hub: the view, and the exits to where it leads. */
function Room({ pageKey, wanted }: { pageKey: string | undefined; wanted: string | undefined }) {
  const current = pageKey ? pageOf(pageKey) : undefined;
  const view = current ? pickView(current, wanted) : undefined;
  const [picked, setPicked] = useState<string>();
  useEffect(() => setPicked(undefined), [pageKey]);

  return (
    <div className="room" hidden={!current}>
      {current && (
        <header className="room-bar">
          <a className="room-home" href={href('home')} title="Back to the hub">
            <LineIcon name="home" size={16} /> Hub
          </a>
          <div className={`room-title s${current.slot}`}>
            <span className="room-icon">
              <PageIcon page={current} size={18} />
            </span>
            <div>
              <h1>{current.title}</h1>
              <p className="muted">{current.label}</p>
            </div>
          </div>
          {viewsFor(current).length > 1 && (
            <nav className="view-tabs" aria-label="Show as">
              {viewsFor(current).map((item) => (
                <a
                  key={item.view}
                  href={href(current.key, item.view)}
                  aria-current={item.view === view?.view}
                >
                  {item.label}
                </a>
              ))}
            </nav>
          )}
          <LinkedViews page={current} />
        </header>
      )}
      <div className="room-body">
        <div className="room-main">
          <ViewStage
            view={view?.view}
            drive={view?.drive}
            className={view ? '' : 'is-idle'}
            onSelect={(key) => setPicked(key === pageKey ? undefined : key)}
          />
          {current && !view && (
            <div className="room-page">
              {current.summary && <p className="room-summary">{current.summary}</p>}
              <Placeholder page={current} />
            </div>
          )}
          {picked && (
            <p className="room-picked">
              Selected in the view: <PageLink pageKey={picked} />
              <a className="room-go" href={href(picked)}>
                Go there →
              </a>
            </p>
          )}
        </div>
        {current && <Exits page={current} />}
      </div>
    </div>
  );
}

function Exits({ page }: { page: Page }) {
  const groups = related(page.key);
  return (
    <aside className="exits" aria-label="Exits">
      <MiniHub page={page} />
      <h2 className="exits-title">Exits</h2>
      {groups.length === 0 && <p className="muted">This page leads nowhere else.</p>}
      {groups.map((group) => (
        <section key={group.title}>
          <h3>{group.title}</h3>
          <ul>
            {group.links.map((link) => (
              <li key={link.key}>
                <a className="exit" href={href(link.key)}>
                  <span className="exit-link">
                    <PageLabel pageKey={link.key} note={link.note} />
                  </span>
                  <span aria-hidden="true" className="exit-arrow">
                    →
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </aside>
  );
}

/** The hub in small, with the current page and its exits marked; a click goes home. */
function MiniHub({ page }: { page: Page }) {
  const near = relatedKeys(page.key);
  const mark = (key: string) => (key === page.key ? 'is-here' : near.has(key) ? 'is-near' : '');
  return (
    <a className="mini-hub" href={href('home')} title="Back to the hub" onClick={() => go('home')}>
      <span className="mini-gates">
        {FAMILIES.filter((item) => item.family !== 'architecture').map((item) => (
          <span
            key={item.family}
            className={`mini-gate ${page.family === item.family ? 'is-here' : ''}`}
          >
            {item.title}
          </span>
        ))}
      </span>
      <span className="mini-districts">
        {DISTRICTS.map((key) => (
          <span key={key} className={`mini-district s${pageOf(key).slot} ${mark(key)}`}>
            {componentsIn(pageOf(key).id).map((id) => (
              <span key={id} className={`mini-dot ${mark(`component/${id}`)}`} />
            ))}
          </span>
        ))}
      </span>
      <span className="mini-label">Back to the hub</span>
    </a>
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
