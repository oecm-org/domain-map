import {
  boundaryOf,
  DEPLOYMENT_HOSTING_LABEL,
  DEPLOYMENT_SITE_LABEL,
  placementLabel,
} from '@domain-map/core';
import { useHref } from '../components/links.tsx';
import { KindIcon, kindInfo } from '../diagram/kinds.tsx';
import { ResourceIcon, SiteBadge } from './icons.tsx';
import type { DeploymentRendererProps, DeploymentSelection } from './renderer.ts';
import { useDeployment } from './scope.ts';
import { NothingSelected } from '../components/Hint.tsx';

type Href = DeploymentRendererProps['selectionHref'];

/** A component, a resource or a call: the same facts beside every deployment view. */
export function DeploymentDetails({
  selection,
  environmentId,
  selectionHref,
}: {
  selection: DeploymentSelection | undefined;
  environmentId: string | undefined;
  selectionHref: Href;
}) {
  return (
    <aside className="dp-details" aria-label="Details">
      {selection === undefined ? (
        <p className="dp-details-empty">
          <NothingSelected>
            Select a component, a resource or a call to see where it runs and what it crosses.
          </NothingSelected>
        </p>
      ) : selection.type === 'component' ? (
        <ComponentDetails
          id={selection.id}
          environmentId={environmentId}
          selectionHref={selectionHref}
        />
      ) : selection.type === 'resource' ? (
        <ResourceDetails
          id={selection.id}
          environmentId={environmentId}
          selectionHref={selectionHref}
        />
      ) : (
        <CallDetails
          id={selection.id}
          environmentId={environmentId}
          selectionHref={selectionHref}
        />
      )}
    </aside>
  );
}

