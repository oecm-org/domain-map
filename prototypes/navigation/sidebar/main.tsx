import { StrictMode, useEffect, useRef, useState, type MouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { model } from '../../shared/data.ts';
import '../../shared/theme.css';
import '../../shared/controls.css';
import '../../shared/nav/nav.css';
import {
  LinkedViews,
  PageIcon,
  PageLabel,
  PageLink,
  Placeholder,
  RelatedGroups,
  slug,
} from '../../shared/nav/PageParts.tsx';
import { href, useRoute } from '../../shared/nav/route.ts';
import { pageOf, readingOrder, related, trail } from '../../shared/nav/site.ts';
import { Tree } from '../../shared/nav/Tree.tsx';
import { ViewStage } from '../../shared/nav/ViewStage.tsx';
import { pickView, viewsFor, type ViewName } from '../../shared/nav/views.ts';
import './sidebar.css';

/**
 * Sidebar: a documentation site. Every page sits in one tree on the left, a breadcrumb says
 * where you are, and a page reads top to bottom: the view, then where it leads, then the next
 * page in the tree.
 */
function App() {
  const { key, view: wanted } = useRoute();
  const current = pageOf(key);
  const view = pickView(current, wanted);
  const [menu, setMenu] = useState(false);
  const [picked, setPicked] = useState<string>();
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    main.current?.scrollTo({ top: 0 });
    setMenu(false);
    setPicked(undefined);
    document.title = `${current.title} · ${model.dataset.dataset.name}`;
  }, [key, current.title]);

  const index = readingOrder.indexOf(key);
  const previous = index > 0 ? readingOrder[index - 1] : undefined;
  const next = readingOrder[index + 1];
  const groups = related(key);

  return (
    <div className="docs">
      <header className="docs-top">
        <button
          type="button"
          className="docs-menu"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          ☰ Pages
        </button>
        <a className="docs-brand" href={href('home')}>
          <span className="docs-logo" aria-hidden="true">
            DM
          </span>
          {model.dataset.dataset.name}
        </a>
      </header>
      <nav className={`docs-side${menu ? ' is-open' : ''}`} aria-label="All pages">
        <Tree activeKey={key} rootKeys={['home', ...pageOf('home').children]} />
      </nav>
      <main className="docs-main" ref={main}>
        <div className="docs-page">
          <nav className="docs-crumbs" aria-label="Breadcrumb">
            <ol>
              {trail(key).map((item, position, all) => (
                <li key={item.key}>
                  {position === all.length - 1 ? (
                    <span aria-current="page">{item.title}</span>
                  ) : (
                    <a href={href(item.key)}>{item.title}</a>
                  )}
                </li>
              ))}
            </ol>
          </nav>
          <header className={`docs-head s${current.slot}`}>
            <span className="docs-icon">
              <PageIcon page={current} size={22} />
            </span>
            <div>
              <h1>{current.title}</h1>
              <p className="muted">{current.label}</p>
            </div>
          </header>
          {current.summary && <p className="docs-lead">{current.summary}</p>}

          <section id="view" className="docs-section">
            {view && (
              <div className="docs-figure-bar">
                {viewsFor(current).length > 1 && (
                  <nav className="view-tabs" aria-label="Show as">
                    {viewsFor(current).map((item) => (
                      <a
                        key={item.view}
                        href={href(key, item.view)}
                        aria-current={item.view === view.view}
                      >
                        {item.label}
                      </a>
                    ))}
                  </nav>
                )}
                <LinkedViews page={current} />
              </div>
            )}
            <figure className={`docs-figure${view ? '' : ' is-idle'}`}>
              <ViewStage
                view={view?.view}
                drive={view?.drive}
                hideDetails={(name) => !FLOW_VIEWS.has(name)}
                onSelect={(selected) => setPicked(selected === key ? undefined : selected)}
              />
              {view && (
                <figcaption>
                  {view.label} from round {view.round}
                  {picked && (
                    <>
                      {' · '}selected in the view: <PageLink pageKey={picked} />
                    </>
                  )}
                </figcaption>
              )}
            </figure>
            {!view && <Placeholder page={current} />}
          </section>

          {groups.length > 0 && current.kind !== 'home' && current.kind !== 'section' && (
            <section className="docs-section">
              <h2 id="related">Where this leads</h2>
              <RelatedGroups pageKey={key} className="related docs-related" idPrefix="to-" />
            </section>
          )}

          <nav className="docs-pager" aria-label="Previous and next page">
            {previous ? (
              <a href={href(previous)}>
                <span className="muted">‹ Previous</span>
                <PageLabel pageKey={previous} />
              </a>
            ) : (
              <span />
            )}
            {next && (
              <a href={href(next)} className="is-next">
                <span className="muted">Next ›</span>
                <PageLabel pageKey={next} />
              </a>
            )}
          </nav>
        </div>
        <aside className="docs-toc" aria-label="On this page">
          <p>On this page</p>
          <ul>
            <li>
              <a href="#view" onClick={scrollTo('view')}>
                {view ? view.label : 'Overview'}
              </a>
            </li>
            {current.kind !== 'home' &&
              current.kind !== 'section' &&
              groups.map((group) => (
                <li key={group.title}>
                  <a
                    href={`#to-${slug(group.title)}`}
                    onClick={scrollTo(`to-${slug(group.title)}`)}
                  >
                    {group.title}
                  </a>
                </li>
              ))}
          </ul>
        </aside>
      </main>
    </div>
  );
}

/** Flow views keep their step panel; the page itself says the rest. */
const FLOW_VIEWS = new Set<ViewName>(['swimlane', 'route', 'sequence']);

/** In-page anchors scroll without changing the address, which holds the page. */
function scrollTo(id: string) {
  return (event: MouseEvent) => {
    event.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
