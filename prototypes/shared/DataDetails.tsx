import { Fragment, useState, type ReactNode } from 'react';
import { domainOf, model, VIEWER_URL } from './data.ts';
import './data.css';
import { Details, type Selection } from './Details.tsx';
import './details.css';
import {
  componentName,
  entity as entityFacts,
  entityName,
  modeLetters,
  modeText,
  qualifiedName,
  reads,
  store as storeFacts,
  storeOfComponent,
  writes,
  type AccessFacts,
  type EntityFacts,
  type LinkFacts,
  type Mode,
} from './entities.ts';
import { KindIcon } from './kinds.tsx';

export type DataSelection =
  Selection | { type: 'entity'; id: string } | { type: 'store'; id: string };

type Action = { label: string; run(): void };

/**
 * The same facts about data in every prototype: a table's fields, keys and links, who
 * writes and reads it, and where its structure comes from; or a store with its tables.
 * Components and domains show the shared component details, with their tables as links.
 */
export function DataDetails({
  selection,
  onSelect,
  actions,
  snapshotId,
}: {
  selection: DataSelection | undefined;
  onSelect(selection: DataSelection): void;
  actions?: Action[];
  /** The snapshot the drawing shows, so the panel can say what differs from it. */
  snapshotId?: string;
}) {
  // The store selection whose panel shows the store as a component. The prototypes map a
  // selected data-store component back to its store, so the panel keeps this itself; it ends
  // when the selection changes.
  const [asComponent, setAsComponent] = useState<DataSelection>();
  if (selection === undefined) {
    return (
      <aside className="details" aria-label="Details">
        <p className="details-empty">
          Select a table, a database or a component to see the fields, who writes and reads them,
          and where the structure comes from.
        </p>
      </aside>
    );
  }
  if (selection.type === 'entity') {
    return (
      <aside className="details" aria-label="Details">
        <EntityDetails
          id={selection.id}
          onSelect={onSelect}
          actions={actions}
          snapshotId={snapshotId}
        />
      </aside>
    );
  }
  if (selection.type === 'store') {
    const facts = storeFacts(selection.id);
    if (facts && asComponent === selection) {
      return (
        <Details
          selection={{ type: 'component', id: facts.componentId }}
          onSelect={onSelect}
          actions={[{ label: 'Back to its tables', run: () => setAsComponent(undefined) }]}
          onSelectEntity={(id) => onSelect({ type: 'entity', id })}
        />
      );
    }
    return (
      <aside className="details" aria-label="Details">
        <StoreDetails
          id={selection.id}
          onSelect={onSelect}
          actions={actions}
          onShowComponent={() => setAsComponent(selection)}
        />
      </aside>
    );
  }
  return (
    <Details
      selection={selection}
      onSelect={onSelect}
      actions={actions}
      onSelectEntity={(id) => onSelect({ type: 'entity', id })}
    />
  );
}

/** A table drawn as a grid; the line icon for an entity. */
export function TableIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="kind-icon"
    >
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <path d="M3.5 9.5h17M3.5 14.5h17M10 9.5v10" />
    </svg>
  );
}

/** A key for a primary key, an arrow for a field that points elsewhere, in a 24-unit box. */
export function FieldGlyph({
  primary,
  pointsTo,
  x = 0,
  y = 0,
  size = 13,
}: {
  primary: boolean;
  pointsTo: boolean;
  x?: number;
  y?: number;
  size?: number;
}) {
  const scale = size / 24;
  if (primary) {
    return (
      <g transform={`translate(${x},${y}) scale(${scale})`} className="glyph glyph-key">
        <circle cx="8" cy="12" r="4.5" />
        <path d="M12.5 12H21M17.5 12v3.5M20.5 12v2.5" />
      </g>
    );
  }
  if (pointsTo) {
    return (
      <g transform={`translate(${x},${y}) scale(${scale})`} className="glyph glyph-ref">
        <path d="M4 12h14M13 6.5 18.5 12 13 17.5" />
      </g>
    );
  }
  return null;
}

/** The field glyph for HTML: a key, an arrow, or an empty place holder. */
export function FieldMark({ primary, pointsTo }: { primary: boolean; pointsTo: boolean }) {
  if (!primary && !pointsTo) return <span className="field-mark" aria-hidden="true" />;
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 13 13"
      className="field-mark"
      role="img"
      aria-label={primary ? 'Primary key' : 'Points to another table'}
    >
      <FieldGlyph primary={primary} pointsTo={pointsTo} />
    </svg>
  );
}

