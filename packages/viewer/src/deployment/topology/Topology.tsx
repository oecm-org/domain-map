import {
  boundaryOf,
  componentMatches,
  DEPLOYMENT_SITE_LABEL,
  type DeploymentCrossing,
} from '@domain-map/core';
import { useMemo } from 'react';
import { routeHash, useRoute } from '../../app/router.ts';
import { domainSlot } from '../../diagram/colors.ts';
import { KindIcon } from '../../diagram/kinds.tsx';
import { DeploymentFrame } from '../parts.tsx';
import type { DeploymentRendererProps } from '../renderer.ts';
import { useDeployment } from '../scope.ts';
import { bandPath, CARD, layoutTopology, linePath, type TopologyCard } from './layout.ts';
import './topology.css';
import { Hint } from '../../components/Hint.tsx';

/** How many crossings each boundary lists before it sums up the rest. */
const LISTED = 40;

/**
 * The outside systems, the cloud and the data center side by side, the links between them, and
 * the components with no recorded place; the calls that cross from one place to another drawn
 * thick, and listed by boundary below.
 */
export default function Topology(props: DeploymentRendererProps) {
  const { context, environmentId, selection, selectionHref, state, onStateChange } = props;
  const scope = useDeployment();
  const { model } = scope;
  const route = useRoute();
  const environment = scope.environment(environmentId);
  const onlyAcross = state['calls'] === 'across';
  const layout = useMemo(() => {
    const order = new Map([...model.domains.keys()].map((id, index) => [id, index]));
    const components = [...model.components.values()]
      .filter((item) => environment.running.has(item.id) && componentMatches(item, context))
      .sort(
        (a, b) =>
          (order.get(a.domainId ?? '') ?? order.size) -
            (order.get(b.domainId ?? '') ?? order.size) || a.name.localeCompare(b.name),
      )
      .map((item) => ({
        id: item.id,
        site: scope.site(item.id, environmentId),
        ...(item.domainId !== undefined ? { domainId: item.domainId } : {}),
      }));
    const across = new Set(environment.crossings.map((item) => item.interaction.id));
    return layoutTopology({
      components,
      calls: environment.interactions.map((item) => ({
        id: item.id,
        sourceId: item.sourceId,
        targetId: item.targetId,
        across: across.has(item.id),
      })),
      links: scope.links,
      domainOrder: order,
    });
  }, [scope, model, environment, environmentId, context]);

  const crossings = environment.crossings.filter(
    (item) =>
      layout.cardOf.has(item.interaction.sourceId) && layout.cardOf.has(item.interaction.targetId),
  );
  const byBoundary = new Map<string, DeploymentCrossing[]>();
  for (const item of crossings) {
    const key = boundaryOf(item);
    const list = byBoundary.get(key);
    if (list) list.push(item);
    else byBoundary.set(key, [item]);
  }
  const selectedCall = selection?.type === 'call' ? selection.id : undefined;
  const selectedComponent = selection?.type === 'component' ? selection.id : undefined;
  const selectedCard = selectedComponent ? layout.cardOf.get(selectedComponent) : undefined;
  const name = scope.environmentName(environment.environment?.id).toLowerCase();
  const maxCount = Math.max(1, ...layout.bands.map((band) => band.interactionIds.length));

  return (
    <DeploymentFrame
      className="tp-view"
      props={props}
      controls={
        !layout.grouped && (
          <label>
            <input
              type="checkbox"
              checked={onlyAcross}
              onChange={(event) =>
                onStateChange(event.target.checked ? { calls: 'across' } : {}, { replace: true })
              }
            />
            Crossing only
          </label>
        )
      }
    >
      <div className="tp-page">
        {layout.grouped && (
          <p className="tp-note">
            One box per domain{' '}
            <Hint label="Why domains">
              {layout.cardOf.size} components are too many to draw one by one, so each box holds the
              components of one domain in one place, and the calls that cross between two places are
              drawn as one band. Pick a box to narrow the view down to its domain.
            </Hint>
          </p>
        )}
        <div className="tp-scroll">
          <svg
            className="tp-drawing"
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            width="100%"
            // Small drawings shrink to fit; large ones keep a readable size and scroll.
            style={{ minWidth: Math.round(layout.width * (layout.grouped ? 0.85 : 0.6)) }}
            role="img"
            aria-label="Where the components run and the calls between the places"
          >
            <defs>
              <marker
                id="tp-head"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M0,0 L10,5 L0,10 Z" className="tp-head" />
              </marker>
            </defs>
            {layout.zones.map((zone) => (
              <g key={zone.site} className={`tp-zone dp-site-${zone.site}`}>
                <rect x={zone.x} y={zone.y} width={zone.width} height={zone.height} rx={18} />
                <text x={zone.x + 16} y={zone.y + 30} className="tp-zone-name">
                  {DEPLOYMENT_SITE_LABEL[zone.site]}
                </text>
              </g>
            ))}
            {layout.links.map((link) => {
              const resource = model.deploymentResources.get(link.id);
              const selected = selection?.type === 'resource' && selection.id === link.id;
              return (
                <a
                  key={link.id}
                  href={selectionHref({ type: 'resource', id: link.id })}
                  className={`tp-link${selected ? ' is-selected' : ''}`}
                  data-item={`resource:${link.id}`}
                  aria-current={selected ? 'true' : undefined}
                >
                  <title>{resource?.description ?? resource?.name}</title>
                  <rect
                    x={link.x}
                    y={link.y}
                    width={link.width}
                    height={link.height}
                    rx={link.height / 2}
                  />
                  <text
                    x={link.x + link.width / 2}
                    y={link.y + 22}
                    className="tp-link-name"
                    data-item-label
                  >
                    {short(resource?.name ?? link.id, 26)}
                  </text>
                  <text x={link.x + link.width / 2} y={link.y + 39} className="tp-link-note">
                    links places
                  </text>
                </a>
              );
            })}
            {layout.bands.map((band) => {
              const path = bandPath(layout, band);
              if (!path) return null;
              const count = band.interactionIds.length;
              return (
                <g key={band.key}>
                  <title>
                    {count} calls between {DEPLOYMENT_SITE_LABEL[band.from]} and{' '}
                    {DEPLOYMENT_SITE_LABEL[band.to]}
                  </title>
                  <path
                    d={path.d}
                    className={`tp-call tp-across tp-${band.key}`}
                    style={{ strokeWidth: 3 + 9 * Math.sqrt(count / maxCount) }}
                  />
                  <text x={path.label.x} y={path.label.y} className="tp-band-label">
                    {count.toLocaleString('en')} calls
                  </text>
                </g>
              );
            })}
            {layout.lines.map((line) => {
              if (onlyAcross && !line.across) return null;
              const first = line.interactionIds[0] ?? '';
              const item = model.interactions.get(first);
              const lit =
                selectedCall === first ||
                (selectedComponent !== undefined &&
                  (item?.sourceId === selectedComponent || item?.targetId === selectedComponent));
              const dim = !lit && (selectedCall !== undefined || selectedComponent !== undefined);
              const title = `${item?.name ?? first} · ${item?.protocol ?? ''}`;
              return (
                <a
                  key={line.key}
                  href={selectionHref({ type: 'call', id: first })}
                  aria-current={selectedCall === first ? 'true' : undefined}
                  aria-label={title}
                >
                  <title>{title}</title>
                  <path
                    d={linePath(layout, line)}
                    className={`tp-call${line.across ? ` tp-across tp-${line.boundary}` : ''}${lit ? ' is-lit' : ''}${dim ? ' is-dim' : ''}`}
                    markerEnd="url(#tp-head)"
                  />
                </a>
              );
            })}
            {[...layout.cards.values()].map((card) =>
              layout.grouped ? (
                <GroupCard
                  key={card.key}
                  card={card}
                  href={
                    card.domainId === undefined
                      ? undefined
                      : routeHash(route, { domain: card.domainId })
                  }
                  slot={domainSlot(model, card.domainId)}
                  label={model.domains.get(card.domainId ?? '')?.name ?? 'Not in a domain'}
                />
              ) : (
                <ComponentCard
                  key={card.key}
                  card={card}
                  selected={card.key === selectedCard}
                  href={selectionHref({ type: 'component', id: card.componentIds[0] ?? '' })}
                />
              ),
            )}
          </svg>
        </div>
        <section className="tp-boundaries" aria-label="Calls across a boundary">
          <h2>
            {crossings.length} call{crossings.length === 1 ? '' : 's'} cross a boundary in {name}
          </h2>
          {[...byBoundary].map(([boundary, items]) => (
            <section key={boundary}>
              <h3>
                {boundary} ({items.length})
              </h3>
              <ul>
                {items.slice(0, LISTED).map((item) => (
                  <li key={item.interaction.id} data-item={`call:${item.interaction.id}`}>
                    <a
                      data-item-target
                      className={`tp-boundary-item${selectedCall === item.interaction.id ? ' is-selected' : ''}`}
                      href={selectionHref({ type: 'call', id: item.interaction.id })}
                    >
                      <strong data-item-label>
                        {item.interaction.name ?? item.interaction.id}
                      </strong>
                      <span>
                        {scope.componentName(item.interaction.sourceId)} →{' '}
                        {scope.componentName(item.interaction.targetId)} ·{' '}
                        {item.interaction.protocol}
                      </span>
                    </a>
                  </li>
                ))}
                {items.length > LISTED && (
                  <li className="muted">and {items.length - LISTED} more</li>
                )}
              </ul>
            </section>
          ))}
        </section>
      </div>
    </DeploymentFrame>
  );
}

