import {
  componentLabel,
  contractTargetOf,
  describeContracts,
  type ContractOperation,
  type SearchResult,
  type SitePage,
} from '@domain-map/core';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useModel } from '../app/dataset.tsx';
import { buildHash, navigate, useRoute } from '../app/router.ts';
import { LineIcon, PageIcon } from './icons.tsx';
import './nav.css';
import { pageHref, pageLabel, pageOfRoute, useSite } from './site.ts';

interface Row {
  key: string;
  href: string;
  title: string;
  label: string;
  page?: SitePage;
  /** Why it matched, when not by its name, or how it relates to the current page. */
  note?: string;
  group: string;
}

/** The key of the page a search result is about, and why it matched when not by name. */
function pageKeyOf(result: SearchResult): string | undefined {
  switch (result.type) {
    case 'component':
      return `component/${result.id}`;
    case 'system':
      return `system/${result.id}`;
    case 'flow':
      return `flow/${result.id}`;
    case 'document':
      return `contract/${result.id}`;
    case 'dataEntity':
      return `entity/${result.id}`;
    case 'deploymentResource':
      return `resource/${result.id}`;
    default:
      return undefined;
  }
}

/** How an operation is known: its method and path, its channel, or its name. */
function operationTitle(operation: ContractOperation): string {
  if (operation.method && operation.path)
    return `${operation.method.toUpperCase()} ${operation.path}`;
  return operation.channel ?? operation.name;
}

/** How well the query words match an operation: every word must match one of its names. */
function operationScore(operation: ContractOperation, words: readonly string[]): number {
  const fields: [number, string | undefined][] = [
    [10, operation.name],
    [9, operationTitle(operation)],
    [8, operation.path],
    [6, operation.channel],
    [6, operation.message],
    [3, operation.title],
    [1, operation.summary],
  ];
  let score = 0;
  for (const word of words) {
    const best = Math.max(
      ...fields.map(([weight, text]) => (text ? weight * quality(text, word) : 0)),
    );
    if (best === 0) return 0;
    score += best;
  }
  return score;
}

function quality(text: string, word: string): number {
  const lower = text.toLowerCase();
  if (lower === word) return 4;
  if (lower.startsWith(word)) return 3;
  if (lower.split(/[^a-z0-9]+/).some((part) => part.startsWith(word))) return 2;
  return lower.includes(word) ? 1 : 0;
}

