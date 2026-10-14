import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { domains, model, slotOf } from '../../shared/data.ts';
import {
  DeployDetails,
  EnvironmentSwitch,
  type DeploySelection,
} from '../../shared/DeployDetails.tsx';
import {
  boundaryOf,
  crossings,
  environments,
  interactionsIn,
  resource,
  runsIn,
  siteOf,
  SITE_LABEL,
  type Site,
} from '../../shared/deployment.ts';
import { KindIcon } from '../../shared/kinds.tsx';
import '../../shared/theme.css';
import '../../shared/controls.css';
import './topology.css';

const WIDTH = 1240;
const HEIGHT = 640;
const CARD = { width: 168, height: 46 };

/** The four places side by side: outside, the cloud, the gap between, the data center. */
const ZONES: Record<
  Site,
  { x: number; y: number; width: number; height: number; columns: number }
> = {
  outside: { x: 20, y: 60, width: 220, height: 560, columns: 1 },
  cloud: { x: 280, y: 60, width: 420, height: 560, columns: 2 },
  unplaced: { x: 740, y: 400, width: 200, height: 220, columns: 1 },
  datacenter: { x: 980, y: 60, width: 240, height: 560, columns: 1 },
};

const VPN = resource('vpn-to-datacenter');

interface Spot {
  id: string;
  site: Site;
  x: number;
  y: number;
}

function layout(environmentId: string): Map<string, Spot> {
  const order = new Map(domains.map((domain, index) => [domain.id, index]));
  const bySite = new Map<Site, string[]>();
  for (const component of model.components.values()) {
    if (!runsIn(component.id, environmentId)) continue;
    const site = siteOf(component.id, environmentId);
    bySite.set(site, [...(bySite.get(site) ?? []), component.id]);
  }
  const spots = new Map<string, Spot>();
  for (const [site, ids] of bySite) {
    const zone = ZONES[site];
    ids.sort(
      (a, b) =>
        (order.get(model.components.get(a)?.domainId ?? '') ?? 99) -
          (order.get(model.components.get(b)?.domainId ?? '') ?? 99) ||
        (model.components.get(a)?.name ?? a).localeCompare(model.components.get(b)?.name ?? b),
    );
    const rows = Math.ceil(ids.length / zone.columns);
    const stepY = Math.min(72, (zone.height - 70) / Math.max(rows, 1));
    const columnWidth = zone.width / zone.columns;
    ids.forEach((id, index) => {
      const column = index % zone.columns;
      const row = Math.floor(index / zone.columns);
      spots.set(id, {
        id,
        site,
        x: zone.x + column * columnWidth + (columnWidth - CARD.width) / 2,
        y: zone.y + 52 + row * stepY,
      });
    });
  }
  return spots;
}

