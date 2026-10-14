import { StrictMode, useMemo, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { model, slotOf } from '../../shared/data.ts';
import {
  DeployDetails,
  EnvironmentSwitch,
  ResourceIcon,
  type DeploySelection,
} from '../../shared/DeployDetails.tsx';
import {
  environments,
  interactionsIn,
  isOutside,
  placement,
  resourceEnvironment,
  resourceTree,
  runsIn,
  siteOfResource,
  type ResourceNode,
} from '../../shared/deployment.ts';
import { KindIcon } from '../../shared/kinds.tsx';
import '../../shared/theme.css';
import '../../shared/controls.css';
import './infrastructure.css';

interface Highlight {
  components: Set<string>;
  resource?: string;
}

function App() {
  const [environmentId, setEnvironmentId] = useState(environments[0]?.id ?? '');
  const [selection, setSelection] = useState<DeploySelection>();
  const tree = useMemo(() => resourceTree(environmentId), [environmentId]);
  const environmentName = model.environments.get(environmentId)?.name ?? environmentId;

  const components = [...model.components.values()];
  const outside = components.filter((item) => isOutside(item.id) && runsIn(item.id, environmentId));
  const unplaced = components.filter(
    (item) =>
      !isOutside(item.id) && !placement(item.id, environmentId) && runsIn(item.id, environmentId),
  );
  const absent = components.filter((item) => !runsIn(item.id, environmentId));

  // A selected component lights up what it talks to in this environment.
  const highlight = useMemo((): Highlight | undefined => {
    if (selection?.type === 'component') {
      const peers = new Set([selection.id]);
      for (const item of interactionsIn(environmentId)) {
        if (item.sourceId === selection.id) peers.add(item.targetId);
        if (item.targetId === selection.id) peers.add(item.sourceId);
      }
      return { components: peers };
    }
    if (selection?.type === 'resource') return { components: new Set(), resource: selection.id };
    return undefined;
  }, [selection, environmentId]);

  const chip = (id: string) => (
    <ComponentChip
      key={id}
      id={id}
      highlight={highlight}
      selected={selection?.type === 'component' && selection.id === id}
      onSelect={setSelection}
    />
  );

  return (
    <div className="app">
      <header className="topbar">
        <h1>{model.dataset.dataset.name}</h1>
        <EnvironmentSwitch value={environmentId} onChange={setEnvironmentId} />
        <span className="hint">
          Click a component to light up what it talks to; click a box for the resource.
        </span>
      </header>
      <div className="workspace">
        <div className="stage">
          <div className="infra-page">
            <div className="infra-sites">
              {tree.map((node) => (
                <div
                  key={node.resource.id}
                  className={`infra-site site-${siteOfResource(node.resource.id)}`}
                  style={{ flexGrow: count(node) }}
                >
                  <ResourceBox
                    node={node}
                    depth={0}
                    environmentId={environmentId}
                    highlight={highlight}
                    selection={selection}
                    onSelect={setSelection}
                    chip={chip}
                  />
                </div>
              ))}
              <div className="infra-side">
                <section className="infra-site site-outside loose">
                  <h2>Outside systems</h2>
                  <p className="loose-note">Run by someone else; reached over the internet.</p>
                  <div className="chips">{outside.map((item) => chip(item.id))}</div>
                </section>
                {unplaced.length > 0 && (
                  <section className="infra-site site-unplaced loose">
                    <h2>No recorded place</h2>
                    <p className="loose-note">
                      Used in {environmentName.toLowerCase()}, but the dataset does not say where
                      they run.
                    </p>
                    <div className="chips">{unplaced.map((item) => chip(item.id))}</div>
                  </section>
                )}
                {absent.length > 0 && (
                  <section className="infra-site loose is-absent">
                    <h2>Not in {environmentName.toLowerCase()}</h2>
                    <div className="chips">{absent.map((item) => chip(item.id))}</div>
                  </section>
                )}
              </div>
            </div>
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

/** How many resources a tree holds, so a bigger site gets more room. */
function count(node: ResourceNode): number {
  return 1 + node.children.reduce((sum, child) => sum + count(child), 0);
}

function ResourceBox({
  node,
  depth,
  environmentId,
  highlight,
  selection,
  onSelect,
  chip,
}: {
  node: ResourceNode;
  depth: number;
  environmentId: string;
  highlight: Highlight | undefined;
  selection: DeploySelection | undefined;
  onSelect(selection: DeploySelection): void;
  chip(id: string): ReactNode;
}) {
  const { resource } = node;
  const selected = selection?.type === 'resource' && selection.id === resource.id;
  const own = resource.environmentId;
  const empty = node.components.length === 0 && node.children.length === 0;
  return (
    <section
      className={`box depth-${Math.min(depth, 4)}${selected ? ' is-selected' : ''}${empty ? ' is-empty' : ''}`}
      aria-label={resource.name}
    >
      <button
        type="button"
        className="box-head"
        onClick={() => onSelect({ type: 'resource', id: resource.id })}
      >
        <ResourceIcon kind={resource.kind} size={16} />
        <span className="box-name">{resource.name}</span>
        <span className="box-kind">{resource.kind.replace(/-/g, ' ')}</span>
        {own && <span className="chip">{model.environments.get(own)?.name ?? own}</span>}
      </button>
      {resource.description && empty && <p className="box-note">{resource.description}</p>}
      {(node.components.length > 0 || node.children.length > 0) && (
        <div className="box-body">
          {node.components.length > 0 && (
            <div className="chips">{node.components.map((id) => chip(id))}</div>
          )}
          {node.children.length > 0 && (
            <div className="children">
              {node.children.map((child) => (
                <ResourceBox
                  key={child.resource.id}
                  node={child}
                  depth={depth + 1}
                  environmentId={environmentId}
                  highlight={highlight}
                  selection={selection}
                  onSelect={onSelect}
                  chip={chip}
                />
              ))}
            </div>
          )}
        </div>
      )}
      {resourceEnvironment(resource.id) === undefined && depth === 0 && (
        <p className="box-note">Shared by every environment.</p>
      )}
    </section>
  );
}

function ComponentChip({
  id,
  highlight,
  selected,
  onSelect,
}: {
  id: string;
  highlight: Highlight | undefined;
  selected: boolean;
  onSelect(selection: DeploySelection): void;
}) {
  const component = model.components.get(id);
  const state =
    highlight === undefined || highlight.resource !== undefined
      ? ''
      : highlight.components.has(id)
        ? ' is-peer'
        : ' is-dim';
  return (
    <button
      type="button"
      className={`component-chip s${slotOf(id)}${state}${selected ? ' is-selected' : ''}`}
      title={component?.purpose}
      onClick={() => onSelect({ type: 'component', id })}
    >
      <KindIcon kind={component?.kind ?? 'unknown'} size={15} />
      <span>{component?.name ?? id}</span>
    </button>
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
