import { componentMatches, type DeploymentResourceNode } from '@domain-map/core';
import { useMemo, type ReactNode } from 'react';
import { KindIcon } from '../../diagram/kinds.tsx';
import { ResourceIcon } from '../icons.tsx';
import { DeploymentFrame } from '../parts.tsx';
import type { DeploymentRendererProps, DeploymentSelection } from '../renderer.ts';
import { useDeployment } from '../scope.ts';
import './infrastructure.css';
import { Hint } from '../../components/Hint.tsx';

interface Highlight {
  /** The selected component and what it talks to in the environment. */
  components: ReadonlySet<string>;
}

/**
 * The resources of an environment as boxes inside boxes, the components inside the resource
 * they run on, and beside them the outside systems, the components with no recorded place and
 * those that do not run in the environment.
 */
export default function Infrastructure(props: DeploymentRendererProps) {
  const { context, environmentId, selection, selectionHref } = props;
  const scope = useDeployment();
  const environment = scope.environment(environmentId);
  const name = scope.environmentName(environment.environment?.id).toLowerCase();
  const shown = useMemo(
    () =>
      new Set(
        [...scope.model.components.values()]
          .filter((component) => componentMatches(component, context))
          .map((component) => component.id),
      ),
    [scope, context],
  );
  const components = [...scope.model.components.values()].filter((item) => shown.has(item.id));
  const outside = components.filter(
    (item) => item.kind === 'external-system' && environment.running.has(item.id),
  );
  const unplaced = components.filter(
    (item) =>
      item.kind !== 'external-system' &&
      !environment.placements.has(item.id) &&
      environment.running.has(item.id),
  );
  const absent = components.filter((item) => !environment.running.has(item.id));

  // A selected component lights up what it talks to in this environment.
  const highlight = useMemo((): Highlight | undefined => {
    if (selection?.type !== 'component') return undefined;
    const peers = new Set([selection.id]);
    for (const item of environment.interactions) {
      if (item.sourceId === selection.id) peers.add(item.targetId);
      if (item.targetId === selection.id) peers.add(item.sourceId);
    }
    return { components: peers };
  }, [selection, environment]);

  const chip = (id: string) => (
    <ComponentChip
      key={id}
      id={id}
      highlight={highlight}
      selected={selection?.type === 'component' && selection.id === id}
      href={selectionHref({ type: 'component', id })}
    />
  );

  return (
    <DeploymentFrame
      className="inf-view"
      props={props}
      controls={
        <Hint label="How to use the drawing">
          Select a component to light up what it talks to, or a box for the resource.
        </Hint>
      }
    >
      <div className="inf-page">
        <div className="inf-sites">
          {environment.tree.map((node) => (
            <div
              key={node.resource.id}
              className={`inf-site dp-site-${scope.siteOfResource(node.resource.id)}`}
              style={{ flexGrow: count(node) }}
            >
              <ResourceBox
                node={node}
                depth={0}
                shown={shown}
                selection={selection}
                selectionHref={selectionHref}
                chip={chip}
              />
            </div>
          ))}
          <div className="inf-side">
            <section className="inf-loose dp-site-outside">
              <div className="title-line">
                <h2>Outside systems</h2>
                <Hint label="What outside means">
                  Run by someone else; reached over the network.
                </Hint>
              </div>
              <div className="inf-chips">{outside.map((item) => chip(item.id))}</div>
            </section>
            {unplaced.length > 0 && (
              <section className="inf-loose dp-site-unplaced">
                <div className="title-line">
                  <h2>No recorded place</h2>
                  <Hint label="What this means">
                    Used in {name}, but the dataset does not say where they run.
                  </Hint>
                </div>
                <div className="inf-chips">{unplaced.map((item) => chip(item.id))}</div>
              </section>
            )}
            {absent.length > 0 && (
              <section className="inf-loose inf-absent">
                <h2>Not in {name}</h2>
                <div className="inf-chips">{absent.map((item) => chip(item.id))}</div>
              </section>
            )}
          </div>
        </div>
      </div>
    </DeploymentFrame>
  );
}

/** How many resources a tree holds, so that a bigger site gets more room. */
function count(node: DeploymentResourceNode): number {
  return 1 + node.children.reduce((sum, child) => sum + count(child), 0);
}

function ResourceBox({
  node,
  depth,
  shown,
  selection,
  selectionHref,
  chip,
}: {
  node: DeploymentResourceNode;
  depth: number;
  shown: ReadonlySet<string>;
  selection: DeploymentSelection | undefined;
  selectionHref: DeploymentRendererProps['selectionHref'];
  chip(id: string): ReactNode;
}) {
  const scope = useDeployment();
  const { resource } = node;
  const selected = selection?.type === 'resource' && selection.id === resource.id;
  const components = node.components.filter((id) => shown.has(id));
  const empty = components.length === 0 && node.children.length === 0;
  return (
    <section
      className={`inf-box inf-depth-${Math.min(depth, 4)}${selected ? ' is-selected' : ''}${empty ? ' is-empty' : ''}`}
      aria-label={resource.name}
      data-item={`resource:${resource.id}`}
      aria-current={selected ? 'true' : undefined}
    >
      <a
        className="inf-head"
        href={selectionHref({ type: 'resource', id: resource.id })}
        data-item-target
      >
        <ResourceIcon kind={resource.kind} size={16} />
        <span className="inf-name" data-item-label>
          {resource.name}
        </span>
        <span className="inf-kind">{resource.kind.replace(/-/g, ' ')}</span>
        {resource.environmentId && (
          <span className="dp-chip">{scope.environmentName(resource.environmentId)}</span>
        )}
      </a>
      {resource.description && empty && <p className="inf-note">{resource.description}</p>}
      {!empty && (
        <div className="inf-body">
          {components.length > 0 && (
            <div className="inf-chips">{components.map((id) => chip(id))}</div>
          )}
          {node.children.length > 0 && (
            <div className="inf-children">
              {node.children.map((child) => (
                <ResourceBox
                  key={child.resource.id}
                  node={child}
                  depth={depth + 1}
                  shown={shown}
                  selection={selection}
                  selectionHref={selectionHref}
                  chip={chip}
                />
              ))}
            </div>
          )}
        </div>
      )}
      {depth === 0 && scope.resourceEnvironment(resource.id) === undefined && (
        <p className="inf-note">Shared by every environment.</p>
      )}
    </section>
  );
}

function ComponentChip({
  id,
  highlight,
  selected,
  href,
}: {
  id: string;
  highlight: Highlight | undefined;
  selected: boolean;
  href: string;
}) {
  const scope = useDeployment();
  const component = scope.model.components.get(id);
  const state =
    highlight === undefined ? '' : highlight.components.has(id) ? ' is-peer' : ' is-dim';
  return (
    <a
      className={`inf-chip dp-s${scope.slotOf(id)}${state}${selected ? ' is-selected' : ''}`}
      title={component?.purpose}
      href={href}
      data-item={`component:${id}`}
      data-item-target
      aria-current={selected ? 'true' : undefined}
    >
      <KindIcon kind={component?.kind ?? 'unknown'} size={15} />
      <span data-item-label>{component?.name ?? id}</span>
    </a>
  );
}