/** The palette itself: a search box over every page, and the rows it finds. */
export default function PaletteDialog({ onClose }: { onClose(): void }) {
  const site = useSite();
  const { model, search } = useModel();
  const route = useRoute();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<Element | null>(null);
  const current = pageOfRoute(route, site).key;

  useEffect(() => {
    opener.current = document.activeElement;
    input.current?.focus();
    return () => {
      if (opener.current instanceof HTMLElement) opener.current.focus();
    };
  }, []);

  // A component says which domain it is in, so that a result shows where it belongs.
  const row = (page: SitePage, group: string, note?: string): Row => ({
    key: `${group}:${page.key}`,
    href: pageHref(page, model, route.params),
    title: page.title,
    label:
      page.kind === 'component' && page.domainId
        ? `${pageLabel(page)} in ${model.domains.get(page.domainId)?.name ?? page.domainId}`
        : pageLabel(page),
    page,
    group,
    ...(note ? { note } : {}),
  });
  // The operations of the contracts, read when the palette first searches.
  const operations = useMemo(
    () => (query.trim() === '' ? [] : [...describeContracts(model).operations.values()]),
    // The list depends on the model only, and on whether anything is typed yet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model, query.trim() === ''],
  );

  const rows = useMemo((): Row[] => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      const related = site.related(current).flatMap((group) =>
        group.links.slice(0, 8).flatMap((link) => {
          const page = site.page(link.key);
          return page ? [row(page, group.title, link.note)] : [];
        }),
      );
      const sections = (site.page('home')?.children ?? []).flatMap((key) => {
        const page = site.page(key);
        return page ? [row(page, 'Sections')] : [];
      });
      return [...related, ...sections].slice(0, 40);
    }
    const scores = new Map<string, { score: number; note?: string }>();
    const add = (key: string, score: number, note?: string) => {
      const known = scores.get(key);
      if (!known || known.score < score) scores.set(key, { score, ...(note ? { note } : {}) });
    };
    const extra: Row[] = [];
    for (const result of search.search(query, 60)) {
      const key = pageKeyOf(result);
      const note = ['name', 'term'].includes(result.field)
        ? undefined
        : `matches its ${result.field}`;
      if (key) add(key, result.score, note);
      else if (result.type === 'glossaryTerm')
        extra.push({
          key: `term:${result.id}`,
          href: buildHash(['glossary'], route.params, { term: result.id }),
          title: result.label,
          label: 'Glossary term',
          group: 'Results',
        });
      else if (result.type === 'interaction') {
        const interaction = model.interactions.get(result.id);
        if (interaction)
          extra.push({
            key: `interaction:${result.id}`,
            href: buildHash(['pair', interaction.sourceId, interaction.targetId], route.params, {
              interaction: result.id,
            }),
            title: result.label,
            label: `Interaction, ${componentLabel(model, interaction.sourceId).name} → ${componentLabel(model, interaction.targetId).name}`,
            group: 'Results',
          });
      }
    }
    // Page titles cover what the index does not: domains, stores, sections.
    for (const page of site.pages.values()) {
      let score = 0;
      for (const word of words) {
        const best = Math.max(
          8 * quality(page.title, word),
          2 * quality(pageLabel(page), word),
          quality(page.summary, word),
        );
        if (best === 0) {
          score = 0;
          break;
        }
        score += best;
      }
      if (score > 0) add(page.key, score);
    }
    const scored: { row: Row; score: number }[] = [...scores].flatMap(([key, hit]) => {
      const page = site.page(key);
      return page ? [{ row: row(page, 'Results', hit.note), score: hit.score }] : [];
    });
    // An operation leads straight to its place in the contract, for those who want one call.
    const from = window.location.hash.replace(/^#/, '');
    for (const operation of operations) {
      const score = operationScore(operation, words);
      if (score === 0) continue;
      const target = contractTargetOf(model, operation);
      const title = operationTitle(operation);
      scored.push({
        score,
        row: {
          key: `operation:${operation.key}`,
          href: buildHash(['contract', operation.documentId], route.params, {
            op: target.operationId,
            method: target.method,
            path: target.path,
            channel: target.channel,
            message: target.message,
            label: target.label,
            from,
          }),
          title,
          label: `Operation in ${model.documents.get(operation.documentId)?.name ?? operation.documentId}`,
          group: 'Results',
          ...(operation.name !== title ? { note: operation.name } : {}),
        },
      });
    }
    const found = scored
      .sort((a, b) => b.score - a.score || a.row.title.localeCompare(b.row.title))
      .slice(0, 30)
      .map((item) => item.row);
    return [...found, ...extra.slice(0, 10)];
    // The rows depend on the query and the page only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, current, site, search, operations]);

  const go = (target: Row | undefined) => {
    if (!target) return;
    navigate(target.href);
    onClose();
  };
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') onClose();
    else if (event.key === 'ArrowDown') setActive((index) => Math.min(index + 1, rows.length - 1));
    else if (event.key === 'ArrowUp') setActive((index) => Math.max(index - 1, 0));
    else if (event.key === 'Enter') go(rows[active]);
    else return;
    event.preventDefault();
  };

  let group = '';
  return (
    <div className="nav-backdrop" onMouseDown={onClose}>
      <div
        className="nav-palette"
        role="dialog"
        aria-modal="true"
        aria-label="Search or jump to"
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={onKey}
      >
        <input
          ref={input}
          className="nav-palette-input"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={rows[active] ? `${listId}-${active}` : undefined}
          aria-label="Search"
          placeholder="Search components, flows, operations, tables, contracts…"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
        />
        <ul id={listId} role="listbox" className="nav-palette-list" aria-label="Pages">
          {rows.length === 0 && <li className="muted">Nothing matches.</li>}
          {rows.map((item, index) => {
            const heading = item.group !== group ? item.group : undefined;
            group = item.group;
            return (
              <li key={item.key} role="presentation">
                {heading && (
                  <p className="nav-palette-group" role="presentation">
                    {heading === 'Results' || heading === 'Sections'
                      ? heading
                      : `${heading} (from this page)`}
                  </p>
                )}
                <a
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  href={item.href}
                  className="nav-palette-row"
                  onMouseEnter={() => setActive(index)}
                  onClick={onClose}
                >
                  <span className="nav-row-icon">
                    {item.page ? (
                      <PageIcon page={item.page} size={16} />
                    ) : (
                      <LineIcon name="search" size={16} />
                    )}
                  </span>
                  <span className="nav-palette-title">{item.title}</span>
                  <span className="nav-palette-label">
                    {item.label}
                    {item.note ? ` · ${item.note}` : ''}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
        <p className="nav-palette-hint muted">
          ↑ ↓ to move, Enter to open, Esc to close. With nothing typed, the pages this one leads to.
        </p>
      </div>
    </div>
  );
}
