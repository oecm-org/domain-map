import {
  coverageStatus,
  describeDomain,
  describeSystem,
  flattenSteps,
  flowsInvolving,
  stepComponents,
  type FilterContext,
} from '@domain-map/core';
import { lazy, Suspense, type ReactNode } from 'react';
import { useModel } from '../app/dataset.tsx';
import { ComponentCoverageBadge, CoverageBadge } from '../components/CoverageBadge.tsx';
import { LifecycleBadge } from '../components/LifecycleBadge.tsx';
import { useHref } from '../components/links.tsx';
import { kindInfo } from '../diagram/kinds.tsx';
import type { GraphSelection } from '../graph/renderer.ts';
import { PresenceBadge } from '../components/Presence.tsx';
import type { MapScope } from '../app/scope.ts';
import { ScopeActions, ScopeSummary } from './ScopeActions.tsx';
import { count } from '../components/count.ts';
import { NothingSelected } from '../components/Hint.tsx';

const DomainSummary = lazy(() => import('./DomainSummary.tsx'));

/** How many flows or interactions a preview lists before it sums up the rest. */
const PREVIEW_ITEMS = 3;

/**
 * Beside the map, in the same place on every map page: what is selected, with the step that
 * opens it, and below it the scope in view, the whole system, one domain or one component. A
 * click on the map selects; opening is a step of its own.
 */
export default function Inspector({
  context,
  selection,
  domainId,
  componentId,
  systemId,
  onSelect,
  onZoomTo,
  scope,
  pickable,
}: {
  context: FilterContext;
  selection: GraphSelection | undefined;
  /** The domain in scope, if one. */
  domainId: string | undefined;
  /** The component a page is about, if one. */
  componentId?: string;
  /** The system a page is about, if one. */
  systemId?: string;
  onSelect(selection: GraphSelection): void;
  /** Zooms the map beside to a domain, where a map is drawn. */
  onZoomTo?(domainId: string): void;
  /** The map's own scope, picked by hand, where the map beside has one. */
  scope?: MapScope | undefined;
  /** Whether what is selected can be added to the map's own scope or taken out of it. */
  pickable?: boolean;
}) {
  return (
    <aside className="inspector" aria-label="Selection">
      {selection && (
        <Preview
          context={context}
          selection={selection}
          pickable={pickable ?? false}
          {...(onZoomTo ? { onZoomTo } : {})}
        />
      )}
      {componentId ? (
        <ComponentSummary id={componentId} />
      ) : systemId ? (
        <SystemFacts id={systemId} eyebrow="This system" />
      ) : scope ? (
        <ScopeSummary scope={scope} />
      ) : domainId ? (
        <Suspense fallback={null}>
          <DomainSummary domainId={domainId} />
        </Suspense>
      ) : (
        <SystemSummary selected={selection !== undefined} onSelect={onSelect} />
      )}
    </aside>
  );
}

/**
 * A system: its components, and whom it talks with, each interaction counted once. Selected on a
 * map, with the link that opens its page; on its own page, as what the page is about.
 */
function SystemFacts({
  id,
  eyebrow,
  open,
  pickable,
}: {
  id: string;
  eyebrow: string;
  open?: boolean;
  pickable?: boolean;
}) {
  const { model } = useModel();
  const href = useHref();
  const facts = describeSystem(model, id);
  if (!facts) return null;
  const name = (componentId: string) => model.components.get(componentId)?.name ?? componentId;
  const outward = facts.sendsTo.reduce((sum, link) => sum + link.interactions.length, 0);
  const inward = facts.receivesFrom.reduce((sum, link) => sum + link.interactions.length, 0);
  return (
    <section
      className={open ? 'inspector-preview' : 'inspector-scope'}
      aria-label={open ? 'Selected' : 'This system'}
    >
      <p className="inspector-eyebrow">{eyebrow}</p>
      <h2>{facts.system.name}</h2>
      {open && facts.system.purpose && <p>{facts.system.purpose}</p>}
      {open && (
        <a
          className="inspector-open"
          href={href(['system', facts.system.id])}
          aria-label={`Open ${facts.system.name}`}
        >
          Open →
        </a>
      )}
      {pickable && <ScopeActions id={facts.system.id} name={facts.system.name} />}
      <p className="muted">
        {count(facts.components.length, 'component')} · {inward} in, {outward} out
      </p>
      <Listed
        title="Components"
        items={facts.components.map((component) => (
          <a key={component.id} href={href(['component', component.id])}>
            {component.name}
          </a>
        ))}
      />
      <Listed
        title="Used by"
        items={facts.receivesFrom.map((link) => (
          <span key={link.componentId}>
            {name(link.componentId)}{' '}
            <span className="muted">
              {link.protocols.join(', ')} · {link.interactions.length}
            </span>
          </span>
        ))}
      />
      <Listed
        title="Depends on"
        items={facts.sendsTo.map((link) => (
          <span key={link.componentId}>
            {name(link.componentId)}{' '}
            <span className="muted">
              {link.protocols.join(', ')} · {link.interactions.length}
            </span>
          </span>
        ))}
      />
    </section>
  );
}