function ComponentDetails({
  id,
  environmentId,
  selectionHref,
}: {
  id: string;
  environmentId: string | undefined;
  selectionHref: Href;
}) {
  const scope = useDeployment();
  const href = useHref();
  const component = scope.model.components.get(id);
  if (!component) return <p className="dp-details-empty">Unknown component.</p>;
  const environment = scope.environment(environmentId);
  const running = environment.running.has(id);
  const technology = [
    component.technology?.language,
    component.technology?.framework,
    component.technology?.product,
  ]
    .filter(Boolean)
    .join(', ');
  const crossings = environment.crossings.filter(
    (item) => item.interaction.sourceId === id || item.interaction.targetId === id,
  );
  const columns =
    scope.environments.length > 0
      ? scope.environments.map((item) => item.id)
      : [undefined as string | undefined];
  return (
    <div className="dp-details-body">
      <header className="dp-details-head">
        <span className="dp-details-icon">
          <KindIcon kind={component.kind} size={22} />
        </span>
        <div>
          <h2>{component.name}</h2>
          <p className="dp-details-meta">
            {kindInfo(component.kind).label}
            {technology ? ` · ${technology}` : ''}
          </p>
        </div>
      </header>
      <p className="dp-details-chips">
        {running ? (
          <>
            <SiteBadge site={scope.site(id, environmentId)} />
            <span className="dp-chip">
              {DEPLOYMENT_HOSTING_LABEL[scope.hosting(id, environmentId)]}
            </span>
          </>
        ) : (
          <span className="dp-chip">
            Not in {scope.environmentName(environment.environment?.id).toLowerCase()}
          </span>
        )}
      </p>
      {component.purpose && <p className="dp-details-purpose">{component.purpose}</p>}
      <section>
        <h3>Where it runs</h3>
        <ul className="dp-details-links">
          {columns.map((column) => {
            const found = scope.environment(column).placements.get(id);
            return (
              <li key={column ?? ''}>
                {found ? (
                  <a
                    href={selectionHref({ type: 'resource', id: found.resource.id })}
                    className="dp-resource-link"
                  >
                    <ResourceIcon kind={found.resource.kind} size={15} /> {placementLabel(found)}
                  </a>
                ) : (
                  <span className="muted">
                    {component.kind === 'external-system' ? 'Outside' : 'No recorded place'}
                  </span>
                )}
                <span className="dp-details-sub">{scope.environmentName(column)}</span>
              </li>
            );
          })}
        </ul>
      </section>
      {crossings.length > 0 && (
        <section>
          <h3>Calls across a boundary</h3>
          <ul className="dp-details-links">
            {crossings.map((item) => {
              const other =
                item.interaction.sourceId === id
                  ? item.interaction.targetId
                  : item.interaction.sourceId;
              return (
                <li key={item.interaction.id}>
                  <a href={selectionHref({ type: 'call', id: item.interaction.id })}>
                    {item.interaction.name ?? item.interaction.id}
                  </a>
                  <span className="dp-details-sub">
                    {item.interaction.sourceId === id ? 'to' : 'from'} {scope.componentName(other)}{' '}
                    · {boundaryOf(item)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <p className="dp-details-actions">
        <a href={href(['component', id])}>Open the component</a>
      </p>
    </div>
  );
}

function ResourceDetails({
  id,
  environmentId,
  selectionHref,
}: {
  id: string;
  environmentId: string | undefined;
  selectionHref: Href;
}) {
  const scope = useDeployment();
  const { model } = scope;
  const item = model.deploymentResources.get(id);
  if (!item) return <p className="dp-details-empty">Unknown resource.</p>;
  const path = scope.resourcePath(id).slice(0, -1);
  const children = (model.childResources.get(id) ?? []).flatMap((child) => {
    const found = model.deploymentResources.get(child);
    return found ? [found] : [];
  });
  const owner = scope.resourceEnvironment(id);
  const deployments = model.deploymentsByResource.get(id) ?? [];
  return (
    <div className="dp-details-body">
      <header className="dp-details-head">
        <span className="dp-details-icon">
          <ResourceIcon kind={item.kind} size={22} />
        </span>
        <div>
          <h2>{item.name}</h2>
          <p className="dp-details-meta">
            {item.kind.replace(/-/g, ' ')}
            {item.provider ? ` · ${item.provider}` : ''}
          </p>
        </div>
      </header>
      <p className="dp-details-chips">
        <SiteBadge site={scope.siteOfResource(id)} />
        <span className="dp-chip">{scope.environmentName(owner)}</span>
      </p>
      {item.description && <p className="dp-details-purpose">{item.description}</p>}
      {path.length > 0 && (
        <section>
          <h3>Inside</h3>
          <p className="dp-resource-path">
            {path.map((parent, index) => (
              <span key={parent.id}>
                {index > 0 && ' › '}
                <a href={selectionHref({ type: 'resource', id: parent.id })}>{parent.name}</a>
              </span>
            ))}
          </p>
        </section>
      )}
      {children.length > 0 && (
        <section>
          <h3>Holds</h3>
          <ul className="dp-details-links">
            {children.map((child) => (
              <li key={child.id}>
                <a
                  href={selectionHref({ type: 'resource', id: child.id })}
                  className="dp-resource-link"
                >
                  <ResourceIcon kind={child.kind} size={15} /> {child.name}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h3>Runs here</h3>
        {deployments.length === 0 ? (
          <p className="muted">None</p>
        ) : (
          <ul className="dp-details-links">
            {deployments.map((deployment) => (
              <li key={deployment.id}>
                <a
                  href={selectionHref({ type: 'component', id: deployment.componentId })}
                  className="dp-resource-link"
                >
                  <KindIcon
                    kind={model.components.get(deployment.componentId)?.kind ?? 'unknown'}
                    size={15}
                  />{' '}
                  {scope.componentName(deployment.componentId)}
                </a>
                <span className="dp-details-sub">
                  {scope.environmentName(deployment.environmentId)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {item.infrastructureIds && item.infrastructureIds.length > 0 && (
        <section>
          <h3>Identifiers</h3>
          <p>
            <code>{item.infrastructureIds.join(', ')}</code>
          </p>
        </section>
      )}
      {environmentId !== undefined && (
        <p className="dp-details-meta">Shown for {scope.environmentName(environmentId)}.</p>
      )}
    </div>
  );
}

function CallDetails({
  id,
  environmentId,
  selectionHref,
}: {
  id: string;
  environmentId: string | undefined;
  selectionHref: Href;
}) {
  const scope = useDeployment();
  const href = useHref();
  const interaction = scope.model.interactions.get(id);
  if (!interaction) return <p className="dp-details-empty">Unknown call.</p>;
  const environment = scope.environment(environmentId);
  const from = scope.site(interaction.sourceId, environmentId);
  const to = scope.site(interaction.targetId, environmentId);
  const end = (componentId: string) => {
    const found = environment.placements.get(componentId);
    const site = scope.site(componentId, environmentId);
    return (
      <li>
        <a
          href={selectionHref({ type: 'component', id: componentId })}
          className="dp-resource-link"
        >
          <KindIcon kind={scope.model.components.get(componentId)?.kind ?? 'unknown'} size={15} />{' '}
          {scope.componentName(componentId)}
        </a>
        <span className="dp-details-sub">
          {DEPLOYMENT_SITE_LABEL[site]}
          {found ? ` · ${placementLabel(found)}` : ''}
        </span>
      </li>
    );
  };
  const only = interaction.environmentIds ?? [];
  return (
    <div className="dp-details-body">
      <header>
        <p className="dp-details-meta">
          Call {from === to ? 'inside one place' : 'across a boundary'}
        </p>
        <h2>{interaction.name ?? interaction.id}</h2>
      </header>
      <p className="dp-details-chips">
        <span className="dp-chip">{interaction.protocol}</span>
        {from !== to && <span className="dp-chip dp-warn">{boundaryOf({ from, to })}</span>}
      </p>
      {interaction.description && <p className="dp-details-purpose">{interaction.description}</p>}
      <section>
        <h3>From and to</h3>
        <ul className="dp-details-links">
          {end(interaction.sourceId)}
          {end(interaction.targetId)}
        </ul>
      </section>
      <section>
        <h3>Environments</h3>
        <p>
          {only.length === 0
            ? 'Every environment'
            : only.map((item) => scope.environmentName(item)).join(', ')}
        </p>
      </section>
      <p className="dp-details-actions">
        <a href={href(['pair', interaction.sourceId, interaction.targetId])}>
          Everything between the two
        </a>
      </p>
    </div>
  );
}
