import { componentLabel, describeSystem, type SystemLink } from '@domain-map/core';
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import { useModel } from '../app/dataset.tsx';
import { useFilterContext } from '../app/filters.ts';
import { navigate, routeHash, useRoute } from '../app/router.ts';
import { ComponentLink, KindBadge, useHref } from '../components/links.tsx';
import { buildGraph } from '../graph/graph.ts';
import { GraphPanel, useGraphRenderer } from '../graph/GraphPanel.tsx';
import type { GraphSelection, GraphTarget } from '../graph/renderer.ts';
import { NotFound } from './NotFound.tsx';
import { toggle } from './Overview.tsx';
import { formatSelection, parseSelection, useClearOnEscape } from './selection.ts';

const Inspector = lazy(() => import('./Inspector.tsx'));

/** A system's neighbourhood is drawn as a component's is. */
const GRAPH_TARGET: GraphTarget = { page: 'component', perspective: 'logical' };

/**
 * A system: its neighbourhood drawn as a component's is, its components in its frame, with the
 * inspector beside; then the components it is made of, how it talks with the rest, each
 * interaction once and named by the component of the system it belongs to, the interactions
 * between its own components, and its flows, data stores and contracts.
 */
export function SystemView({ id }: { id: string }) {
  const { model } = useModel();
  const context = useFilterContext();
  const route = useRoute();
  const href = useHref();
  const facts = useMemo(() => describeSystem(model, id), [model, id]);
  const { renderer } = useGraphRenderer(GRAPH_TARGET);
  const defaultDepth = renderer.defaultDepth ?? 1;
  const depth = clampDepth(route.params.get('depth'), defaultDepth);
  const scope = renderer.focusScope ?? 'neighborhood';
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const parts = useMemo(() => model.componentsBySystem.get(id) ?? [], [model, id]);
  const graph = useMemo(
    () =>
      buildGraph(context, {
        perspective: 'logical',
        ...(parts[0] !== undefined ? { focusId: parts[0] } : {}),
        focusIds: parts,
        upstream: depth,
        downstream: depth,
        scope,
      }),
    [context, parts, depth, scope],
  );
  const selection = parseSelection(model, route.params.get('select'));
  const clear = () => navigate(routeHash(route, { select: undefined }), { replace: true });
  useClearOnEscape(selection !== undefined, clear);
  if (!facts) return <NotFound what={`system '${id}'`} />;

  // A click on the neighbourhood selects; the system itself is the page, so selecting it clears.
  const select = (next: GraphSelection) =>
    navigate(
      routeHash(route, {
        select: next.kind === 'system' && next.id === id ? undefined : formatSelection(next),
      }),
      { replace: true },
    );
  const neighborhood = (
    <section aria-labelledby="neighborhood-title" className="neighborhood">
      <h2 id="neighborhood-title">Neighborhood</h2>
      <p className="toolbar">
        Hops:{' '}
        {[1, 2, 3].map((value) => (
          <a
            key={value}
            href={href(['system', id], {
              depth: value === defaultDepth ? undefined : String(value),
            })}
            aria-current={depth === value ? 'page' : undefined}
            className="chip"
          >
            {value}
          </a>
        ))}
      </p>
      <div className="map-page">
        <div className="map-page-main">
          <GraphPanel
            target={GRAPH_TARGET}
            graph={graph}
            context={context}
            expandedEdges={expanded}
            onToggleEdge={(key) => setExpanded(toggle(expanded, key))}
            onSelectComponent={(target) => select({ kind: 'component', id: target })}
            onOpenPair={(sourceId, targetId) => select({ kind: 'pair', sourceId, targetId })}
            onSelectSystem={(target) => select({ kind: 'system', id: target })}
            onOpenSystem={(target) => navigate(href(['system', target]))}
            onClearSelection={clear}
            onOpenComponent={(target) => navigate(href(['component', target]))}
            {...(selection ? { selection } : {})}
          />
        </div>
        <Suspense fallback={<aside className="inspector" aria-label="Selection" />}>
          <Inspector
            context={context}
            selection={selection}
            domainId={undefined}
            systemId={id}
            onSelect={select}
          />
        </Suspense>
      </div>
    </section>
  );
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

      {renderer.stage && parts.length > 0 && neighborhood}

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

      {/* Drawn as a list, the neighbourhood comes after the facts, as on a component's page. */}
      {!renderer.stage && parts.length > 0 && neighborhood}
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

function clampDepth(value: string | null, fallback: number): number {
  const depth = Number(value ?? fallback);
  return Number.isInteger(depth) && depth >= 1 && depth <= 3 ? depth : fallback;
}
