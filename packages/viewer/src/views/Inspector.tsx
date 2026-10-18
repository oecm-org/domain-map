import {
  coverageStatus,
  describeDomain,
  flowsInvolving,
  type FilterContext,
} from '@domain-map/core';
import { lazy, Suspense, type ReactNode } from 'react';
import { useModel } from '../app/dataset.tsx';
import { CoverageBadge } from '../components/CoverageBadge.tsx';
import { useHref } from '../components/links.tsx';
import { kindInfo } from '../diagram/kinds.tsx';
import type { GraphSelection } from '../graph/renderer.ts';

const DomainSummary = lazy(() => import('./DomainSummary.tsx'));

/** How many flows or interactions a preview lists before it sums up the rest. */
const PREVIEW_ITEMS = 3;

/**
 * Beside the map, in the same place on every map page: what is selected, with the step that
 * opens it, and below it the scope in view, the whole system or one domain. A click on the map
 * selects; opening is a step of its own.
 */
export default function Inspector({
  context,
  selection,
  domainId,
  onSelect,
}: {
  context: FilterContext;
  selection: GraphSelection | undefined;
  /** The domain in scope, if one. */
  domainId: string | undefined;
  onSelect(selection: GraphSelection): void;
}) {
  return (
    <aside className="inspector" aria-label="Selection">
      {selection && <Preview context={context} selection={selection} />}
      {domainId ? (
        <Suspense fallback={null}>
          <DomainSummary domainId={domainId} />
        </Suspense>
      ) : (
        <SystemSummary onSelect={onSelect} />
      )}
    </aside>
  );
}

function Preview({ context, selection }: { context: FilterContext; selection: GraphSelection }) {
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
            <CoverageBadge status={coverageStatus(model, component.id)} />
          </p>
          <a className="inspector-open" href={href(['component', component.id])}>
            Open {component.name} →
          </a>
          <p className="muted">
            {callers.size} {callers.size === 1 ? 'caller' : 'callers'}, {callees.size} it calls
          </p>
          <Listed
            title="Flows it takes part in"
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
          <a className="inspector-open" href={href([], { domain: facts.domain.id })}>
            Focus on {facts.domain.name} →
          </a>
          <p className="muted">
            {count(facts.components.length, 'component')}, {count(facts.flows.length, 'flow')},{' '}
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
            {[...new Set(between.map((item) => item.protocol))].join(', ')} · {between.length}{' '}
            {between.length === 1 ? 'interaction' : 'interactions'}
          </p>
          <a className="inspector-open" href={href(['pair', sourceId, targetId])}>
            Open what passes between them →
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

function SystemSummary({ onSelect }: { onSelect(selection: GraphSelection): void }) {
  const { model } = useModel();
  const domains = [...model.domains.values()].filter((domain) => domain.parentId === undefined);
  return (
    <section className="inspector-scope" aria-label="The whole system">
      <p className="inspector-eyebrow">The whole system</p>
      <p>
        {model.components.size} components and {model.interactions.size} known interactions
        {domains.length > 0 ? ` in ${domains.length} domains` : ''}. Interactions are the ones
        recorded in the dataset, not a guaranteed inventory.
      </p>
      {domains.length > 0 && (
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
      )}
    </section>
  );
}

function count(value: number, noun: string): string {
  return `${value} ${noun}${value === 1 ? '' : 's'}`;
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
