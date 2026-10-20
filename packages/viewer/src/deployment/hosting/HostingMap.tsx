import {
  componentMatches,
  DEPLOYMENT_HOSTING_LABEL,
  DEPLOYMENT_SITE_LABEL,
  placementLabel,
  type DeploymentHosting,
} from '@domain-map/core';
import {
  Handle,
  Position,
  ReactFlowProvider,
  useReactFlow,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from '@xyflow/react';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { KindIcon } from '../../diagram/kinds.tsx';
import { useMapLayout } from '../../diagram/map/cache.ts';
import { fitCamera, type MapLayout, type Size } from '../../diagram/map/layout.ts';
import { LevelPins } from '../../diagram/map/level.tsx';
import { LevelControl, MapCanvas } from '../../diagram/map/MapCanvas.tsx';
import { LEVEL_STEPS, LEVELS, type CardNode } from '../../diagram/map/views.tsx';
import { registerController } from '../../diagram/registry.ts';
import { ResourceIcon } from '../icons.tsx';
import { DeploymentFrame } from '../parts.tsx';
import type { DeploymentRendererProps } from '../renderer.ts';
import { useDeployment } from '../scope.ts';
import './hosting.css';

const HOSTINGS: readonly DeploymentHosting[] = [
  'cluster',
  'managed',
  'machine',
  'outside',
  'unplaced',
];

/** The map starts with the components drawn, so at the components level at least. */
const OVERVIEW_ZOOM = { min: LEVEL_STEPS[0] + 0.03, max: 1.05 };

type HostingNode = Node<
  {
    componentId: string;
    slot: number;
    hosting: DeploymentHosting;
    /** Where it runs: the resource and the one holding it, or the place. */
    where: string;
    resourceKind?: string;
    /** Whether it takes part in the environment at all. */
    here: boolean;
    absent: string;
    selected: boolean;
    onPick(): void;
  },
  'hm-card'
>;

const nodeTypes = { 'hm-card': HostingCardView };

/**
 * The map of the components, each card colored by how the component is hosted in the
 * environment: a cluster, a managed service, a machine, outside, or no recorded place.
 */
export default function HostingMap(props: DeploymentRendererProps) {
  return (
    <ReactFlowProvider>
      <LevelPins area="hosting">
        <HostingMapView {...props} />
      </LevelPins>
    </ReactFlowProvider>
  );
}

function HostingMapView(props: DeploymentRendererProps) {
  const { context, environmentId } = props;
  const scope = useDeployment();
  const laid = useMapLayout(scope.model);
  const environment = scope.environment(environmentId);
  const shown = useMemo(
    () =>
      new Set(
        [...scope.model.components.values()]
          .filter((component) => componentMatches(component, context))
          .map((component) => component.id),
      ),
    [scope, context],
  );
  const counts = useMemo(() => {
    const result = new Map<DeploymentHosting, number>();
    for (const id of shown) {
      if (!environment.running.has(id)) continue;
      const hosting = scope.hosting(id, environmentId);
      result.set(hosting, (result.get(hosting) ?? 0) + 1);
    }
    return result;
  }, [scope, shown, environment, environmentId]);
  const canvas = useRef<HTMLDivElement>(null);

  return (
    <DeploymentFrame className="hm-view" props={props} controls={<LevelControl />}>
      <div className="hm-canvas" ref={canvas}>
        {laid.status === 'pending' && (
          <p className="dm-status" role="status">
            Drawing the map...
          </p>
        )}
        {laid.status === 'failed' && (
          <p className="dm-status dm-failed" role="alert">
            The map could not be drawn ({laid.message}). The matrix shows the same places.
          </p>
        )}
        {laid.status === 'ready' && (
          <HostingStage {...props} layout={laid.layout} shown={shown} canvas={canvas} />
        )}
      </div>
      <aside className="hm-legend" aria-label="Legend">
        <h2>{scope.environmentName(environment.environment?.id)}</h2>
        <ul>
          {HOSTINGS.map((hosting) => (
            <li key={hosting} className={`dp-host-${hosting}`}>
              <span className="hm-swatch" aria-hidden="true" />
              {DEPLOYMENT_HOSTING_LABEL[hosting]}
              <strong>{counts.get(hosting) ?? 0}</strong>
            </li>
          ))}
          <li className="hm-not-here">
            <span className="hm-swatch" aria-hidden="true" />
            Not in this environment
          </li>
        </ul>
      </aside>
    </DeploymentFrame>
  );
}

function HostingStage({
  environmentId,
  selection,
  onSelect,
  layout,
  shown,
  canvas,
}: DeploymentRendererProps & {
  layout: MapLayout;
  shown: ReadonlySet<string>;
  canvas: React.RefObject<HTMLDivElement | null>;
}) {
  const scope = useDeployment();
  const flow = useReactFlow();
  const environment = scope.environment(environmentId);
  const select = useRef(onSelect);
  select.current = onSelect;
  const selected = selection?.type === 'component' ? selection.id : undefined;
  const name = scope.environmentName(environment.environment?.id).toLowerCase();

  const customizeCard = useCallback(
    (node: CardNode): Node => {
      const id = node.data.componentId;
      const found = environment.placements.get(id);
      const here = environment.running.has(id);
      const card: HostingNode = {
        ...node,
        type: 'hm-card',
        data: {
          componentId: id,
          slot: node.data.slot,
          hosting: scope.hosting(id, environmentId),
          where: found
            ? placementLabel(found)
            : DEPLOYMENT_SITE_LABEL[scope.site(id, environmentId)],
          ...(found ? { resourceKind: found.resource.kind } : {}),
          here,
          absent: `Not in ${name}`,
          selected: id === selected,
          onPick: () => select.current({ type: 'component', id }),
        },
      };
      return card;
    },
    [scope, environment, environmentId, name, selected],
  );

  const pane = useCallback((): Size => {
    const box = canvas.current?.getBoundingClientRect();
    return { width: box?.width ?? 800, height: box?.height ?? 600 };
  }, [canvas]);

  // The map starts with the selected component, or with every domain at the components level.
  const onInit = useCallback(
    (instance: ReactFlowInstance) => {
      const card = selected ? layout.cards.get(selected) : undefined;
      if (card) {
        void instance.setCenter(card.x + card.width / 2, card.y + card.height / 2, {
          zoom: LEVELS[1].zoom,
          duration: 0,
        });
        return;
      }
      const camera = fitCamera(layout.bounds, pane(), OVERVIEW_ZOOM);
      void instance.setCenter(camera.x, camera.y, { zoom: camera.zoom, duration: 0 });
    },
    // Only the first selection decides where the map starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layout, pane],
  );

  // The test controller brings a component into view, zoomed in far enough for it to be drawn.
  useEffect(() => {
    const element = canvas.current;
    if (!element) return undefined;
    return registerController(element, {
      reveal: (item) => {
        const box = layout.cards.get(item.slice(item.indexOf(':') + 1));
        if (!box) return;
        void flow.setCenter(box.x + box.width / 2, box.y + box.height / 2, {
          zoom: Math.max(flow.getZoom(), LEVELS[1].zoom),
          duration: 0,
        });
      },
    });
  }, [canvas, layout, flow]);

  return (
    <MapCanvas
      layout={layout}
      shown={shown}
      {...(selected ? { active: new Set([selected]) } : {})}
      extraNodeTypes={nodeTypes}
      customizeCard={customizeCard}
      onSelectCard={(id) => onSelect({ type: 'component', id })}
      onInit={onInit}
    />
  );
}

function HostingCardView({ data }: NodeProps<HostingNode>) {
  const scope = useDeployment();
  const component = scope.model.components.get(data.componentId);
  return (
    <div
      className={`hm-card dp-host-${data.hosting} map-slot-${data.slot}${data.here ? '' : ' is-absent'}${data.selected ? ' is-selected' : ''}`}
      data-item={`component:${data.componentId}`}
      aria-current={data.selected ? 'true' : undefined}
    >
      <Handle type="target" position={Position.Top} isConnectable={false} className="dm-handle" />
      <button
        type="button"
        className="hm-card-button"
        title={component?.purpose}
        onClick={data.onPick}
        data-item-target
      >
        <span className="hm-name">
          <KindIcon kind={component?.kind ?? 'unknown'} size={20} />
          <strong data-item-label>{component?.name ?? data.componentId}</strong>
        </span>
        {data.here ? (
          <span className="hm-where">
            <span className="hm-kind">{DEPLOYMENT_HOSTING_LABEL[data.hosting]}</span>
            <span className="hm-resource">
              {data.resourceKind && <ResourceIcon kind={data.resourceKind} size={14} />}
              {data.where}
            </span>
          </span>
        ) : (
          <span className="hm-where">
            <span className="hm-kind">{data.absent}</span>
          </span>
        )}
      </button>
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="dm-handle"
      />
    </div>
  );
}
