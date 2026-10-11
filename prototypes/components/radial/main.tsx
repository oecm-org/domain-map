import { select } from 'd3-selection';
import { zoom, zoomIdentity, zoomTransform, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { StrictMode, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { domains, model } from '../../shared/data.ts';
import { Details } from '../../shared/Details.tsx';
import { kindInfo, KindIcon } from '../../shared/kinds.tsx';
import '../../shared/theme.css';
import '../../shared/controls.css';
import { layoutRings, type Link, type Rings, type Spot } from './layout.ts';
import './radial.css';

const RADIUS = { 0: 50, 1: 32, 2: 20 } as const;
const START = 'transfer-service';

interface Shown extends Spot {
  opacity: number;
}

function App() {
  const [trail, setTrail] = useState<string[]>(() => [
    model.components.has(START) ? START : ([...model.components.keys()][0] ?? ''),
  ]);
  const focusId = trail.at(-1) ?? '';
  const [origin, setOrigin] = useState<string>();
  const rings = useMemo(() => layoutRings(focusId), [focusId]);

  const refocus = (id: string) => {
    if (id === focusId || !model.components.has(id)) return;
    setOrigin(id);
    const index = trail.indexOf(id);
    setTrail(index >= 0 ? trail.slice(0, index + 1) : [...trail, id]);
  };

  return (
    <div className="app">
      <header className="topbar">
        <h1>{model.dataset.dataset.name}</h1>
        <button
          type="button"
          className="back"
          disabled={trail.length < 2}
          onClick={() => {
            const previous = trail.at(-2);
            if (previous) {
              setOrigin(previous);
              setTrail(trail.slice(0, -1));
            }
          }}
        >
          ← Back
        </button>
        <nav className="crumbs" aria-label="Where you have been">
          {trail.map((id, index) => (
            <span key={`${id}-${index}`}>
              {index > 0 && <span className="muted"> › </span>}
              <button
                type="button"
                aria-current={index === trail.length - 1 ? 'page' : undefined}
                onClick={() => {
                  if (index === trail.length - 1) return;
                  setOrigin(id);
                  setTrail(trail.slice(0, index + 1));
                }}
              >
                {model.components.get(id)?.name ?? id}
              </button>
            </span>
          ))}
        </nav>
        <Search onPick={refocus} />
        <span className="hint">Click a component to put it in the middle.</span>
      </header>
      <div className="workspace">
        <div className="stage">
          <RadialView rings={rings} origin={origin} onPick={refocus} />
          <Legend />
        </div>
        <Details
          selection={{ type: 'component', id: focusId }}
          onSelect={(selection) => {
            if (selection.type === 'component') refocus(selection.id);
          }}
        />
      </div>
    </div>
  );
}

/** Moves every spot from where it was to where it belongs; newcomers grow out of the origin. */
function useTween(rings: Rings, origin: string | undefined): Map<string, Shown> {
  const shown = (spots: Map<string, Spot>) =>
    new Map([...spots].map(([id, spot]) => [id, { ...spot, opacity: 1 }]));
  const [frame, setFrame] = useState<Map<string, Shown>>(() => shown(rings.spots));
  const current = useRef(frame);
  useEffect(() => {
    const from = current.current;
    const to = shown(rings.spots);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reduced ? 0 : 750;
    const start = performance.now();
    const seed = (origin ? from.get(origin) : undefined) ?? { x: 0, y: 0 };
    let handle = 0;
    const tick = (now: number) => {
      const t = duration === 0 ? 1 : Math.min(1, (now - start) / duration);
      const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      const next = new Map<string, Shown>();
      for (const [id, target] of to) {
        const source = from.get(id) ?? { x: seed.x, y: seed.y, opacity: 0 };
        next.set(id, {
          ...target,
          x: source.x + (target.x - source.x) * e,
          y: source.y + (target.y - source.y) * e,
          opacity: source.opacity + (1 - source.opacity) * e,
        });
      }
      if (t < 1) {
        for (const [id, source] of from) {
          if (!to.has(id)) next.set(id, { ...source, opacity: source.opacity * (1 - e) });
        }
      }
      current.current = next;
      setFrame(next);
      if (t < 1) handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [rings, origin]);
  return frame;
}

function RadialView({
  rings,
  origin,
  onPick,
}: {
  rings: Rings;
  origin: string | undefined;
  onPick(id: string): void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const layer = useRef<SVGGElement>(null);
  const behavior = useRef<ZoomBehavior<SVGSVGElement, unknown>>(undefined);
  const frame = useTween(rings, origin);
  const [hovered, setHovered] = useState<string>();

  // The view always keeps the focus in the middle and the outer ring in sight.
  const fit = (animate: boolean) => {
    const element = svg.current;
    if (!element || !behavior.current) return;
    const { width, height } = element.getBoundingClientRect();
    // Labels stick out further to the sides than above and below.
    const scale = Math.min(
      1.3,
      width / (2 * (rings.radii[1] + 150)),
      height / (2 * (rings.radii[1] + 75)),
    );
    const target = zoomIdentity.translate(width / 2, height / 2).scale(scale);
    if (!animate) {
      behavior.current.transform(select(element), target);
      return;
    }
    const begin = zoomTransform(element);
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 750);
      const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      const k = begin.k + (target.k - begin.k) * e;
      const x = begin.x + (target.x - begin.x) * e;
      const y = begin.y + (target.y - begin.y) * e;
      if (behavior.current)
        behavior.current.transform(select(element), zoomIdentity.translate(x, y).scale(k));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  useEffect(() => {
    const element = svg.current;
    if (!element) return;
    const zoomer = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.2, 3])
      .on('zoom', (event: { transform: ZoomTransform }) => {
        layer.current?.setAttribute('transform', event.transform.toString());
      });
    behavior.current = zoomer;
    select(element).call(zoomer).on('dblclick.zoom', null);
    fit(false);
    const observer = new ResizeObserver(() => fit(false));
    observer.observe(element);
    return () => observer.disconnect();
    // Set up once; later focus changes fit with an animation below.
  }, []);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    fit(true);
  }, [rings]);

  const lit = useMemo(() => {
    if (!hovered) return undefined;
    return new Set(
      rings.links
        .filter((link) => link.source === hovered || link.target === hovered)
        .map((link) => link.id),
    );
  }, [hovered, rings]);

  const [inner, outer] = rings.radii;
  return (
    <div className="radial">
      <svg ref={svg} className="radial-svg" aria-label="Neighbors of the component in the middle">
        <defs>
          {(['in', 'out', 'outer'] as const).map((direction) => (
            <marker
              key={direction}
              id={`head-${direction}`}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M0,0 L10,5 L0,10 Z" className={`head head-${direction}`} />
            </marker>
          ))}
        </defs>
        <g ref={layer}>
          <circle r={inner} className="guide" />
          {outer > inner && <circle r={outer} className="guide outer" />}
          <text x={-16} y={-inner} className="half-label half-in">
            Calls it
          </text>
          <text x={16} y={-inner} className="half-label half-out">
            It calls
          </text>
          {rings.links.map((link) => (
            <LinkView
              key={link.id}
              link={link}
              from={frame.get(link.source)}
              to={frame.get(link.target)}
              state={lit === undefined ? 'normal' : lit.has(link.id) ? 'lit' : 'dim'}
            />
          ))}
          {[...frame.values()]
            .sort((a, b) => b.ring - a.ring)
            .map((spot) => (
              <SpotView
                key={spot.id}
                spot={spot}
                focus={spot.id === rings.focusId}
                onPick={onPick}
                onHover={setHovered}
              />
            ))}
        </g>
      </svg>
      <div className="zoom-buttons">
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => svg.current && behavior.current?.scaleBy(select(svg.current), 1.25)}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => svg.current && behavior.current?.scaleBy(select(svg.current), 0.8)}
        >
          −
        </button>
        <button type="button" aria-label="Fit" onClick={() => fit(true)}>
          ⤢
        </button>
      </div>
    </div>
  );
}

