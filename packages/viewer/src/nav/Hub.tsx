import { SITE_FAMILIES, type SiteFacts, type SiteFamily } from '@domain-map/core';
import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useModel } from '../app/dataset.tsx';
import { buildHash, useRoute } from '../app/router.ts';
import { GRAPH_RENDERERS } from '../graph/active.ts';
import { connector, type Box } from './connector.ts';
import './hub.css';
import { LineIcon, PageIcon } from './icons.tsx';
import { pageHref, pageSlot, useSite } from './site.ts';
import { StartHere } from './Start.tsx';

/** Above this many components the board shows the domains without their components. */
const TILES_UP_TO = 120;
/** How many pages a gate lists before it sums up the rest. */
const GATE_ITEMS = 14;

/** The gates around the architecture, each leading out to one family of pages. */
const GATES: { family: Exclude<SiteFamily, 'architecture'>; side: string; depth: number }[] = [
  { family: 'flows', side: 'top', depth: 1 },
  { family: 'data', side: 'right', depth: 2 },
  { family: 'contracts', side: 'bottom', depth: 1 },
  { family: 'deployment', side: 'left', depth: 3 },
];

/**
 * The home page: the architecture in the middle, by domain, and around it the flows, the data,
 * the contracts and the deployment. Pointing at anything lights up and draws lines to the pages
 * it leads to; opening it goes there.
 */
