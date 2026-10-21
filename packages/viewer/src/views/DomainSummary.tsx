import { describeDomain, flowPhases, type DomainLink } from '@domain-map/core';
import { useMemo, type ReactNode } from 'react';
import { useModel } from '../app/dataset.tsx';
import { COVERAGE_TEXT } from '../components/CoverageBadge.tsx';
import { ComponentLink, useHref } from '../components/links.tsx';
import './domain.css';

/** How many entries a card lists before it sums up the rest. */
const CARD_ITEMS = 8;

/**
 * One domain as the anchor of a visit, in the inspector beside its map, whose page names it and
 * says what it is about: what it holds, what it depends on and who uses it, the flows it takes
 * part in, its data and contracts, and how well its components are known. The model stays
 * technical: a domain, not a product.
 */
export default function DomainSummary({ domainId }: { domainId: string }) {
  const { model } = useModel();
  const href = useHref();
  const facts = useMemo(() => describeDomain(model, domainId), [model, domainId]);
  if (!facts) return null;
  const { domain, parent, subdomains, components } = facts;
  const domainLink = (id: string | undefined) =>
    id === undefined ? (
      <span>Without a domain</span>
    ) : (
      <a href={href([], { domain: id })}>{model.domains.get(id)?.name ?? id}</a>
    );
  const levels = (['covered', 'partial', 'uncovered'] as const).filter(
    (level) => facts.coverage[level] > 0,
  );

  return (
    <section className="dom-summary" aria-label={`In ${domain.name}`}>
      <p className="inspector-eyebrow">In {domain.name}</p>
      <h2 className="dom-title">What it holds and how it connects</h2>
      {(parent || subdomains.length > 0) && (
        <p className="dom-line">
          {parent && <>Part of {domainLink(parent.id)}. </>}
          {subdomains.length > 0 && (
            <>
              Subdomains:{' '}
              {subdomains.map((item, index) => (
                <span key={item.id}>
                  {index > 0 && ', '}
                  {domainLink(item.id)}
                </span>
              ))}
              .
            </>
          )}
        </p>
      )}
      <div className="dom-grid">
        <Card title="Components" count={components.length}>
          <Items
            items={components.map((component) => (
              <ComponentLink key={component.id} id={component.id} />
            ))}
          />
        </Card>
        <Card title="Depends on">
          <Links links={facts.dependsOn} domainLink={domainLink} none="Calls nothing outside." />
        </Card>
        <Card title="Used by">
          <Links links={facts.usedBy} domainLink={domainLink} none="Nothing outside calls it." />
        </Card>
        <Card title="Flows it takes part in" count={facts.flows.length}>
          <Items
            items={facts.flows.map((flow) => {
              const phases = flowPhases(flow)?.phases.length;
              return (
                <span key={flow.id}>
                  <a href={href(['flow', flow.id])}>{flow.name}</a>
                  {phases ? <span className="dom-note"> {phases} phases</span> : null}
                </span>
              );
            })}
            none="No flow touches it."
          />
        </Card>
        <Card title="Data and contracts">
          <Items
            items={[
              ...facts.dataStores.map((store) => (
                <a key={store.id} href={href(['data', store.id])}>
                  {model.components.get(store.componentId)?.name ?? store.id}
                </a>
              )),
              ...facts.documents.map((document) => (
                <a key={document.id} href={href(['contract', document.id])}>
                  {document.name}
                </a>
              )),
            ]}
            none="No data store or contract."
          />
        </Card>
        <Card title="How well it is known">
          <p>
            {levels.length === 0
              ? 'Its components do not say.'
              : levels
                  .map((level) => `${facts.coverage[level]} ${COVERAGE_TEXT[level].label}`)
                  .join(', ')}
            {facts.coverage.unstated > 0 && levels.length > 0
              ? `, ${facts.coverage.unstated} not stated`
              : ''}
            .
          </p>
          <a href={href(['inventory'], { sort: 'coverage' })}>Coverage in the inventory →</a>
        </Card>
      </div>
    </section>
  );
}

function Card({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="dom-card" aria-label={title}>
      <h3>
        {title}
        {count !== undefined && <span className="dom-note"> {count}</span>}
      </h3>
      {children}
    </section>
  );
}

function Items({ items, none }: { items: ReactNode[]; none?: string }) {
  if (items.length === 0) return <p className="dom-note">{none}</p>;
  return (
    <ul>
      {items.slice(0, CARD_ITEMS).map((item, index) => (
        <li key={index}>{item}</li>
      ))}
      {items.length > CARD_ITEMS && (
        <li className="dom-note">and {items.length - CARD_ITEMS} more</li>
      )}
    </ul>
  );
}

function Links({
  links,
  domainLink,
  none,
}: {
  links: DomainLink[];
  domainLink(id: string | undefined): ReactNode;
  none: string;
}) {
  if (links.length === 0) return <p className="dom-note">{none}</p>;
  return (
    <ul>
      {links.map((link) => (
        <li key={link.domainId ?? '-'}>
          {domainLink(link.domainId)}{' '}
          <span className="dom-note">
            {link.protocols.join(', ')}, {link.interactions}{' '}
            {link.interactions === 1 ? 'interaction' : 'interactions'}
          </span>
          <ul className="dom-parts">
            {link.componentIds.slice(0, CARD_ITEMS).map((id) => (
              <li key={id}>
                <ComponentLink id={id} />
              </li>
            ))}
            {link.componentIds.length > CARD_ITEMS && (
              <li className="dom-note">and {link.componentIds.length - CARD_ITEMS} more</li>
            )}
          </ul>
        </li>
      ))}
    </ul>
  );
}