export function ModeChip({ mode }: { mode: Mode }) {
  return (
    <span className={`mode-chip is-${mode}`} title={modeText(mode)}>
      {modeLetters(mode)}
    </span>
  );
}

function linkText(link: LinkFacts, outgoing: boolean): string {
  const kind = link.enforced ? 'foreign key' : `${link.basis} relation`;
  const cardinality = outgoing
    ? link.cardinality
    : link.cardinality === 'many-to-one'
      ? 'one-to-many'
      : link.cardinality === 'one-to-many'
        ? 'many-to-one'
        : link.cardinality;
  return `${kind} · ${cardinality.replaceAll('-', ' ')}${link.crossStore ? ' · across databases' : ''}`;
}

function snapshotLabel(facts: EntityFacts, id: string): string {
  return facts.snapshots.find((item) => item.id === id)?.label ?? id;
}

function EntityDetails({
  id,
  onSelect,
  actions,
  snapshotId,
}: {
  id: string;
  onSelect(selection: DataSelection): void;
  actions: Action[] | undefined;
  snapshotId: string | undefined;
}) {
  const facts = entityFacts(id);
  if (!facts) return <p className="details-empty">Unknown table.</p>;
  const domain = domainOf(facts.storeComponentId);
  const missingIn = facts.snapshots.filter((item) => !facts.describedIn.includes(item.id));
  const differing = facts.differences.filter((item) => item.items.length > 0);
  const writers = facts.access.filter((item) => writes(item.mode));
  const readers = facts.access.filter((item) => reads(item.mode));
  const pick = (selection: DataSelection) => () => onSelect(selection);
  return (
    <div className="details-body">
      <header className="details-head">
        <span className="details-icon">
          <TableIcon size={22} />
        </span>
        <div>
          <h2>
            <code className="entity-title">{facts.qualifiedName}</code>
          </h2>
          <p className="details-meta">
            {capitalize(facts.kind)} in{' '}
            <button
              type="button"
              className="details-link"
              onClick={pick({ type: 'store', id: facts.storeId })}
            >
              {facts.storeName}
            </button>{' '}
            · {facts.engine}
          </p>
        </div>
      </header>
      <p className="details-chips">
        {domain && <span className="chip">{domain.name}</span>}
        {missingIn.map((item) => (
          <span key={item.id} className="chip warn">
            not in {item.label}
          </span>
        ))}
        {differing.map((item) => (
          <span key={item.snapshotId} className="chip warn">
            differs in {snapshotLabel(facts, item.snapshotId)}
          </span>
        ))}
      </p>
      {facts.description && <p className="details-purpose">{facts.description}</p>}
      <ActionButtons actions={actions} />
      <AccessList title="Written by" items={writers} onSelect={onSelect} />
      <AccessList title="Read by" items={readers} onSelect={onSelect} />
      <section>
        <h3>
          Fields <span className="muted">({facts.fields.length})</span>
        </h3>
        <table className="field-table">
          <tbody>
            {facts.fields.map((field) => {
              const shown = snapshotId && facts.describedIn.includes(snapshotId);
              const shownMissing =
                shown && facts.fieldsListedIn.includes(snapshotId) && !field.in[snapshotId];
              // A link merged from other snapshots that the shown one does not describe.
              const linkMissingIn =
                shown && field.pointsTo && !field.pointsTo.in.includes(snapshotId)
                  ? snapshotLabel(facts, snapshotId)
                  : undefined;
              return (
                <tr key={field.name} className={shownMissing ? 'is-missing' : undefined}>
                  <td className="field-mark-cell">
                    <FieldMark primary={field.primary} pointsTo={field.pointsTo !== undefined} />
                  </td>
                  <td>
                    <code className="field-name">{field.name}</code>
                    {field.description && <span className="details-sub">{field.description}</span>}
                    {field.differences.map((difference) => (
                      <span key={difference.snapshotId} className="details-sub warn-text">
                        {snapshotLabel(facts, difference.snapshotId)}: {difference.text}
                      </span>
                    ))}
                    {field.pointsTo && (
                      <span className={`details-sub${linkMissingIn ? ' warn-text' : ''}`}>
                        →{' '}
                        <button
                          type="button"
                          className="details-link"
                          onClick={pick({ type: 'entity', id: field.pointsTo.entityId })}
                        >
                          {entityName(field.pointsTo.entityId)}.{field.pointsTo.field}
                        </button>
                        {!field.pointsTo.enforced && ' (not enforced)'}
                        {linkMissingIn && ` (not in ${linkMissingIn})`}
                      </span>
                    )}
                  </td>
                  <td className="field-type">
                    <code>{field.type}</code>
                    {field.nullable && <span className="muted"> null</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <LinkList title="Points to" links={facts.links} outgoing onSelect={onSelect} />
      <LinkList
        title="Pointed to by"
        links={facts.linkedFrom}
        outgoing={false}
        onSelect={onSelect}
      />
      {(facts.keys.some((key) => key.kind !== 'foreign') || facts.indexes.length > 0) && (
        <section>
          <h3>Keys and indexes</h3>
          <ul className="details-plain">
            {facts.keys
              .filter((key) => key.kind !== 'foreign')
              .map((key) => (
                <li key={`${key.kind}-${key.fields.join()}`}>
                  <span className="muted">{key.kind === 'primary' ? 'Primary key' : 'Unique'}</span>{' '}
                  <code>{key.fields.join(', ')}</code>
                  {key.name && <span className="muted"> · {key.name}</span>}
                  {key.description && <span className="details-sub">{key.description}</span>}
                </li>
              ))}
            {facts.indexes.map((index) => (
              <li key={`${index.name}-${index.fields.join()}-${index.unique}`}>
                <span className="muted">{index.unique ? 'Unique index' : 'Index'}</span>{' '}
                <code>{index.name}</code> on <code>{index.fields.join(', ')}</code>
                {index.in.length < facts.describedIn.length && (
                  <span className="details-sub warn-text">
                    only in {index.in.map((item) => snapshotLabel(facts, item)).join(', ')}
                  </span>
                )}
                {index.description && <span className="details-sub">{index.description}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h3>Where the structure comes from</h3>
        <ul className="details-plain">
          {facts.snapshots.map((snapshot) => {
            const difference = facts.differences.find((item) => item.snapshotId === snapshot.id);
            const described = facts.describedIn.includes(snapshot.id);
            return (
              <li key={snapshot.id}>
                <strong>{snapshot.label}</strong> <span className="muted">· {snapshot.note}</span>
                {!described && (
                  <span className="details-sub warn-text">Does not describe this table.</span>
                )}
                {described && difference && difference.items.length === 0 && (
                  <span className="details-sub">
                    Same as {snapshotLabel(facts, facts.describedIn[0] ?? '')}.
                  </span>
                )}
                {difference?.items.map((item) => (
                  <span key={item} className="details-sub warn-text">
                    {item}
                  </span>
                ))}
              </li>
            );
          })}
        </ul>
      </section>
      {VIEWER_URL && (
        <p>
          <a
            href={`${VIEWER_URL}#/data/${facts.storeId}/${facts.id}?dataset=demo`}
            target="_blank"
            rel="noreferrer"
          >
            Open in DomainMap
          </a>
        </p>
      )}
    </div>
  );
}

function AccessList({
  title,
  items,
  onSelect,
}: {
  title: string;
  items: AccessFacts[];
  onSelect(selection: DataSelection): void;
}) {
  return (
    <section>
      <h3>
        {title} <span className="muted">({items.length})</span>
      </h3>
      {items.length === 0 ? (
        <p className="details-none">Nothing in the dataset.</p>
      ) : (
        <ul className="details-links">
          {items.map((item) => (
            <li key={item.componentId}>
              <button
                type="button"
                className="details-link"
                onClick={() => onSelect({ type: 'component', id: item.componentId })}
              >
                {componentName(item.componentId)}
              </button>{' '}
              <ModeChip mode={item.mode} />
              <span className="details-sub">
                {item.interactions.map((interaction) => interaction.name).join(', ')}
              </span>
              {item.flows.length > 0 && (
                <span className="details-sub">
                  In{' '}
                  {item.flows.map((flow, index) => (
                    <Fragment key={flow.id}>
                      {index > 0 && ', '}
                      {flow.name}
                      {flow.via && <span className="muted"> (through {flow.via})</span>}
                    </Fragment>
                  ))}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function LinkList({
  title,
  links,
  outgoing,
  onSelect,
}: {
  title: string;
  links: LinkFacts[];
  outgoing: boolean;
  onSelect(selection: DataSelection): void;
}) {
  if (links.length === 0) return null;
  return (
    <section>
      <h3>{title}</h3>
      <ul className="details-links">
        {links.map((link) => {
          const other = outgoing ? link.toEntityId : link.fromEntityId;
          return (
            <li key={link.id}>
              <button
                type="button"
                className="details-link"
                onClick={() => onSelect({ type: 'entity', id: other })}
              >
                <code>{qualifiedName(other)}</code>
              </button>{' '}
              <span className="muted">
                by <code>{link.fromFields.join(', ')}</code>
              </span>
              <span className={`details-sub${link.enforced ? '' : ' warn-text'}`}>
                {linkText(link, outgoing)}
              </span>
              {link.description && <span className="details-sub">{link.description}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function StoreDetails({
  id,
  onSelect,
  actions,
  onShowComponent,
}: {
  id: string;
  onSelect(selection: DataSelection): void;
  actions: Action[] | undefined;
  onShowComponent(): void;
}) {
  const facts = storeFacts(id);
  if (!facts) return <p className="details-empty">Unknown data store.</p>;
  const component = model.components.get(facts.componentId);
  const domain = domainOf(facts.componentId);
  return (
    <div className="details-body">
      <header className="details-head">
        <span className="details-icon">
          <KindIcon kind="data-store" size={22} />
        </span>
        <div>
          <h2>{facts.name}</h2>
          <p className="details-meta">
            Data store · {facts.engine} · {facts.entities.length} tables
          </p>
        </div>
      </header>
      {domain && (
        <p className="details-chips">
          <span className="chip">{domain.name}</span>
        </p>
      )}
      {(facts.description ?? component?.purpose) && (
        <p className="details-purpose">{facts.description ?? component?.purpose}</p>
      )}
      <ActionButtons actions={actions} />
      {facts.namespaces.map((namespace) => (
        <section key={namespace.name}>
          <h3>{namespace.name ? `Schema ${namespace.name}` : 'Tables'}</h3>
          <ul className="details-links">
            {namespace.entities.map((entityId) => {
              const entity = entityFacts(entityId);
              return (
                <li key={entityId}>
                  <button
                    type="button"
                    className="details-link"
                    onClick={() => onSelect({ type: 'entity', id: entityId })}
                  >
                    <code>{entityName(entityId)}</code>
                  </button>{' '}
                  <span className="muted">{entity?.fields.length ?? 0} fields</span>
                  {entity?.description && <span className="details-sub">{entity.description}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <section>
        <h3>Used by</h3>
        <ul className="details-links">
          {facts.users.map((user) => (
            <li key={user.componentId}>
              <button
                type="button"
                className="details-link"
                onClick={() => onSelect({ type: 'component', id: user.componentId })}
              >
                {componentName(user.componentId)}
              </button>{' '}
              <ModeChip mode={user.mode} />
              <span className="details-sub">{user.entities.map(entityName).join(', ')}</span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>Where the structure comes from</h3>
        <ul className="details-plain">
          {facts.snapshots.map((snapshot) => (
            <li key={snapshot.id}>
              <strong>{snapshot.label}</strong> <span className="muted">· {snapshot.note}</span>
              {snapshot.description && <span className="details-sub">{snapshot.description}</span>}
            </li>
          ))}
        </ul>
      </section>
      <p>
        <button type="button" className="details-link" onClick={onShowComponent}>
          The {facts.name} as a component
        </button>
      </p>
      {VIEWER_URL && (
        <p>
          <a href={`${VIEWER_URL}#/data/${facts.id}?dataset=demo`} target="_blank" rel="noreferrer">
            Open in DomainMap
          </a>
        </p>
      )}
    </div>
  );
}

function ActionButtons({ actions }: { actions: Action[] | undefined }): ReactNode {
  if (!actions || actions.length === 0) return null;
  return (
    <p className="details-actions">
      {actions.map((action) => (
        <button key={action.label} type="button" className="details-button" onClick={action.run}>
          {action.label}
        </button>
      ))}
    </p>
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** What a click on a data-store component should show in a data prototype: its store. */
export function dataSelectionFor(componentId: string): DataSelection {
  const storeId = storeOfComponent(componentId);
  return storeId ? { type: 'store', id: storeId } : { type: 'component', id: componentId };
}
