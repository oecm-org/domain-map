import {
  aggregateInteractions,
  channelConnections,
  componentLabel,
  coverageStatus,
  flattenSteps,
  flowsInvolving,
  interactionMatches,
  stepComponents,
  summarizeCounts,
  type AggregatedEdge,
} from '@domain-map/core';
import { ContractLink } from '../contracts/links.tsx';
import { lazy, Suspense, useMemo, useState } from 'react';
import { useModel } from '../app/dataset.tsx';
import { useFilterContext } from '../app/filters.ts';
import { navigate, routeHash, useRoute } from '../app/router.ts';
import {
  COVERAGE_TEXT,
  ComponentCoverageBadge,
  CoverageBadge,
} from '../components/CoverageBadge.tsx';
import { LifecycleBadge } from '../components/LifecycleBadge.tsx';
import { ComponentLink, ExternalLink, KindBadge, PairLink, useHref } from '../components/links.tsx';
import { SourceList } from '../components/Sources.tsx';
import { buildGraph } from '../graph/graph.ts';
import { GraphPanel, useGraphRenderer } from '../graph/GraphPanel.tsx';
import { LikeC4Link } from '../likec4/LikeC4Link.tsx';
import type { GraphSelection, GraphTarget } from '../graph/renderer.ts';
import { NotFound } from './NotFound.tsx';
import { toggle } from './Overview.tsx';
import { formatSelection, parseSelection, useClearOnEscape } from './selection.ts';
import { PresenceBadge, PresenceNote } from '../components/Presence.tsx';

const Inspector = lazy(() => import('./Inspector.tsx'));
const ComponentLogs = lazy(() => import('./ComponentLogs.tsx'));

