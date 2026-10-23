import { componentLabel, describeSystem, type SystemLink } from '@domain-map/core';
import { useMemo, type ReactNode } from 'react';
import { useModel } from '../app/dataset.tsx';
import { ComponentLink, KindBadge, useHref } from '../components/links.tsx';
import { NotFound } from './NotFound.tsx';

/**
 * A system: the components it is made of, and how it talks with the rest, each interaction once
 * and named by the component of the system it belongs to; then the interactions between its own
 * components, its flows, data stores and contracts.
 */
export function SystemView({ id }: { id: string }) {
  const { model } = useModel();
  const href = useHref();
  const facts = useMemo(() => describeSystem(model, id), [model, id]);
  if (!facts) return <NotFound what={`system '${id}'`} />;
  const { system } = facts;
  const name = (componentId: string) => model.components.get(componentId)?.name ?? componentId;

  return (
    <article aria-labelledby="system-title">
      <header className="view-header">
        <p className="inspector-eyebrow">System</p>
        <h1 id="system-title">{system.name}</h1>
        {system.purpose && <p className="lead">{system.purpose}</p>}
        <p className="label-line">
          {facts.domain && <a href={href([], { domain: facts.domain.id })}>{facts.domain.name}</a>}
          <a href={href([], { select: `system:${system.id}` })}>Show it on the map</a>
        </p>
      </header>

      <div className="detail-grid">
        {system.description && (
          <section className="card" aria-labelledby="what-title">
            <h2 id="what-title">What it does</h2>
            <p className="prose">{system.description}</p>
          </section>
        )}

        <section className="card" aria-labelledby="parts-title">
          <h2 id="parts-title">Its components</h2>
          <ul className="system-parts">
            {facts.components.map((component) => {
              const label = componentLabel(model, component.id);
              return (
                <li key={component.id}>
                  <ComponentLink id={component.id} /> <KindBadge kind={label.kind} />
                  {label.technology && <span className="technology"> {label.technology}</span>}
                  {label.purpose && <p className="muted">{label.purpose}</p>}
                </li>
              );
            })}
          </ul>
        </section>

        <Links
          id="used-by"
          title="Used by"
          empty="Nothing outside it is recorded calling or sending to it."
          links={facts.receivesFrom}
          line={(link, item) => (
            <>
              {item.interaction.name ?? item.interaction.id}{' '}
              <span className="muted">
                {item.interaction.protocol} → {name(item.partId)}
              </span>
            </>
          )}
        />
        <Links
          id="depends-on"
          title="Depends on"
          empty="It is not recorded calling or sending to anything outside it."
          links={facts.sendsTo}
          line={(link, item) => (
            <>
              {item.interaction.name ?? item.interaction.id}{' '}
              <span className="muted">
                {item.interaction.protocol}, from {name(item.partId)}
              </span>
            </>
          )}
        />

        {facts.internal.length > 0 && (
          <section className="card" aria-labelledby="internal-title">
            <h2 id="internal-title">Between its components</h2>
            <ul>
              {facts.internal.map((interaction) => (
                <li key={interaction.id}>
                  <ComponentLink id={interaction.sourceId} /> →{' '}
                  <ComponentLink id={interaction.targetId} />: {interaction.name ?? interaction.id}{' '}
                  <span className="muted">{interaction.protocol}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {facts.flows.length > 0 && (
          <section className="card" aria-labelledby="flows-title">
            <h2 id="flows-title">Takes part in</h2>
            <ul>
              {facts.flows.map((flow) => (
                <li key={flow.id}>
                  <a href={href(['flow', flow.id])}>{flow.name}</a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(facts.dataStores.length > 0 || facts.documents.length > 0) && (
          <section className="card" aria-labelledby="holds-title">
            <h2 id="holds-title">Data and contracts</h2>
            <ul>
              {facts.dataStores.map((store) => (
                <li key={store.id}>
                  <a href={href(['data', store.id])}>{name(store.componentId)}</a>{' '}
                  <span className="muted">data store</span>
                </li>
              ))}
              {facts.documents.map((document) => (
                <li key={document.id}>
                  <a href={href(['contract', document.id])}>{document.name}</a>{' '}
                  <span className="muted">contract</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </article>
  );
}

/** The components outside a system it talks with one way, each with its interactions. */
function Links({
  id,
  title,
  empty,
  links,
  line,
}: {
  id: string;
  title: string;
  empty: string;
  links: readonly SystemLink[];
  line(link: SystemLink, item: SystemLink['interactions'][number]): ReactNode;
}) {
  return (
    <section className="card" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      {links.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul>
          {links.map((link) => (
            <li key={link.componentId}>
              <ComponentLink id={link.componentId} />{' '}
              <span className="muted">
                {link.interactions.length}{' '}
                {link.interactions.length === 1 ? 'interaction' : 'interactions'}
              </span>
              <ul>
                {link.interactions.map((item) => (
                  <li key={item.interaction.id}>{line(link, item)}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
