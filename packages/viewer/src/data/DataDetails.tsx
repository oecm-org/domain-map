import {
  componentLabel,
  readsData,
  writesData,
  type AccessFacts,
  type AccessMode,
  type EntityFacts,
  type LinkFacts,
} from '@domain-map/core';
import { Fragment, type ReactNode } from 'react';
import { useHref } from '../components/links.tsx';
import { KindIcon } from '../diagram/kinds.tsx';
import './data.css';
import type { DataSelection } from './renderer.ts';
import { modeLetters, modeText, useDataScope } from './scope.ts';

export interface DataDetailsProps {
  selection: DataSelection | undefined;
  selectionHref(selection: DataSelection | undefined): string;
  /** The snapshot the drawing shows, so the panel can say what differs from it. */
  snapshotId?: string | undefined;
  /** What the panel says when nothing is selected. */
  empty?: ReactNode;
  /** Buttons the view adds for the selection, such as "Show its surroundings". */
  actions?: readonly { label: string; run(): void }[];
}

/**
 * The same facts about data in every drawn data view: a table's fields, keys and links, who
 * writes and reads it, and where its structure comes from; a store with its tables; or a
 * component with the tables it uses.
 */
export function DataDetails(props: DataDetailsProps) {
  const { selection } = props;
  return (
    <aside className="data-details" aria-label="Details">
      {selection === undefined ? (
        <p className="data-details-empty">
          {props.empty ??
            'Select a table, a database or a component to see the fields, who writes and reads them, and where the structure comes from.'}
        </p>
      ) : selection.type === 'entity' ? (
        <EntityDetails {...props} id={selection.id} />
      ) : selection.type === 'store' ? (
        <StoreDetails {...props} id={selection.id} />
      ) : (
        <ComponentDetails {...props} id={selection.id} />
      )}
    </aside>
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
      className="dm-kind-icon"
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
      <g transform={`translate(${x},${y}) scale(${scale})`} className="data-glyph data-glyph-key">
        <circle cx="8" cy="12" r="4.5" />
        <path d="M12.5 12H21M17.5 12v3.5M20.5 12v2.5" />
      </g>
    );
  }
  if (pointsTo) {
    return (
      <g transform={`translate(${x},${y}) scale(${scale})`} className="data-glyph data-glyph-ref">
        <path d="M4 12h14M13 6.5 18.5 12 13 17.5" />
      </g>
    );
  }
  return null;
}

/** The field glyph for HTML: a key, an arrow, or an empty place holder. */
export function FieldMark({ primary, pointsTo }: { primary: boolean; pointsTo: boolean }) {
  if (!primary && !pointsTo) return <span className="data-field-mark" aria-hidden="true" />;
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 13 13"
      className="data-field-mark"
      role="img"
      aria-label={primary ? 'Primary key' : 'Points to another table'}
    >
      <FieldGlyph primary={primary} pointsTo={pointsTo} />
    </svg>
  );
}

