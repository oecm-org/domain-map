import { useMemo } from 'react';
import { domains, model, VIEWER_URL } from './data.ts';
import './details.css';
import { describeComponent } from './facts.ts';
import { KindIcon, kindInfo } from './kinds.tsx';

export type Selection = { type: 'component'; id: string } | { type: 'domain'; id: string };

/**
 * The same facts in every prototype: what a component does, what it talks to, what it
 * offers, which data it touches, the flows it takes part in and where it runs.
 */
export function Details({
  selection,
  onSelect,
  actions,
  onSelectEntity,
}: {
  selection: Selection | undefined;
  onSelect(selection: Selection): void;
  /** Extra buttons a prototype offers for the selection, such as "Show its neighborhood". */
  actions?: { label: string; run(): void }[];
  /** Makes the tables in the Data section links, for prototypes that show data structures. */
  onSelectEntity?(id: string): void;
}) {
  return (
    <aside className="details" aria-label="Details">
      {selection === undefined ? (
        <p className="details-empty">
          Select a component or a domain to see what it does, what it talks to and where it runs.
        </p>
      ) : selection.type === 'component' ? (
        <ComponentDetails
          id={selection.id}
          onSelect={onSelect}
          actions={actions}
          onSelectEntity={onSelectEntity}
        />
      ) : (
        <DomainDetails id={selection.id} onSelect={onSelect} actions={actions} />
      )}
    </aside>
  );
}

function ComponentDetails({
  id,
  onSelect,
  actions,
  onSelectEntity,
}: {
  id: string;
  onSelect(selection: Selection): void;
  actions: { label: string; run(): void }[] | undefined;
  onSelectEntity: ((id: string) => void) | undefined;
}) {
  const facts = useMemo(() => describeComponent(model, id), [id]);
  const kind = kindInfo(facts.kind);
  const component = (otherId: string) => () => onSelect({ type: 'component', id: otherId });
  return (
    <div className="details-body">
      <header className="details-head">
        <span className="details-icon">
          <KindIcon kind={facts.kind} size={22} />
        </span>
        <div>
          <h2>{facts.name}</h2>
          <p className="details-meta">
            {kind.label}
            {facts.technology && ` · ${facts.technology}`}
          </p>
        </div>
      </header>
      <p className="details-chips">
        {facts.domainName && <span className="chip">{facts.domainName}</span>}
        {facts.flags.map((flag) => (
          <span key={flag} className={`chip ${flag === 'contradicted' ? 'danger' : 'warn'}`}>
            {flag}
          </span>
        ))}
      </p>
      {facts.purpose && <p className="details-purpose">{facts.purpose}</p>}
      {actions && actions.length > 0 && (
        <p className="details-actions">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              className="details-button"
              onClick={action.run}
            >
              {action.label}
            </button>
          ))}
        </p>
      )}
      <ConnectionList title="Calls or sends to" items={facts.calls} onPick={component} />
      <ConnectionList
        title="Called by or receives from"
        items={facts.calledBy}
        onPick={component}
      />
      {facts.provides.length > 0 && (
        <section>
          <h3>Offers</h3>
          <ul className="details-plain">
            {facts.provides.map((item) => (
              <li key={item}>
                <code>{item}</code>
              </li>
            ))}
          </ul>
        </section>
      )}
      {facts.data.length > 0 && (
        <section>
          <h3>Data</h3>
          <ul className="details-plain">
            {facts.data.map((item) => (
              <li key={`${item.entity}-${item.mode}`}>
                {onSelectEntity ? (
                  <button
                    type="button"
                    className="details-link"
                    onClick={() => onSelectEntity(item.entityId)}
                  >
                    <code>{item.entity}</code>
                  </button>
                ) : (
                  <code>{item.entity}</code>
                )}{' '}
                in {item.store} <span className="muted">({item.mode})</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {facts.flows.length > 0 && (
        <section>
          <h3>Takes part in</h3>
          <ul className="details-plain">
            {facts.flows.map((flow) => (
              <li key={flow.id}>{flow.name}</li>
            ))}
          </ul>
        </section>
      )}
      {facts.runsOn.length > 0 && (
        <section>
          <h3>Runs on</h3>
          <ul className="details-plain">
            {facts.runsOn.map((item) => (
              <li key={`${item.environment}-${item.path}`}>
                <strong>{item.environment}:</strong> {item.path}
              </li>
            ))}
          </ul>
        </section>
      )}
      {facts.otherNames.length > 0 && (
        <p className="details-names">Also known as {facts.otherNames.join(', ')}</p>
      )}
      {VIEWER_URL && (
        <p>
          <a href={`${VIEWER_URL}#/component/${id}?dataset=demo`} target="_blank" rel="noreferrer">
            Open in DomainMap
          </a>
        </p>
      )}
    </div>
  );
}

function ConnectionList({
  title,
  items,
  onPick,
}: {
  title: string;
  items: ReturnType<typeof describeComponent>['calls'];
  onPick(id: string): () => void;
}) {
  if (items.length === 0) return null;
  return (
    <section>
      <h3>
        {title} <span className="muted">({items.length})</span>
      </h3>
      <ul className="details-links">
        {items.map((item) => (
          <li key={item.otherId}>
            <button type="button" className="details-link" onClick={onPick(item.otherId)}>
              {item.otherName}
            </button>{' '}
            <span className="chip">{item.summary}</span>
            <span className="details-sub">{item.names.join(', ')}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DomainDetails({
  id,
  onSelect,
  actions,
}: {
  id: string;
  onSelect(selection: Selection): void;
  actions: { label: string; run(): void }[] | undefined;
}) {
  const domain = domains.find((item) => item.id === id);
  const members = [...model.components.values()].filter((component) => component.domainId === id);
  if (!domain) return <p className="details-empty">Unknown domain.</p>;
  return (
    <div className="details-body">
      <header className="details-head">
        <span className={`details-swatch d${domain.slot}`} aria-hidden="true" />
        <div>
          <h2>{domain.name}</h2>
          <p className="details-meta">Domain · {members.length} components</p>
        </div>
      </header>
      {domain.description && <p className="details-purpose">{domain.description}</p>}
      {actions && actions.length > 0 && (
        <p className="details-actions">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              className="details-button"
              onClick={action.run}
            >
              {action.label}
            </button>
          ))}
        </p>
      )}
      <section>
        <h3>Components</h3>
        <ul className="details-links">
          {members.map((component) => (
            <li key={component.id}>
              <button
                type="button"
                className="details-link"
                onClick={() => onSelect({ type: 'component', id: component.id })}
              >
                {component.name}
              </button>{' '}
              <span className="muted">{kindInfo(component.kind).label}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