function App() {
  const [environmentId, setEnvironmentId] = useState(environments[0]?.id ?? '');
  const [selection, setSelection] = useState<DeploySelection>();
  const [onlyCrossings, setOnlyCrossings] = useState(false);
  const spots = useMemo(() => layout(environmentId), [environmentId]);
  const crossing = useMemo(() => crossings(environmentId), [environmentId]);
  const crossingIds = new Set(crossing.map((item) => item.interaction.id));
  const lines = interactionsIn(environmentId).filter(
    (item) => spots.has(item.sourceId) && spots.has(item.targetId),
  );
  const byBoundary = new Map<string, typeof crossing>();
  for (const item of crossing) {
    const key = boundaryOf(item);
    byBoundary.set(key, [...(byBoundary.get(key) ?? []), item]);
  }
  const selectedLine = selection?.type === 'crossing' ? selection.id : undefined;
  const selectedComponent = selection?.type === 'component' ? selection.id : undefined;

  return (
    <div className="app">
      <header className="topbar">
        <h1>{model.dataset.dataset.name}</h1>
        <EnvironmentSwitch value={environmentId} onChange={setEnvironmentId} />
        <label className="toggle">
          <input
            id="only-crossings"
            type="checkbox"
            checked={onlyCrossings}
            onChange={(event) => setOnlyCrossings(event.target.checked)}
          />
          Only calls across a boundary
        </label>
        <span className="hint">Thick lines cross from one place to another.</span>
      </header>
      <div className="workspace">
        <div className="stage">
          <div className="topology-page">
            <svg
              className="topology"
              viewBox={`0 -40 ${WIDTH} ${HEIGHT + 40}`}
              role="img"
              aria-label="Where the components run and the calls between the places"
            >
              <defs>
                <marker
                  id="topology-head"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M0,0 L10,5 L0,10 Z" className="topology-head" />
                </marker>
              </defs>
              {(Object.keys(ZONES) as Site[]).map((site) => {
                const zone = ZONES[site];
                return (
                  <g key={site} className={`zone site-${site}`}>
                    <rect x={zone.x} y={zone.y} width={zone.width} height={zone.height} rx={18} />
                    <text x={zone.x + 16} y={zone.y + 30} className="zone-name">
                      {SITE_LABEL[site]}
                    </text>
                  </g>
                );
              })}
              {VPN && (
                <g
                  className={`vpn${selection?.type === 'resource' && selection.id === VPN.id ? ' is-selected' : ''}`}
                  onClick={() => setSelection({ type: 'resource', id: VPN.id })}
                  role="button"
                  tabIndex={0}
                  aria-label={VPN.name}
                >
                  <title>{VPN.description}</title>
                  <rect x={706} y={150} width={268} height={56} rx={28} />
                  <text x={840} y={174} className="vpn-name">
                    {VPN.name}
                  </text>
                  <text x={840} y={192} className="vpn-note">
                    links the cloud network and the data center
                  </text>
                </g>
              )}
              {lines.map((item) => {
                const from = spots.get(item.sourceId);
                const to = spots.get(item.targetId);
                if (!from || !to) return null;
                const across = crossingIds.has(item.id);
                if (onlyCrossings && !across) return null;
                const touches =
                  selectedComponent !== undefined &&
                  (item.sourceId === selectedComponent || item.targetId === selectedComponent);
                const state =
                  selectedLine === item.id || touches
                    ? ' is-lit'
                    : selectedLine || selectedComponent
                      ? ' is-dim'
                      : '';
                const a = { x: from.x + CARD.width / 2, y: from.y + CARD.height / 2 };
                const b = { x: to.x + CARD.width / 2, y: to.y + CARD.height / 2 };
                const bend = across ? 0.12 : 0.22;
                // Calls between the outside and the data center go over the top, so they do
                // not look as if they ran through the cloud or the VPN.
                const overTop = boundaryClass(from.site, to.site) === 'datacenter-outside';
                const control = {
                  x: (a.x + b.x) / 2 - (b.y - a.y) * bend,
                  y: (a.y + b.y) / 2 + (b.x - a.x) * bend,
                };
                const d = overTop
                  ? `M${a.x},${a.y} C${a.x},-110 ${b.x},-110 ${b.x},${b.y}`
                  : `M${a.x},${a.y} Q${control.x},${control.y} ${b.x},${b.y}`;
                const kind = across ? ` across ${boundaryClass(from.site, to.site)}` : ' inside';
                return (
                  <path
                    key={item.id}
                    d={d}
                    className={`call${kind}${state}`}
                    markerEnd="url(#topology-head)"
                    onClick={() => setSelection({ type: 'crossing', id: item.id })}
                  >
                    <title>
                      {item.name ?? item.id} · {item.protocol}
                    </title>
                  </path>
                );
              })}
              {[...spots.values()].map((spot) => {
                const component = model.components.get(spot.id);
                const selected = selectedComponent === spot.id;
                return (
                  <g
                    key={spot.id}
                    className={`card s${slotOf(spot.id)}${selected ? ' is-selected' : ''}`}
                    transform={`translate(${spot.x},${spot.y})`}
                    onClick={() => setSelection({ type: 'component', id: spot.id })}
                    role="button"
                    tabIndex={0}
                    aria-label={component?.name}
                  >
                    <title>{component?.purpose}</title>
                    <rect width={CARD.width} height={CARD.height} rx={8} />
                    <rect width={5} height={CARD.height} rx={2} className="card-stripe" />
                    <foreignObject x={10} y={0} width={CARD.width - 14} height={CARD.height}>
                      <div className="card-label">
                        <KindIcon kind={component?.kind ?? 'unknown'} size={14} />
                        <span>{component?.name}</span>
                      </div>
                    </foreignObject>
                  </g>
                );
              })}
            </svg>
            <aside className="boundary-list" aria-label="Calls across a boundary">
              <h2>
                {crossing.length} calls cross a boundary in{' '}
                {model.environments.get(environmentId)?.name.toLowerCase()}
              </h2>
              {[...byBoundary].map(([boundary, items]) => (
                <section key={boundary}>
                  <h3>{boundary}</h3>
                  <ul>
                    {items.map((item) => (
                      <li key={item.interaction.id}>
                        <button
                          type="button"
                          className={`boundary-item${selectedLine === item.interaction.id ? ' is-selected' : ''}`}
                          onClick={() =>
                            setSelection({ type: 'crossing', id: item.interaction.id })
                          }
                        >
                          <strong>{item.interaction.name ?? item.interaction.id}</strong>
                          <span>
                            {model.components.get(item.interaction.sourceId)?.name} →{' '}
                            {model.components.get(item.interaction.targetId)?.name} ·{' '}
                            {item.interaction.protocol}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </aside>
          </div>
        </div>
        <DeployDetails
          selection={selection}
          environmentId={environmentId}
          onSelect={setSelection}
        />
      </div>
    </div>
  );
}

function boundaryClass(from: Site, to: Site): string {
  return [from, to].sort().join('-');
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
