import type { ReactNode } from 'react';
import type { ContractField as Field } from '@domain-map/core';

/** The head of one field: its name, type, whether it is required, and its limits. */
export function FieldHead({
  field,
  onDefinition,
}: {
  field: Field;
  onDefinition?: ((name: string) => void) | undefined;
}) {
  const type =
    field.definition && onDefinition ? (
      <button
        type="button"
        className="ft-type ft-definition"
        onClick={(event) => {
          // Inside a summary the click would also open or close the field.
          event.preventDefault();
          event.stopPropagation();
          if (field.definition) onDefinition(field.definition);
        }}
      >
        {field.type}
      </button>
    ) : (
      <span className={`ft-type${field.definition ? ' ft-named' : ''}`}>{field.type}</span>
    );
  return (
    <span className="ft-head">
      <code className="ft-name">{field.name}</code>
      {field.location && <span className="ft-location">{field.location}</span>}
      {type}
      {field.required && <span className="ft-required">required</span>}
      {field.constraints.map((limit) => (
        <span key={limit} className="ft-limit">
          {limit}
        </span>
      ))}
    </span>
  );
}

function FieldBody({ field }: { field: Field }) {
  return (
    <>
      {field.description && <p className="ft-description">{field.description}</p>}
      {field.values && (
        <p className="ft-values">
          {field.values.map((value) => (
            <code key={value}>{value}</code>
          ))}
        </p>
      )}
      {field.circular && (
        <p className="ft-description muted">Contains {field.definition} again, as above.</p>
      )}
    </>
  );
}

/**
 * Fields as an expandable tree: nested structures open down to openDepth, so the usual
 * answers need no clicks.
 */
export function FieldTree({
  fields,
  openDepth = 1,
  depth = 0,
  onDefinition,
  empty,
}: {
  fields: readonly Field[];
  openDepth?: number;
  depth?: number;
  onDefinition?: ((name: string) => void) | undefined;
  empty?: ReactNode;
}) {
  if (fields.length === 0) return empty ? <>{empty}</> : null;
  return (
    <ul className="ft" aria-label={depth === 0 ? 'Fields' : undefined}>
      {fields.map((field) => (
        <li key={`${field.location ?? ''}:${field.name}`} className="ft-field">
          {field.children.length > 0 ? (
            <details open={depth < openDepth}>
              <summary>
                <FieldHead field={field} onDefinition={onDefinition} />
              </summary>
              <FieldBody field={field} />
              <FieldTree
                fields={field.children}
                openDepth={openDepth}
                depth={depth + 1}
                onDefinition={onDefinition}
              />
            </details>
          ) : (
            <>
              <FieldHead field={field} onDefinition={onDefinition} />
              <FieldBody field={field} />
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
