import { useState } from 'react';
import { TableIcon } from './DataDetails.tsx';
import { entities } from './entities.ts';

export interface Found {
  entityId: string;
  /** Set when a field matched rather than the table itself. */
  field?: string;
}

/** Finds tables by name and fields by name, across every store. */
export function DataSearch({ onPick }: { onPick(found: Found): void }) {
  const [text, setText] = useState('');
  const query = text.trim().toLowerCase();
  const matches: (Found & { label: string; sub: string })[] = [];
  if (query) {
    for (const facts of entities) {
      if (facts.qualifiedName.toLowerCase().includes(query)) {
        matches.push({ entityId: facts.id, label: facts.qualifiedName, sub: facts.storeName });
      }
    }
    for (const facts of entities) {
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
    <div className="search-box">
      <input
        className="search"
        type="search"
        placeholder="Find a table or field"
        aria-label="Find a table or field"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {matches.length > 0 && (
        <ul className="search-results">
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