/** The component a page is about: whom it talks with, its flows and the contracts it offers. */
function ComponentSummary({ id }: { id: string }) {
  const { model } = useModel();
  const href = useHref();
  const component = model.components.get(id);
  if (!component) return null;
  const others = new Set([
    ...(model.incoming.get(id) ?? []).map((item) => item.sourceId),
    ...(model.outgoing.get(id) ?? []).map((item) => item.targetId),
  ]);
  const outside = [...others].filter(
    (other) => model.components.get(other)?.domainId !== component.domainId,
  ).length;
  const domain = component.domainId ? model.domains.get(component.domainId)?.name : undefined;
  const flows = flowsInvolving(model, id).map((flow) => {
    const steps = flattenSteps(flow.steps);
    const own = steps.filter(({ step }) => stepComponents(model, step).includes(id)).length;
    return { flow, own, all: steps.length };
  });
  const documents = [...model.documents.values()].filter((document) =>
    (model.documentedBy.get(document.id) ?? []).includes(id),
  );
  return (
    <section className="inspector-scope" aria-label={`About ${component.name}`}>
      <p className="inspector-eyebrow">{component.name}</p>
      <div>
        <h3>Talks with</h3>
        <p>
          {count(others.size, 'component')}
          {domain && outside > 0 ? `, ${outside} outside ${domain}` : ''}
        </p>
      </div>
      <Listed
        title="Flows"
        items={flows.map(({ flow, own, all }) => (
          <span key={flow.id}>
            <a href={href(['flow', flow.id])}>{flow.name}</a>{' '}
            <span className="muted">
              {own} of {all} steps
            </span>
          </span>
        ))}
      />
      <Listed
        title="Contracts"
        items={documents.map((document) => (
          <a key={document.id} href={href(['contract', document.id])}>
            {document.name}
          </a>
        ))}
      />
    </section>
  );
}

