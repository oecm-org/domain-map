import { LikeC4Diagram, LikeC4MantineProvider } from '@likec4/diagram';
import '@likec4/diagram/styles.css';
import './likec4.css';
import type { LayoutedView } from '@likec4/core/types';
import { useMemo } from 'react';
import type { GraphData } from '../graph.ts';
import type { GraphRendererProps } from '../renderer.ts';

const WIDTH = 240;
const HEIGHT = 120;
const GAP = 60;

/** Gate check only: a runtime-built view on a simple grid, drawn by LikeC4. */
export default function LikeC4Graph({ graph, onSelectComponent }: GraphRendererProps) {
  const view = useMemo(() => toView(graph), [graph]);
  return (
    <div className="lc-graph">
      <LikeC4MantineProvider
        withCssVariables={false}
        withGlobalClasses={false}
        getStyleNonce={() => 'likec4-theme'}
      >
        <LikeC4Diagram
          view={view}
          fitView
          controls
          enableSearch={false}
          enableElementDetails={false}
          enableRelationshipBrowser={false}
          enableRelationshipDetails={false}
          showNavigationButtons={false}
          onNodeClick={(node: { id: string }) => onSelectComponent(String(node.id))}
        />
      </LikeC4MantineProvider>
    </div>
  );
}

function toView(graph: GraphData): LayoutedView {
  const columns = Math.max(1, Math.ceil(Math.sqrt(graph.nodes.length)));
  const nodes = graph.nodes.map((node, index) => {
    const x = (index % columns) * (WIDTH + GAP);
    const y = Math.floor(index / columns) * (HEIGHT + GAP);
    return {
      id: node.id,
      kind: node.kind,
      modelRef: node.id,
      parent: null,
      title: node.name,
      description: node.purpose ? { txt: node.purpose } : null,
      technology: node.technology || null,
      children: [],
      inEdges: graph.edges.filter((edge) => edge.targetId === node.id).map((edge) => edge.key),
      outEdges: graph.edges.filter((edge) => edge.sourceId === node.id).map((edge) => edge.key),
      shape: 'rectangle',
      color: 'primary',
      style: {},
      level: 0,
      tags: [],
      x,
      y,
      width: WIDTH,
      height: HEIGHT,
      labelBBox: { x: x + 16, y: y + 16, width: WIDTH - 32, height: HEIGHT - 32 },
    };
  });
  const centers = new Map(
    nodes.map((node) => [node.id, [node.x + WIDTH / 2, node.y + HEIGHT / 2]]),
  );
  const edges = graph.edges.map((edge) => ({
    id: edge.key,
    parent: null,
    source: edge.sourceId,
    target: edge.targetId,
    label: edge.protocols.map((item) => item.value).join(', '),
    relations: [],
    color: 'gray',
    line: 'dashed',
    tags: [],
    points: bezier(centers.get(edge.sourceId) ?? [0, 0], centers.get(edge.targetId) ?? [0, 0]),
    labelBBox: null,
  }));
  const rows = Math.ceil(graph.nodes.length / columns);
  return {
    _stage: 'layouted',
    _type: 'element',
    id: 'domain-map',
    title: null,
    description: null,
    autoLayout: { direction: 'LR' },
    hash: 'domain-map',
    tags: [],
    nodes,
    edges,
    bounds: { x: 0, y: 0, width: columns * (WIDTH + GAP), height: rows * (HEIGHT + GAP) },
  } as unknown as LayoutedView;
}

/** A straight line as one cubic Bezier segment, the form LikeC4 expects from Graphviz. */
function bezier(from: number[], to: number[]): number[][] {
  const [x1 = 0, y1 = 0] = from;
  const [x2 = 0, y2 = 0] = to;
  return [
    [x1, y1],
    [x1 + (x2 - x1) / 3, y1 + (y2 - y1) / 3],
    [x1 + ((x2 - x1) * 2) / 3, y1 + ((y2 - y1) * 2) / 3],
    [x2, y2],
  ];
}
