import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useModel } from '../app/dataset.tsx';
import { buildHash, useRoute } from '../app/router.ts';
import { LineIcon, PageIcon } from './icons.tsx';
import './nav.css';
import { useSectionCounts, type CountedSection } from './ScopeBar.tsx';
import { pageHref, pageOfRoute, pageSlot, useSite } from './site.ts';

/** Pages outside the tree, at its end. */
const MORE = [
  { path: 'inventory', title: 'Inventory', icon: 'inventory' },
  { path: 'glossary', title: 'Glossary', icon: 'contracts' },
  { path: 'coverage', title: 'Coverage', icon: 'data' },
] as const;

/**
 * Every page as one tree, from the sections down, with how many flows, data stores, contracts
 * and resources each section holds; the branch of the current page opens by itself. Arrow keys
 * move between rows, Right and Left open and close a branch. Its top folds it away.
 */
export function Sidebar({ onHide }: { onHide(): void }) {
  const site = useSite();
  const { model } = useModel();
  const route = useRoute();
  const counts = useSectionCounts();
  const { key: activeKey } = pageOfRoute(route, site);
  const [open, setOpen] = useState<Set<string>>(
    () => new Set(site.trail(activeKey).map((page) => page.key)),
  );
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    setOpen((current) => {
      const next = new Set(current);
      for (const page of site.trail(activeKey)) next.add(page.key);
      return next;
    });
  }, [site, activeKey]);

  useEffect(() => {
    list.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeKey]);

  const toggle = (key: string, value?: boolean) =>
    setOpen((current) => {
      const next = new Set(current);
      if (value ?? !next.has(key)) next.add(key);
      else next.delete(key);
      return next;
    });

  const onKey = (event: KeyboardEvent<HTMLUListElement>) => {
    const rows = [...(list.current?.querySelectorAll<HTMLAnchorElement>('a.nav-row') ?? [])];
    const index = rows.indexOf(document.activeElement as HTMLAnchorElement);
    if (index < 0) return;
    const key = rows[index]?.dataset['key'] ?? '';
    if (event.key === 'ArrowDown') rows[index + 1]?.focus();
    else if (event.key === 'ArrowUp') rows[index - 1]?.focus();
    else if (event.key === 'ArrowRight') toggle(key, true);
    else if (event.key === 'ArrowLeft') {
      const page = site.page(key);
      if (open.has(key) && (page?.children.length ?? 0) > 0) toggle(key, false);
      else rows.find((row) => row.dataset['key'] === page?.parent)?.focus();
    } else return;
    event.preventDefault();
  };

  const row = (key: string, depth: number) => {
    const page = site.page(key);
    if (!page) return null;
    const branch = page.children.length > 0;
    const expanded = open.has(key);
    const count =
      page.kind === 'section' && counts && page.id in counts
        ? counts[page.id as CountedSection]
        : undefined;
    return (
      <li key={key} role="none">
        <a
          className={`nav-row nav-slot-${pageSlot(page, model)}`}
          role="treeitem"
          aria-expanded={branch ? expanded : undefined}
          aria-current={key === activeKey ? 'page' : undefined}
          data-key={key}
          href={pageHref(page, model, route.params)}
          style={{ paddingLeft: `${8 + depth * 14}px` }}
        >
          <span
            className="nav-twist"
            aria-hidden="true"
            onClick={
              branch
                ? (event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    toggle(key);
                  }
                : undefined
            }
          >
            {branch ? (expanded ? '▾' : '▸') : ''}
          </span>
          <span className="nav-row-icon">
            <PageIcon page={page} size={15} />
          </span>
          <span className="nav-row-label">{page.title}</span>
          {count !== undefined && <span className="nav-count"> {count}</span>}
        </a>
        {branch && expanded && (
          <ul role="group">{page.children.map((child) => row(child, depth + 1))}</ul>
        )}
      </li>
    );
  };

  return (
    <nav className="nav-side" aria-label="All pages">
      <button type="button" className="link-button nav-fold" onClick={onHide}>
        Hide the pages
      </button>
      <ul ref={list} className="nav-tree" role="tree" aria-label="Pages" onKeyDown={onKey}>
        {(site.page('home')?.children ?? []).map((key) => row(key, 0))}
      </ul>
      <ul className="nav-more">
        {MORE.map((item) => (
          <li key={item.path}>
            <a
              href={buildHash([item.path], route.params)}
              aria-current={route.name === item.path ? 'page' : undefined}
            >
              <LineIcon name={item.icon} size={15} /> {item.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Where the current page sits in the tree, from the home page down. */
export function Breadcrumbs() {
  const site = useSite();
  const { model } = useModel();
  const route = useRoute();
  const { key, extra } = pageOfRoute(route, site);
  const trail = site.trail(key);
  return (
    <nav className="breadcrumbs nav-crumbs" aria-label="Breadcrumbs">
      <ol>
        {trail.map((page, index) => {
          const last = index === trail.length - 1 && extra === undefined;
          return (
            <li key={page.key}>
              {last ? (
                <span aria-current="page">{page.title}</span>
              ) : (
                <a href={pageHref(page, model, route.params)}>
                  {page.kind === 'home' ? 'Home' : page.title}
                </a>
              )}
            </li>
          );
        })}
        {extra !== undefined && (
          <li>
            <span aria-current="page">{extra}</span>
          </li>
        )}
      </ol>
    </nav>
  );
}