function Preview({
  context,
  selection,
  pickable,
  onZoomTo,
}: {
  context: FilterContext;
  selection: GraphSelection;
  pickable: boolean;
  onZoomTo?(domainId: string): void;
}) {
  const { model } = context;
  const href = useHref();
  switch (selection.kind) {
    case 'component': {
      const component = model.components.get(selection.id);
      if (!component) return null;
      const flows = flowsInvolving(model, component.id);
      const callers = new Set(
        (model.incoming.get(component.id) ?? []).map((item) => item.sourceId),
      );
      const callees = new Set(
        (model.outgoing.get(component.id) ?? []).map((item) => item.targetId),
      );
      return (
        <section className="inspector-preview" aria-label="Selected">
          <p className="inspector-eyebrow">Selected · {kindInfo(component.kind).label}</p>
          <h2>{component.name}</h2>
          {component.purpose && <p>{component.purpose}</p>}
          <p className="inspector-facts">
            {Object.values(component.technology ?? {}).join(', ')}{' '}
            <ComponentCoverageBadge id={component.id} />
            <LifecycleBadge component={component} />
            <PresenceBadge element={component} />
          </p>
          <a
            className="inspector-open"
            href={href(['component', component.id])}
            aria-label={`Open ${component.name}`}
          >
            Open →
          </a>
          {pickable && <ScopeActions id={component.id} name={component.name} />}
          <p className="muted">
            Called by {callers.size} · calls {callees.size}
          </p>
          <Listed
            title="Flows"
            items={flows.map((flow) => (
              <a key={flow.id} href={href(['flow', flow.id])}>
                {flow.name}
              </a>
            ))}
          />
        </section>
      );
    }
    case 'domain': {
      const facts = describeDomain(model, selection.id);
      if (!facts) return null;
      const name = (id: string | undefined) =>
        id === undefined ? 'Without a domain' : (model.domains.get(id)?.name ?? id);
      return (
        <section className="inspector-preview" aria-label="Selected">
          <p className="inspector-eyebrow">Selected · Domain</p>
          <h2>{facts.domain.name}</h2>
          {facts.domain.description && <p>{facts.domain.description}</p>}
          <div className="inspector-actions">
            <a
              className="inspector-open"
              href={href([], { domain: facts.domain.id })}
              aria-label={`Focus on ${facts.domain.name}`}
            >
              Focus →
            </a>
            {onZoomTo && (
              <button
                type="button"
                className="secondary inspector-zoom"
                onClick={() => onZoomTo(facts.domain.id)}
                aria-label={`Zoom to ${facts.domain.name}`}
              >
                Zoom
              </button>
            )}
            {pickable && <ScopeActions id={facts.domain.id} name={facts.domain.name} />}
          </div>
          <p className="muted">
            {count(facts.components.length, 'component')} · {count(facts.flows.length, 'flow')} ·{' '}
            {count(facts.dataStores.length, 'data store')}
          </p>
          <Listed
            title="Used by"
            items={facts.usedBy.map((link) => (
              <span key={link.domainId ?? '-'}>
                {name(link.domainId)}{' '}
                <span className="muted">
                  {link.protocols.join(', ')} · {link.interactions}
                </span>
              </span>
            ))}
          />
          <Listed
            title="Depends on"
            items={facts.dependsOn.map((link) => (
              <span key={link.domainId ?? '-'}>
                {name(link.domainId)}{' '}
                <span className="muted">
                  {link.protocols.join(', ')} · {link.interactions}
                </span>
              </span>
            ))}
          />
        </section>
      );
    }
    case 'system':
      return <SystemFacts id={selection.id} eyebrow="Selected · System" open pickable={pickable} />;
    case 'pair': {
      const { sourceId, targetId } = selection;
      const between = [...model.interactions.values()].filter(
        (item) =>
          (item.sourceId === sourceId && item.targetId === targetId) ||
          (item.sourceId === targetId && item.targetId === sourceId),
      );
      const label = (id: string) => model.components.get(id)?.name ?? id;
      return (
        <section className="inspector-preview" aria-label="Selected">
          <p className="inspector-eyebrow">Selected · Interactions</p>
          <h2>
            {label(sourceId)} → {label(targetId)}
          </h2>
          <p className="muted">
            {[...new Set(between.map((item) => item.protocol))].join(', ')} ·{' '}
            {count(between.length, 'interaction')}
          </p>
          <a className="inspector-open" href={href(['pair', sourceId, targetId])}>
            Interactions →
          </a>
          <Listed
            title="Interactions"
            items={between.map((item) => (
              <span key={item.id}>
                {item.name ?? item.id} <span className="muted">{item.protocol}</span>
              </span>
            ))}
          />
        </section>
      );
    }
  }
}

function SystemSummary({
  selected,
  onSelect,
}: {
  /** Whether what is selected stands above it. */
  selected: boolean;
  onSelect(selection: GraphSelection): void;
}) {
  const { model } = useModel();
  const domains = [...model.domains.values()].filter((domain) => domain.parentId === undefined);
  return (
    <section className="inspector-scope" aria-label="The whole system">
      <p className="inspector-eyebrow">The whole system</p>
      {!selected && (
        <p className="muted">
          <NothingSelected>
            Select a domain, a component or a line to see what it is and where it leads.
          </NothingSelected>
        </p>
      )}
      {domains.length > 0 && (
        <div>
          <h3>Domains</h3>
          <ul className="inspector-list">
            {domains.map((domain) => (
              <li key={domain.id}>
                <button
                  type="button"
                  className="link-button"
                  onClick={() => onSelect({ kind: 'domain', id: domain.id })}
                >
                  {domain.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Listed({ title, items }: { title: string; items: ReactNode[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3>{title}</h3>
      <ul className="inspector-list">
        {items.slice(0, PREVIEW_ITEMS).map((item, index) => (
          <li key={index}>{item}</li>
        ))}
        {items.length > PREVIEW_ITEMS && (
          <li className="muted">and {items.length - PREVIEW_ITEMS} more</li>
        )}
      </ul>
    </div>
  );
}