function short(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

function ComponentCard({
  card,
  selected,
  href,
}: {
  card: TopologyCard;
  selected: boolean;
  href: string;
}) {
  const scope = useDeployment();
  const id = card.componentIds[0] ?? '';
  const component = scope.model.components.get(id);
  return (
    <a
      href={href}
      className={`tp-card dp-s${scope.slotOf(id)}${selected ? ' is-selected' : ''}`}
      data-item={`component:${id}`}
      aria-current={selected ? 'true' : undefined}
    >
      <title>{component?.purpose ?? component?.name}</title>
      <rect x={card.x} y={card.y} width={CARD.width} height={CARD.height} rx={8} />
      <rect x={card.x} y={card.y} width={5} height={CARD.height} rx={2} className="tp-stripe" />
      <g transform={`translate(${card.x + 12},${card.y + 16})`}>
        <KindIcon kind={component?.kind ?? 'unknown'} size={14} />
      </g>
      <text x={card.x + 32} y={card.y + 28} className="tp-card-name" data-item-label>
        {short(component?.name ?? id, 19)}
      </text>
    </a>
  );
}

function GroupCard({
  card,
  href,
  slot,
  label,
}: {
  card: TopologyCard;
  href: string | undefined;
  slot: number;
  label: string;
}) {
  const body = (
    <>
      <title>
        {label}: {card.componentIds.length} components
      </title>
      <rect x={card.x} y={card.y} width={CARD.width} height={CARD.height} rx={8} />
      <rect x={card.x} y={card.y} width={5} height={CARD.height} rx={2} className="tp-stripe" />
      <text x={card.x + 14} y={card.y + 20} className="tp-card-name">
        {short(label, 21)}
      </text>
      <text x={card.x + 14} y={card.y + 36} className="tp-card-count">
        {card.componentIds.length} component{card.componentIds.length === 1 ? '' : 's'}
      </text>
    </>
  );
  return href ? (
    <a href={href} className={`tp-card tp-group dp-s${slot}`}>
      {body}
    </a>
  ) : (
    <g className={`tp-card tp-group dp-s${slot}`}>{body}</g>
  );
}