export function ComponentView({ id }: { id: string }) {
  const { model } = useModel();
  const context = useFilterContext();
  const route = useRoute();
  const href = useHref();
  const component = model.components.get(id);
  const { renderer } = useGraphRenderer(GRAPH_TARGET);
  const defaultDepth = renderer.defaultDepth ?? 1;
  const depth = clampDepth(route.params.get('depth'), defaultDepth);
  const scope = renderer.focusScope ?? 'neighborhood';
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());

  const graph = useMemo(
    () =>
      buildGraph(context, {
        perspective: 'logical',
        focusId: id,
        upstream: depth,
        downstream: depth,
        scope,
      }),
    [context, id, depth, scope],
  );

  const selection = parseSelection(model, route.params.get('select'));
  const clear = () => navigate(routeHash(route, { select: undefined }), { replace: true });
  useClearOnEscape(selection !== undefined, clear);

  if (!component) return <NotFound what={`component '${id}'`} />;

  const label = componentLabel(model, id);
  const status = coverageStatus(model, id);
  const outgoing = aggregateInteractions(
    (model.outgoing.get(id) ?? []).filter((item) => interactionMatches(item, context)),
  );
  const incoming = aggregateInteractions(
    (model.incoming.get(id) ?? []).filter((item) => interactionMatches(item, context)),
  );
  const viaChannels = channelConnections(model).filter(
    (item) => item.sourceId === id || item.targetId === id,
  );
  const deployments = model.deploymentsByComponent.get(id) ?? [];
  const accessed = (model.outgoing.get(id) ?? []).flatMap((interaction) =>
    (interaction.dataAccess ?? []).map((access) => ({ access, interaction })),
  );
  const ownedStore = [...model.dataStores.values()].find((store) => store.componentId === id);
  const terms = model.termsBySubject.get(id) ?? [];
  const flows = flowsInvolving(model, id).map((flow) => ({
    flow,
    firstStep: flattenSteps(flow.steps).find(({ step }) => stepComponents(model, step).includes(id))
      ?.step.id,
  }));

  // A click on the neighborhood selects; the inspector opens the selection. The component itself
  // is the page, so selecting it clears the selection.
  const select = (next: GraphSelection) =>
    navigate(
      routeHash(route, {
        select: next.kind === 'component' && next.id === id ? undefined : formatSelection(next),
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
            href={href(['component', id], {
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
            componentId={id}
            onSelect={select}
          />
        </Suspense>
      </div>
    </section>
  );

  return (
    <article aria-labelledby="component-title">
      <header className="view-header">
        <h1 id="component-title">{label.name}</h1>
        <p className="label-line">
          <KindBadge kind={label.kind} />
          {label.technology && <span className="technology">{label.technology}</span>}
          <ComponentCoverageBadge id={id} />
          <LifecycleBadge component={component} />
          <PresenceBadge element={component} />
          <LikeC4Link target={{ kind: 'component', id }} />
        </p>
        {label.purpose && <p className="lead">{label.purpose}</p>}
        {status.coverage === 'uncovered' && (
          <p className="notice">
            Uncovered: {status.note ?? 'known to exist, but nothing specific enough is known yet.'}
          </p>
        )}
      </header>

      {/* A diagram goes first, where it can be seen; the list stays after the facts. */}
      {renderer.stage && neighborhood}

      <div className="detail-grid">
        {(component.description || component.responsibilities?.length) && (
          <section className="card" aria-labelledby="what-title">
            <h2 id="what-title">What it does</h2>
            {component.description && <p className="prose">{component.description}</p>}
            {component.responsibilities && (
              <ul>
                {component.responsibilities.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </section>
        )}

        <section className="card" aria-labelledby="identifiers-title">
          <h2 id="identifiers-title">Names and identifiers</h2>
          <dl className="facts">
            <dt>ID</dt>
            <dd>
              <code>{component.id}</code>
            </dd>
            <Fact label="Aliases" values={component.aliases} />
            <Fact label="Codenames" values={component.codenames} />
            <Fact label="Infrastructure IDs" values={component.infrastructureIds} code />
            {component.repositoryIds?.length ? (
              <>
                <dt>Repositories</dt>
                <dd>
                  {component.repositoryIds.map((repositoryId) => {
                    const repository = model.repositories.get(repositoryId);
                    return (
                      <span key={repositoryId} className="item">
                        {repository?.url ? (
                          <ExternalLink url={repository.url}>{repository.name}</ExternalLink>
                        ) : (
                          (repository?.name ?? repositoryId)
                        )}
                      </span>
                    );
                  })}
                </dd>
              </>
            ) : null}
          </dl>
        </section>

        {(component.documentation?.length || flows.length > 0) && (
          <section className="card" aria-labelledby="documentation-title">
            <h2 id="documentation-title">Documentation and flows</h2>
            {component.documentation?.length ? (
              <ul>
                {component.documentation.map((target, index) => (
                  <li key={index}>
                    <ContractLink target={target} />
                    <span className="muted"> {model.documents.get(target.documentId)?.name}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {flows.length > 0 && (
              <>
                <p>Takes part in:</p>
                <ul>
                  {flows.map(({ flow, firstStep }) => (
                    <li key={flow.id}>
                      <a
                        href={
                          firstStep
                            ? href(['flow', flow.id, 'step', firstStep])
                            : href(['flow', flow.id])
                        }
                      >
                        {flow.name}
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        )}

        <section className="card" aria-labelledby="runs-title">
          <h2 id="runs-title">Where it runs</h2>
          {deployments.length === 0 ? (
            <p className="empty">No deployment recorded.</p>
          ) : (
            <ul>
              {deployments.map((deployment) => (
                <li key={deployment.id}>
                  <strong>
                    {deployment.environmentId
                      ? (model.environments.get(deployment.environmentId)?.name ??
                        deployment.environmentId)
                      : 'Any environment'}
                  </strong>
                  : {resourcePath(model, deployment.resourceId)}
                  {deployment.version && (
                    <>
                      {' '}
                      <span className="muted">version</span> <code>{deployment.version}</code>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {model.logSources.size > 0 && (
          <Suspense fallback={null}>
            <ComponentLogs id={id} />
          </Suspense>
        )}

        <EdgeSection
          title="Sends to"
          direction="outgoing"
          edges={outgoing}
          expanded={expanded}
          setExpanded={setExpanded}
        />
        <EdgeSection
          title="Receives from"
          direction="incoming"
          edges={incoming}
          expanded={expanded}
          setExpanded={setExpanded}
        />

        {viaChannels.length > 0 && (
          <section className="card" aria-labelledby="channels-title">
            <h2 id="channels-title">Through channels (derived)</h2>
            <ul>
              {viaChannels.map((connection) => (
                <li key={connection.derivedFrom.join('+')}>
                  <ComponentLink id={connection.sourceId} /> {'⇢'}{' '}
                  <ComponentLink id={connection.targetId} /> via{' '}
                  <ComponentLink id={connection.channelId} />{' '}
                  <span className="muted">({connection.protocol})</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(accessed.length > 0 || ownedStore) && (
          <section className="card" aria-labelledby="data-title">
            <h2 id="data-title">Data</h2>
            {ownedStore && (
              <>
                <p>
                  Stores data in <strong>{ownedStore.engine}</strong>
                  {ownedStore.engineVersion ? ` ${ownedStore.engineVersion}` : ''} (
                  <a href={href(['data', ownedStore.id])}>browse the structure</a>):
                </p>
                <ul>
                  {ownedStore.entities.map((entity) => (
                    <li key={entity.id}>
                      <a href={href(['data', ownedStore.id, entity.id])}>
                        <code>
                          {entity.namespace ? `${entity.namespace}.${entity.name}` : entity.name}
                        </code>
                      </a>
                      {entity.description && <span className="muted"> {entity.description}</span>}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {accessed.length > 0 && (
              <ul>
                {accessed.map(({ access, interaction }) => {
                  const entry = model.dataEntities.get(access.entityId);
                  return (
                    <li key={`${interaction.id}:${access.entityId}`}>
                      {access.mode}{' '}
                      {entry ? (
                        <a href={href(['data', entry.store.id, access.entityId])}>
                          <code>{entry.entity.name}</code>
                        </a>
                      ) : (
                        <code>{access.entityId}</code>
                      )}{' '}
                      in{' '}
                      {entry ? <ComponentLink id={entry.store.componentId} /> : 'an unknown store'}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {terms.length > 0 && (
          <section className="card" aria-labelledby="terms-title">
            <h2 id="terms-title">Business vocabulary</h2>
            <dl className="terms">
              {terms.map((term) => (
                <div key={term.id}>
                  <dt>{term.term}</dt>
                  <dd>{term.definition}</dd>
                </div>
              ))}
            </dl>
            <p>
              <a href={href(['glossary'], { of: id })}>Its terms in the glossary →</a>
            </p>
          </section>
        )}

        {(status.coverage || status.sources.length > 0) && (
          <section className="card" aria-labelledby="coverage-title">
            <h2 id="coverage-title">Coverage</h2>
            {status.coverage && (
              <p>
                <strong>{COVERAGE_TEXT[status.coverage].label}</strong>:{' '}
                {COVERAGE_TEXT[status.coverage].title.toLowerCase()}.
              </p>
            )}
            {status.note && status.coverage !== 'uncovered' && <p>{status.note}</p>}
            <SourceList model={model} sources={status.sources} now={context.now} />
          </section>
        )}
      </div>

      {!renderer.stage && neighborhood}
    </article>
  );
}

function EdgeSection({
  title,
  direction,
  edges,
  expanded,
  setExpanded,
}: {
  title: string;
  direction: 'outgoing' | 'incoming';
  edges: AggregatedEdge[];
  expanded: ReadonlySet<string>;
  setExpanded: (next: ReadonlySet<string>) => void;
}) {
  const { model } = useModel();
  const headingId = `${direction}-title`;
  return (
    <section className="card" aria-labelledby={headingId}>
      <h2 id={headingId}>{title}</h2>
      {edges.length === 0 ? (
        <p className="empty">Nothing recorded within the current filters.</p>
      ) : (
        <ul className="edge-list">
          {edges.map((edge) => {
            const other = direction === 'outgoing' ? edge.targetId : edge.sourceId;
            const open = expanded.has(edge.key);
            return (
              <li key={edge.key} className="edge">
                <button
                  type="button"
                  className="toggle"
                  aria-expanded={open}
                  aria-label={`${open ? 'Collapse' : 'Expand'} interactions`}
                  onClick={() => setExpanded(toggle(expanded, edge.key))}
                >
                  {open ? '▾' : '▸'}
                </button>
                <ComponentLink id={other} />
                <span className="edge-summary">{summarizeCounts(edge.protocols)}</span>
                <PairLink first={edge.sourceId} second={edge.targetId}>
                  details
                </PairLink>
                {open && (
                  <ul className="interaction-list">
                    {edge.interactionIds.map((interactionId) => {
                      const interaction = model.interactions.get(interactionId);
                      return interaction ? (
                        <li key={interactionId}>
                          <span className="interaction-name">
                            {interaction.name ?? interactionId}
                          </span>
                          <span className="pattern">{interaction.pattern}</span>
                          <PresenceNote element={interaction} />
                        </li>
                      ) : null;
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Fact({
  label,
  values,
  code = false,
}: {
  label: string;
  values: readonly string[] | undefined;
  code?: boolean;
}) {
  if (!values?.length) return null;
  return (
    <>
      <dt>{label}</dt>
      <dd>
        {values.map((value) => (
          <span key={value} className="item">
            {code ? <code>{value}</code> : value}
          </span>
        ))}
      </dd>
    </>
  );
}

function resourcePath(model: ReturnType<typeof useModel>['model'], resourceId: string): string {
  const names: string[] = [];
  let current: string | undefined = resourceId;
  while (current !== undefined && names.length < 20) {
    const resource = model.deploymentResources.get(current);
    if (!resource) break;
    names.unshift(resource.provider ? `${resource.name}` : resource.name);
    current = resource.parentId;
  }
  const root = model.deploymentResources.get(resourceId);
  const provider = (() => {
    let item = root;
    while (item?.parentId) item = model.deploymentResources.get(item.parentId);
    return item?.provider;
  })();
  return `${names.join(' / ')}${provider ? ` (${provider})` : ''}`;
}

const GRAPH_TARGET: GraphTarget = { page: 'component', perspective: 'logical' };

function clampDepth(value: string | null, fallback: number): number {
  const depth = Number(value ?? fallback);
  return Number.isInteger(depth) && depth >= 1 && depth <= 3 ? depth : fallback;
}
