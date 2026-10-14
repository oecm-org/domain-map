import { useId, useState } from 'react';
import { TableIcon } from './DataDetails.tsx';
import { useDataScope } from './scope.ts';

export interface Found {
  entityId: string;
  /** Set when a field matched rather than the table itself. */
  field?: string;
}

/** Finds tables by name and fields by name, across every store. */
export function DataSearch({ onPick }: { onPick(found: Found): void }) {
  const scope = useDataScope();
  const [text, setText] = useState('');
  const list = useId();
  const query = text.trim().toLowerCase();
  const matches: (Found & { label: string; sub: string })[] = [];
  if (query) {
    for (const facts of scope.entities) {
      if (facts.qualifiedName.toLowerCase().includes(query)) {
        matches.push({ entityId: facts.id, label: facts.qualifiedName, sub: facts.storeName });
      }
      if (matches.length >= 8) break;
    }
    for (const facts of scope.entities) {
      if (matches.length >= 8) break;
      for (const field of facts.fields) {
        if (field.name.toLowerCase().includes(query)) {
          matches.push({
            entityId: facts.id,
            field: field.name,
            label: `${facts.name}.${field.name}`,
            sub: field.type,
          });
        }
      }
    }
  }
  return (
    <div className="data-search">
      <input
        type="search"
        placeholder="Find a table or field"
        aria-label="Find a table or field"
        aria-controls={list}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {matches.length > 0 && (
        <ul id={list} className="data-search-results">
          {matches.slice(0, 8).map((match) => (
            <li key={`${match.entityId}-${match.field ?? ''}`}>
              <button
                type="button"
                onClick={() => {
                  setText('');
                  onPick(
                    match.field
                      ? { entityId: match.entityId, field: match.field }
                      : { entityId: match.entityId },
                  );
                }}
              >
                <TableIcon size={14} /> <code>{match.label}</code>{' '}
                <span className="muted">{match.sub}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
