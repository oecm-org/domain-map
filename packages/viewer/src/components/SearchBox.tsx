import type { SearchResult } from '@domain-map/core';
import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { useModel } from '../app/dataset.tsx';
import { navigate } from '../app/router.ts';
import { useHref } from './links.tsx';

const TYPE_LABELS: Record<string, string> = {
  component: 'Component',
  interaction: 'Interaction',
  dataEntity: 'Data',
  glossaryTerm: 'Term',
  flow: 'Flow',
  document: 'Contract',
};

/** Searches names, aliases, codenames, repositories, identifiers, interactions and data. */
export function SearchBox() {
  const { model, search } = useModel();
  const href = useHref();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);

  const target = (result: SearchResult): string | undefined => {
    switch (result.type) {
      case 'component':
        return href(['component', result.id]);
      case 'interaction': {
        const interaction = model.interactions.get(result.id);
        return interaction
          ? href(['pair', interaction.sourceId, interaction.targetId], { interaction: result.id })
          : undefined;
      }
      case 'dataEntity': {
        const store = model.dataEntities.get(result.id)?.store;
        return store ? href(['data', store.id, result.id]) : undefined;
      }
      case 'flow':
        return href(['flow', result.id]);
      case 'document':
        return href(['contract', result.id]);
      case 'glossaryTerm': {
        return href(['glossary'], { term: result.id });
      }
      default:
        return undefined;
    }
  };

  const results = useMemo(
    () =>
      search
        .search(query, 40)
        .map((result) => ({ result, href: target(result) }))
        .filter((item): item is { result: SearchResult; href: string } => item.href !== undefined)
        .slice(0, 12),
    [search, query],
  );

  const choose = (index: number) => {
    const item = results[index];
    if (!item) return;
    navigate(item.href);
    setOpen(false);
    setQuery('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive((index) => Math.min(index + 1, results.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(active);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="search" role="search">
      <input
        type="search"
        placeholder="Search components, names, codenames, tables..."
        aria-label="Search"
        aria-controls={listId}
        aria-expanded={open && results.length > 0}
        aria-activedescendant={open && results[active] ? `${listId}-${active}` : undefined}
        role="combobox"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
      />
      {open && query && (
        <ul id={listId} role="listbox" className="search-results">
          {results.length === 0 && <li className="search-empty">No matches</li>}
          {results.map(({ result, href: link }, index) => (
            <li
              key={`${result.type}:${result.id}`}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              className={index === active ? 'active' : undefined}
              onMouseDown={(event) => {
                event.preventDefault();
                navigate(link);
                setOpen(false);
                setQuery('');
              }}
            >
              <span className="search-type">{TYPE_LABELS[result.type] ?? result.type}</span>
              <span className="search-label">{result.label}</span>
              {result.field !== 'name' && result.field !== 'term' && (
                <span className="search-field">matched {result.field}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