export function ModeChip({ mode }: { mode: AccessMode }) {
  return (
    <span className={`data-mode-chip data-is-${mode}`} title={modeText(mode)}>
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

function DomainChip({ componentId }: { componentId: string }) {
  const scope = useDataScope();
  const domainId = scope.model.components.get(componentId)?.domainId;
  const domain = domainId ? scope.model.domains.get(domainId) : undefined;
  if (!domain) return null;
  return <span className={`data-chip data-slot-${scope.slotOf(componentId)}`}>{domain.name}</span>;
}

function EntityDetails({
  id,
  selectionHref,
  snapshotId,
  actions,
}: DataDetailsProps & { id: string }) {
  const scope = useDataScope();
  const facts = scope.entity(id);
  if (!facts) return <p className="data-details-empty">Unknown table.</p>;
  const missingIn = facts.snapshots.filter((item) => !facts.describedIn.includes(item.id));
  const differing = facts.differences.filter((item) => item.items.length > 0);
  const writers = facts.access.filter((item) => writesData(item.mode));
  const readers = facts.access.filter((item) => readsData(item.mode));
  return (
    <div className="data-details-body">
      <header className="data-details-head">
        <span className="data-details-icon">
          <TableIcon size={22} />
        </span>
        <div>
          <h2>
            <code className="data-entity-title">{facts.qualifiedName}</code>
          </h2>
          <p className="data-details-meta">
            {capitalize(facts.kind)} in{' '}
            <a href={selectionHref({ type: 'store', id: facts.storeId })}>{facts.storeName}</a> ·{' '}
            {facts.engine}
          </p>
        </div>
      </header>
      <p className="data-details-chips">
        <DomainChip componentId={facts.storeComponentId} />
        {missingIn.map((item) => (
          <span key={item.id} className="data-chip data-is-warn">
            not in {item.label}
          </span>
        ))}
        {differing.map((item) => (
          <span key={item.snapshotId} className="data-chip data-is-warn">
            differs in {snapshotLabel(facts, item.snapshotId)}
          </span>
        ))}
      </p>
      {facts.description && <p className="data-details-purpose">{facts.description}</p>}
      <Actions actions={actions} />
      <AccessList title="Written by" items={writers} selectionHref={selectionHref} />
      <AccessList title="Read by" items={readers} selectionHref={selectionHref} />
      <section aria-label="Fields">
        <h3>
          Fields <span className="muted">({facts.fields.length})</span>
        </h3>
        {facts.fields.length === 0 ? (
          <p className="data-details-none">No snapshot lists its fields.</p>
        ) : (
          <table className="data-field-table">
            <tbody>
              {facts.fields.map((field) => {
                const shown = snapshotId !== undefined && facts.describedIn.includes(snapshotId);
                const shownMissing =
                  shown && facts.fieldsListedIn.includes(snapshotId) && !field.in[snapshotId];
                // A link merged from other snapshots that the shown one does not describe.
                const linkMissingIn =
                  shown && field.pointsTo && !field.pointsTo.in.includes(snapshotId)
                    ? snapshotLabel(facts, snapshotId)
                    : undefined;
                return (
                  <tr key={field.name} className={shownMissing ? 'data-is-missing' : undefined}>
                    <td className="data-field-mark-cell">
                      <FieldMark primary={field.primary} pointsTo={field.pointsTo !== undefined} />
                    </td>
                    <td>
                      <code className="data-field-name">{field.name}</code>
                      {field.description && (
                        <span className="data-details-sub">{field.description}</span>
                      )}
                      {field.differences.map((difference) => (
                        <span
                          key={difference.snapshotId}
                          className="data-details-sub data-warn-text"
                        >
                          {snapshotLabel(facts, difference.snapshotId)}: {difference.text}
                        </span>
                      ))}
                      {field.pointsTo && (
                        <span
                          className={`data-details-sub${linkMissingIn ? ' data-warn-text' : ''}`}
                        >
                          {'→'}{' '}
                          <a href={selectionHref({ type: 'entity', id: field.pointsTo.entityId })}>
                            {scope.entityName(field.pointsTo.entityId)}.{field.pointsTo.field}
                          </a>
                          {!field.pointsTo.enforced && ' (not enforced)'}
                          {linkMissingIn && ` (not in ${linkMissingIn})`}
                        </span>
                      )}
                    </td>
                    <td className="data-field-type">
                      <code>{field.type}</code>
                      {field.nullable && <span className="muted"> null</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
      <LinkList title="Points to" links={facts.links} outgoing selectionHref={selectionHref} />
      <LinkList
        title="Pointed to by"
        links={facts.linkedFrom}
        outgoing={false}
        selectionHref={selectionHref}
      />
      {(facts.keys.some((key) => key.kind !== 'foreign') || facts.indexes.length > 0) && (
        <section aria-label="Keys and indexes">
          <h3>Keys and indexes</h3>
          <ul className="data-details-plain">
            {facts.keys
              .filter((key) => key.kind !== 'foreign')
              .map((key) => (
                <li key={`${key.kind}-${key.fields.join()}`}>
                  <span className="muted">{key.kind === 'primary' ? 'Primary key' : 'Unique'}</span>{' '}
                  <code>{key.fields.join(', ')}</code>
                  {key.name && <span className="muted"> · {key.name}</span>}
                  {key.description && <span className="data-details-sub">{key.description}</span>}
                </li>
              ))}
            {facts.indexes.map((index) => (
              <li key={`${index.name}-${index.fields.join()}-${index.unique}`}>
                <span className="muted">{index.unique ? 'Unique index' : 'Index'}</span>{' '}
                <code>{index.name}</code> on <code>{index.fields.join(', ')}</code>
                {index.in.length < facts.describedIn.length && (
                  <span className="data-details-sub data-warn-text">
                    only in {index.in.map((item) => snapshotLabel(facts, item)).join(', ')}
                  </span>
                )}
                {index.description && <span className="data-details-sub">{index.description}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-label="Where the structure comes from">
        <h3>Where the structure comes from</h3>
        <ul className="data-details-plain">
          {facts.snapshots.map((snapshot) => {
            const difference = facts.differences.find((item) => item.snapshotId === snapshot.id);
            const described = facts.describedIn.includes(snapshot.id);
            return (
              <li key={snapshot.id}>
                <strong>{snapshot.label}</strong> <span className="muted">· {snapshot.note}</span>
                {!described && (
                  <span className="data-details-sub data-warn-text">
                    Does not describe this table.
                  </span>
                )}
                {described && difference && difference.items.length === 0 && (
                  <span className="data-details-sub">
                    Same as {snapshotLabel(facts, facts.describedIn[0] ?? '')}.
                  </span>
                )}
                {difference?.items.map((item) => (
                  <span key={item} className="data-details-sub data-warn-text">
                    {item}
                  </span>
                ))}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function AccessList({
  title,
  items,
  selectionHref,
}: {
  title: string;
  items: readonly AccessFacts[];
  selectionHref: DataDetailsProps['selectionHref'];
}) {
  const scope = useDataScope();
  const projects = new Set(items.flatMap((item) => scope.projectsOf(item.componentId)));
  return (
    <section aria-label={title}>
      <h3>
        {title}{' '}
        <span className="muted">
          ({items.length}
          {projects.size > 0 && ` in ${projects.size} project${projects.size === 1 ? '' : 's'}`})
        </span>
      </h3>
      {items.length === 0 ? (
        <p className="data-details-none">Nothing in the dataset.</p>
      ) : (
        <ul className="data-details-links">
          {items.map((item) => (
            <li key={item.componentId}>
              <a href={selectionHref({ type: 'component', id: item.componentId })}>
                {scope.componentName(item.componentId)}
              </a>{' '}
              <ModeChip mode={item.mode} />
              <ProjectChips componentId={item.componentId} />
              <span className="data-details-sub">
                {item.interactions.map((interaction) => interaction.name).join(', ')}
              </span>
              {item.flows.length > 0 && (
                <span className="data-details-sub">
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

/** The projects (repositories) a component is built from, as small labels beside its name. */
function ProjectChips({ componentId }: { componentId: string }) {
  return useDataScope()
    .projectsOf(componentId)
    .map((name) => (
      <span key={name} className="data-project-chip" title="Project">
        {name}
      </span>
    ));
}

function LinkList({
  title,
  links,
  outgoing,
  selectionHref,
}: {
  title: string;
  links: readonly LinkFacts[];
  outgoing: boolean;
  selectionHref: DataDetailsProps['selectionHref'];
}) {
  const scope = useDataScope();
  if (links.length === 0) return null;
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      <ul className="data-details-links">
        {links.map((link) => {
          const other = outgoing ? link.toEntityId : link.fromEntityId;
          return (
            <li key={link.id}>
              <a href={selectionHref({ type: 'entity', id: other })}>
                <code>{scope.qualifiedName(other)}</code>
              </a>{' '}
              <span className="muted">
                by <code>{link.fromFields.join(', ')}</code>
              </span>
              <span className={`data-details-sub${link.enforced ? '' : ' data-warn-text'}`}>
                {linkText(link, outgoing)}
              </span>
              {link.description && <span className="data-details-sub">{link.description}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function StoreDetails({ id, selectionHref, actions }: DataDetailsProps & { id: string }) {
  const scope = useDataScope();
  const href = useHref();
  const facts = scope.store(id);
  if (!facts) return <p className="data-details-empty">Unknown data store.</p>;
  const component = scope.model.components.get(facts.componentId);
  return (
    <div className="data-details-body">
      <header className="data-details-head">
        <span className="data-details-icon">
          <KindIcon kind="data-store" size={22} />
        </span>
        <div>
          <h2>{facts.name}</h2>
          <p className="data-details-meta">
            Data store · {facts.engine} · {facts.entities.length}{' '}
            {facts.entities.length === 1 ? 'table' : 'tables'}
          </p>
        </div>
      </header>
      <p className="data-details-chips">
        <DomainChip componentId={facts.componentId} />
      </p>
      {(facts.description ?? component?.purpose) && (
        <p className="data-details-purpose">{facts.description ?? component?.purpose}</p>
      )}
      <Actions actions={actions} />
      {facts.namespaces.map((namespace) => (
        <section
          key={namespace.name}
          aria-label={namespace.name ? `Schema ${namespace.name}` : 'Tables'}
        >
          <h3>{namespace.name ? `Schema ${namespace.name}` : 'Tables'}</h3>
          <ul className="data-details-links">
            {namespace.entities.map((entityId) => {
              const entity = scope.entity(entityId);
              return (
                <li key={entityId}>
                  <a href={selectionHref({ type: 'entity', id: entityId })}>
                    <code>{scope.entityName(entityId)}</code>
                  </a>{' '}
                  <span className="muted">{entity?.fields.length ?? 0} fields</span>
                  {entity?.description && (
                    <span className="data-details-sub">{entity.description}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <section aria-label="Used by">
        <h3>Used by</h3>
        {facts.users.length === 0 ? (
          <p className="data-details-none">Nothing in the dataset.</p>
        ) : (
          <ul className="data-details-links">
            {facts.users.map((user) => (
              <li key={user.componentId}>
                <a href={selectionHref({ type: 'component', id: user.componentId })}>
                  {scope.componentName(user.componentId)}
                </a>{' '}
                <ModeChip mode={user.mode} />
                <span className="data-details-sub">
                  {user.entities.map(scope.entityName).join(', ')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-label="Where the structure comes from">
        <h3>Where the structure comes from</h3>
        {facts.snapshots.length === 0 ? (
          <p className="data-details-none">No structure is recorded for this store.</p>
        ) : (
          <ul className="data-details-plain">
            {facts.snapshots.map((snapshot) => (
              <li key={snapshot.id}>
                <strong>{snapshot.label}</strong> <span className="muted">· {snapshot.note}</span>
                {snapshot.description && (
                  <span className="data-details-sub">{snapshot.description}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <p>
        <a href={href(['component', facts.componentId])}>The {facts.name} as a component</a>
      </p>
    </div>
  );
}

function ComponentDetails({ id, selectionHref, actions }: DataDetailsProps & { id: string }) {
  const scope = useDataScope();
  const href = useHref();
  const component = scope.model.components.get(id);
  if (!component) return <p className="data-details-empty">Unknown component.</p>;
  const used = scope.componentAccess(id);
  const label = componentLabel(scope.model, id);
  return (
    <div className="data-details-body">
      <header className="data-details-head">
        <span className="data-details-icon">
          <KindIcon kind={component.kind} size={22} />
        </span>
        <div>
          <h2>{component.name}</h2>
          <p className="data-details-meta">
            {component.kind}
            {label.technology ? ` · ${label.technology}` : ''}
          </p>
        </div>
      </header>
      <p className="data-details-chips">
        <DomainChip componentId={id} />
      </p>
      {component.purpose && <p className="data-details-purpose">{component.purpose}</p>}
      <Actions actions={actions} />
      <section aria-label="Reads and writes">
        <h3>
          Reads and writes <span className="muted">({used.length})</span>
        </h3>
        {used.length === 0 ? (
          <p className="data-details-none">No recorded interaction reads or writes data.</p>
        ) : (
          <ul className="data-details-links">
            {used.map((item) => (
              <li key={item.entityId}>
                <a href={selectionHref({ type: 'entity', id: item.entityId })}>
                  <code>{scope.qualifiedName(item.entityId)}</code>
                </a>{' '}
                <ModeChip mode={item.mode} />
                <span className="data-details-sub">
                  {item.interactions.map((interaction) => interaction.name).join(', ')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p>
        <a href={href(['component', id])}>Open the component</a>
      </p>
    </div>
  );
}

function Actions({ actions }: { actions: DataDetailsProps['actions'] }): ReactNode {
  if (!actions || actions.length === 0) return null;
  return (
    <p className="data-details-actions">
      {actions.map((action) => (
        <button key={action.label} type="button" className="secondary" onClick={action.run}>
          {action.label}
        </button>
      ))}
    </p>
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