function SpotView({
  spot,
  focus,
  onPick,
  onHover,
}: {
  spot: Shown;
  focus: boolean;
  onPick(id: string): void;
  onHover(id: string | undefined): void;
}) {
  const component = model.components.get(spot.id);
  const name = component?.name ?? spot.id;
  const kind = kindInfo(component?.kind ?? 'unknown');
  const radius = RADIUS[spot.ring];
  const icon = spot.ring === 0 ? 40 : spot.ring === 1 ? 26 : 16;
  const lines = wrap(name, spot.ring === 2 ? 20 : 18);
  // Labels sit outside the ring, on the side the spot faces.
  const cos = Math.cos(spot.angle);
  const sin = Math.sin(spot.angle);
  const anchor = focus ? 'middle' : cos > 0.35 ? 'start' : cos < -0.35 ? 'end' : 'middle';
  const distance = radius + 10;
  const block = (lines.length - 1) * (spot.ring === 2 ? 15 : 18) + (spot.ring < 2 ? 16 : 0);
  const labelX = focus ? 0 : cos * distance;
  const labelY = focus
    ? radius + 26
    : sin > 0.35
      ? sin * distance + 15
      : sin < -0.35
        ? sin * distance - 6 - block
        : sin * distance - block / 2 + 4;
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onPick(spot.id);
    }
  };
  return (
    <g
      className={`spot ring-${spot.ring} s${spot.slot}${focus ? ' is-focus' : ''}`}
      data-node={spot.id}
      transform={`translate(${spot.x},${spot.y})`}
      style={{ opacity: spot.opacity }}
      role="button"
      tabIndex={spot.opacity > 0.5 ? 0 : -1}
      aria-label={`${name}, ${kind.label}`}
      onClick={() => onPick(spot.id)}
      onKeyDown={onKey}
      onMouseEnter={() => onHover(spot.id)}
      onMouseLeave={() => onHover(undefined)}
    >
      <title>{component?.purpose ?? name}</title>
      <circle r={radius} className="spot-circle" />
      <g transform={`translate(${-icon / 2},${-icon / 2})`} className="spot-icon">
        <KindIcon kind={component?.kind ?? 'unknown'} size={icon} />
      </g>
      <text x={labelX} y={labelY} textAnchor={anchor} className="spot-name">
        {lines.map((line, index) => (
          <tspan key={index} x={labelX} dy={index === 0 ? 0 : spot.ring === 2 ? 15 : 18}>
            {line}
          </tspan>
        ))}
        {spot.ring < 2 && (
          <tspan x={labelX} dy={16} className="spot-kind">
            {kind.label}
          </tspan>
        )}
      </text>
    </g>
  );
}