export function Hub() {
  const site = useSite();
  const { model } = useModel();
  const route = useRoute();
  const [hover, setHover] = useState<string>();
  const lit = useMemo(() => (hover ? litFor(site, hover) : undefined), [site, hover]);
  const board = useRef<HTMLDivElement>(null);
  const lines = useLines(board, site, hover);
  const state = (key: string) => (lit ? (lit.has(key) ? ' is-lit' : ' is-dim') : '');
  const point = (key: string) => ({
    onMouseEnter: () => setHover(key),
    onMouseLeave: () => setHover(undefined),
    onFocus: () => setHover(key),
    onBlur: () => setHover(undefined),
    'data-key': key,
  });
  const href = (key: string) => {
    const page = site.page(key);
    return page ? pageHref(page, model, route.params) : buildHash(['home'], route.params);
  };
  const info = model.dataset.dataset;
  const tiles = model.components.size <= TILES_UP_TO;
  const domains = site.page('section/architecture')?.children ?? [];
  const interactions = model.interactions.size;

  return (
    <section className="hub-view" aria-labelledby="hub-title">
      <header className="hub-head">
        <h1 id="hub-title">{info.name}</h1>
        {info.description && <p className="lead">{info.description}</p>}
        <p className="counts">
          {model.components.size} components, {interactions} known interactions, {model.flows.size}{' '}
          flows, {model.dataStores.size} data stores, {model.documents.size} contracts and{' '}
          {model.deploymentResources.size} deployment resources. Interactions are the ones recorded
          in this dataset, not a guaranteed complete inventory.
        </p>
      </header>
      <StartHere />
      <p className="muted hub-hint">
        Point at anything on the board to see where it leads; open it to go there. Ctrl+K jumps to
        any page.
      </p>
      <div className="hub-board" ref={board}>
        <svg className="hub-lines" aria-hidden="true">
          {lines.map((line, index) => (
            <path key={index} d={line} />
          ))}
        </svg>
        {GATES.map((gate) => {
          const info = SITE_FAMILIES.find((item) => item.family === gate.family);
          const items = nested(site, `section/${gate.family}`, gate.depth);
          return (
            <section
              key={gate.family}
              className={`hub-gate hub-${gate.side}`}
              aria-labelledby={`hub-${gate.family}`}
            >
              <h2 id={`hub-${gate.family}`}>
                <a href={href(`section/${gate.family}`)}>
                  <LineIcon name={gate.family} size={16} /> {info?.title}
                  <span aria-hidden="true"> →</span>
                </a>
              </h2>
              {items.length === 0 ? (
                <p className="muted">The dataset records none.</p>
              ) : (
                <ul>
                  {items.slice(0, GATE_ITEMS).map(({ key, depth }) => {
                    const page = site.page(key);
                    if (!page) return null;
                    return (
                      <li key={key}>
                        <a
                          href={href(key)}
                          className={`hub-pin hub-depth-${Math.min(depth, 3)} hub-slot-${pageSlot(page, model)}${state(key)}`}
                          {...point(key)}
                        >
                          <PageIcon page={page} size={13} />
                          <span>{page.title}</span>
                        </a>
                      </li>
                    );
                  })}
                  {items.length > GATE_ITEMS && (
                    <li>
                      <a className="hub-more" href={href(`section/${gate.family}`)}>
                        and {items.length - GATE_ITEMS} more
                      </a>
                    </li>
                  )}
                </ul>
              )}
            </section>
          );
        })}
        <section className="hub-land" aria-labelledby="hub-architecture">
          <div className="hub-land-head">
            <h2 id="hub-architecture">
              <a href={href('section/architecture')}>
                <LineIcon name="architecture" size={16} /> Architecture
              </a>
            </h2>
            <span className="hub-open">
              Open as{' '}
              {GRAPH_RENDERERS.filter(
                (renderer) =>
                  renderer.draws?.({ page: 'overview', perspective: 'logical' }) ?? true,
              ).map((renderer, index) => (
                <a
                  key={renderer.id}
                  href={buildHash([], route.params, {
                    graph: index === 0 ? undefined : renderer.id,
                    domain: undefined,
                  })}
                >
                  {renderer.label}
                </a>
              ))}
            </span>
          </div>
          <div className="hub-districts">
            {domains.map((key) => {
              const district = site.page(key);
              if (!district) return null;
              const members = site.componentsIn(key);
              return (
                <div
                  key={key}
                  className={`hub-district hub-slot-${pageSlot(district, model)}${state(key)}`}
                >
                  <a className="hub-district-name" href={href(key)} {...point(key)}>
                    {district.title}
                    {!tiles && <span className="muted"> · {members.length} components</span>}
                  </a>
                  {tiles && (
                    <ul>
                      {members.map((id) => {
                        const tile = site.page(`component/${id}`);
                        if (!tile) return null;
                        return (
                          <li key={id}>
                            <a
                              href={href(tile.key)}
                              className={`hub-tile${state(tile.key)}`}
                              {...point(tile.key)}
                            >
                              <PageIcon page={tile} size={15} />
                              <span>{tile.title}</span>
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </section>
  );
}

/** A section's pages and their children down to a depth, in tree order. */
function nested(site: SiteFacts, key: string, depth: number): { key: string; depth: number }[] {
  const result: { key: string; depth: number }[] = [];
  const walk = (parent: string, level: number) => {
    if (level > depth) return;
    for (const child of site.page(parent)?.children ?? []) {
      result.push({ key: child, depth: level });
      walk(child, level + 1);
    }
  };
  walk(key, 1);
  return result;
}

/** What lights up when the reader points at a page: what it leads to; for a domain or a store
 * also what its components or tables lead to. */
function litFor(site: SiteFacts, key: string): Set<string> {
  const keys = new Set([key, ...relatedKeys(site, key)]);
  const page = site.page(key);
  if (page?.kind === 'domain' || page?.kind === 'store')
    for (const child of page.children) {
      keys.add(child);
      for (const other of relatedKeys(site, child)) keys.add(other);
    }
  return keys;
}

function relatedKeys(site: SiteFacts, key: string): string[] {
  return site.related(key).flatMap((group) => group.links.map((link) => link.key));
}

/** Lines from the page pointed at to everything on the board it leads to. */
function useLines(
  board: RefObject<HTMLDivElement | null>,
  site: SiteFacts,
  hover: string | undefined,
): string[] {
  const [lines, setLines] = useState<string[]>([]);
  useLayoutEffect(() => {
    const element = board.current;
    if (!element || !hover) {
      setLines([]);
      return;
    }
    const origin = element.getBoundingClientRect();
    const find = (key: string) =>
      element.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`) ?? undefined;
    const box = (target: HTMLElement): Box => {
      const rect = target.getBoundingClientRect();
      return {
        left: rect.left - origin.left,
        top: rect.top - origin.top,
        right: rect.right - origin.left,
        bottom: rect.bottom - origin.top,
      };
    };
    /** The part of the board a page sits in: the architecture or one of the gates. */
    const part = (target: HTMLElement) => target.closest('.hub-land, .hub-gate');
    const pointed = find(hover);
    if (!pointed) return;
    const from = box(pointed);
    // Lines cross from one part of the board to another. Within a part, such as a component and
    // its domain or the components beside it, the pages are only lit.
    const paths = [...new Set(relatedKeys(site, hover))].flatMap((key) => {
      const target = find(key);
      if (!target || part(target) === part(pointed)) return [];
      const path = connector(from, box(target));
      return path ? [path] : [];
    });
    setLines(paths);
  }, [board, site, hover]);
  return lines;
}
