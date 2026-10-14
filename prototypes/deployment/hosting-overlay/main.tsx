import {
  Controls,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useStore,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { layoutMap, type MapLayout } from '../../components/map/layout.ts';
import '../../components/map/map.css';
import { levelOf, RegionView, type RegionNode } from '../../components/map/views.tsx';
import { model } from '../../shared/data.ts';
import {
  DeployDetails,
  EnvironmentSwitch,
  ResourceIcon,
  type DeploySelection,
} from '../../shared/DeployDetails.tsx';
import {
  environments,
  hostingOf,
  HOSTING_LABEL,
  placement,
  placementLabel,
  runsIn,
  siteOf,
  SITE_LABEL,
  type Hosting,
} from '../../shared/deployment.ts';
import { KindIcon } from '../../shared/kinds.tsx';
import '../../shared/theme.css';
import '../../shared/controls.css';
import './hosting.css';

type HostingNode = Node<
  { componentId: string; environmentId: string; selected: boolean; slot: number },
  'hosting'
>;

const nodeTypes = { region: RegionView, hosting: HostingCard };
const HOSTINGS: Hosting[] = ['kubernetes', 'managed', 'machine', 'outside', 'unplaced'];

function App() {
  const [laid, setLaid] = useState<MapLayout>();
  const [environmentId, setEnvironmentId] = useState(environments[0]?.id ?? '');
  const [selection, setSelection] = useState<DeploySelection>();
  useEffect(() => {
    void layoutMap().then(setLaid);
  }, []);
  const counts = useMemo(() => {
    const result = new Map<Hosting, number>();
    for (const component of model.components.values()) {
      if (!runsIn(component.id, environmentId)) continue;
      const hosting = hostingOf(component.id, environmentId);
      result.set(hosting, (result.get(hosting) ?? 0) + 1);
    }
    return result;
  }, [environmentId]);
  return (
    <ReactFlowProvider>
      <div className="app">
        <header className="topbar">
          <h1>{model.dataset.dataset.name}</h1>
          <EnvironmentSwitch value={environmentId} onChange={setEnvironmentId} />
          <span className="hint">
            The map of the components, colored by where and how each one runs.
          </span>
        </header>
        <div className="workspace">
          <div className="stage">
            {laid && (
              <HostingMap
                laid={laid}
                environmentId={environmentId}
                selection={selection}
                onSelect={setSelection}
              />
            )}
            <aside className="hosting-legend" aria-label="Legend">
              <h2>{model.environments.get(environmentId)?.name}</h2>
              <ul>
                {HOSTINGS.map((hosting) => (
                  <li key={hosting} className={`host-${hosting}`}>
                    <span className="swatch" aria-hidden="true" />
                    {HOSTING_LABEL[hosting]}
                    <strong>{counts.get(hosting) ?? 0}</strong>
                  </li>
                ))}
                <li className="not-here">
                  <span className="swatch" aria-hidden="true" />
                  Not in this environment
                </li>
              </ul>
            </aside>
          </div>
          <DeployDetails
            selection={selection}
            environmentId={environmentId}
            onSelect={setSelection}
          />
        </div>
      </div>
    </ReactFlowProvider>
  );
}

function HostingMap({
  laid,
  environmentId,
  selection,
  onSelect,
}: {
  laid: MapLayout;
  environmentId: string;
  selection: DeploySelection | undefined;
  onSelect(selection: DeploySelection): void;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  const level = useStore((state) => levelOf(state.transform[2]));
  const nodes = useMemo(() => {
    const result: Node[] = [];
    for (const region of laid.regions.values()) {
      result.push({
        id: `region:${region.id}`,
        type: 'region',
        position: { x: region.x, y: region.y },
        width: region.width,
        height: region.height,
        data: { region, lit: false },
        className: `region-node s${region.slot}`,
        zIndex: 0,
        selectable: false,
      } satisfies RegionNode);
    }
    for (const [id, card] of laid.cards) {
      result.push({
        id: `card:${id}`,
        type: 'hosting',
        position: { x: card.x, y: card.y },
        width: card.width,
        height: card.height,
        data: {
          componentId: id,
          environmentId,
          selected: selection?.type === 'component' && selection.id === id,
          slot: laid.regions.get(card.regionId)?.slot ?? 0,
        },
        zIndex: 2,
        selectable: false,
      } satisfies HostingNode);
    }
    return result;
  }, [laid, environmentId, selection]);
  return (
    <div ref={wrapper} className={`map hosting level-${Math.max(level, 1)}`}>
      <ReactFlow
        nodes={nodes}
        edges={[]}
        nodeTypes={nodeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        zoomOnDoubleClick={false}
        minZoom={0.3}
        maxZoom={2}
        fitView
        fitViewOptions={{ padding: 0.04 }}
        onMove={(_, viewport) =>
          wrapper.current?.style.setProperty('--inv', String(1 / viewport.zoom))
        }
        onNodeClick={(_, node) => {
          if (node.type === 'hosting')
            onSelect({ type: 'component', id: (node as HostingNode).data.componentId });
        }}
        proOptions={{ hideAttribution: true }}
      >
        <Controls showInteractive={false} position="bottom-right" />
      </ReactFlow>
    </div>
  );
}

function HostingCard({ data }: NodeProps<HostingNode>) {
  const component = model.components.get(data.componentId);
  const here = runsIn(data.componentId, data.environmentId);
  const hosting = hostingOf(data.componentId, data.environmentId);
  const found = placement(data.componentId, data.environmentId);
  const site = siteOf(data.componentId, data.environmentId);
  return (
    <div
      className={`hosting-card host-${hosting}${here ? '' : ' is-absent'}${data.selected ? ' is-selected' : ''}`}
      title={component?.purpose}
    >
      <Handle type="target" position={Position.Top} className="hidden-handle" />
      <div className="hosting-name">
        <KindIcon kind={component?.kind ?? 'unknown'} size={20} />
        <strong>{component?.name}</strong>
      </div>
      {here ? (
        <div className="hosting-where">
          <span className="hosting-kind">{HOSTING_LABEL[hosting]}</span>
          {found ? (
            <span className="hosting-resource">
              <ResourceIcon kind={found.resource.kind} size={14} />
              {placementLabel(found)}
            </span>
          ) : (
            <span className="hosting-resource">{SITE_LABEL[site]}</span>
          )}
        </div>
      ) : (
        <div className="hosting-where">
          <span className="hosting-kind">
            Not in {model.environments.get(data.environmentId)?.name.toLowerCase()}
          </span>
        </div>
      )}
      <Handle type="source" position={Position.Bottom} className="hidden-handle" />
    </div>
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