function LinkView({
  link,
  from,
  to,
  state,
}: {
  link: Link;
  from: Shown | undefined;
  to: Shown | undefined;
  state: 'normal' | 'lit' | 'dim';
}) {
  if (!from || !to) return null;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < RADIUS[from.ring] + RADIUS[to.ring] + 8) return null;
  // A gentle bend, always to the same side of the direction, keeps the two ways apart.
  const bend = 0.12;
  const control = { x: from.x + dx / 2 - dy * bend, y: from.y + dy / 2 + dx * bend };
  const trim = (point: Shown, towards: { x: number; y: number }, extra: number) => {
    const ux = towards.x - point.x;
    const uy = towards.y - point.y;
    const size = Math.hypot(ux, uy) || 1;
    const by = RADIUS[point.ring] + extra;
    return { x: point.x + (ux / size) * by, y: point.y + (uy / size) * by };
  };
  const start = trim(from, control, 3);
  const end = trim(to, control, 5);
  const middle = {
    x: 0.25 * start.x + 0.5 * control.x + 0.25 * end.x,
    y: 0.25 * start.y + 0.5 * control.y + 0.25 * end.y,
  };
  return (
    <g
      className={`link link-${link.direction} is-${state}`}
      style={{ opacity: Math.min(from.opacity, to.opacity) }}
    >
      <title>{link.names.join('\n')}</title>
      <path
        d={`M${start.x},${start.y} Q${control.x},${control.y} ${end.x},${end.y}`}
        markerEnd={`url(#head-${link.direction})`}
      />
      {link.direction !== 'outer' && (
        <text x={middle.x} y={middle.y} className="link-label">
          {link.summary}
        </text>
      )}
    </g>
  );
}

function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && `${line} ${word}`.length > width) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function Search({ onPick }: { onPick(id: string): void }) {
  const [text, setText] = useState('');
  const matches = text.trim()
    ? [...model.components.values()]
        .filter((component) => component.name.toLowerCase().includes(text.trim().toLowerCase()))
        .slice(0, 6)
    : [];
  return (
    <div className="search-box">
      <input
        className="search"
        type="search"
        placeholder="Find a component"
        aria-label="Find a component"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {matches.length > 0 && (
        <ul className="search-results">
          {matches.map((component) => (
            <li key={component.id}>
              <button
                type="button"
                onClick={() => {
                  setText('');
                  onPick(component.id);
                }}
              >
                <KindIcon kind={component.kind} size={14} /> {component.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Legend() {
  return (
    <details className="legend">
      <summary>Legend</summary>
      <ul>
        <li>
          <span className="swatch line-in" /> Calls the component in the middle
        </li>
        <li>
          <span className="swatch line-out" /> Called by the component in the middle
        </li>
        {domains.map((domain) => (
          <li key={domain.id}>
            <span className={`swatch dot s${domain.slot}`} /> {domain.name}
          </li>
        ))}
        <li>
          <span className="swatch dot s0" /> Not in a domain
        </li>
      </ul>
    </details>
  );
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
