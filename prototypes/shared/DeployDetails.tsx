import type { ReactNode } from 'react';
import { model } from './data.ts';
import {
  boundaryOf,
  environments,
  placementLabel,
  resource,
  resourceEnvironment,
  resourcePath,
  siteOf,
  siteOfResource,
  SITE_LABEL,
  type Site,
} from './deployment.ts';
import { Details } from './Details.tsx';
import './deployment.css';
import './details.css';
import { KindIcon } from './kinds.tsx';

export type DeploySelection =
  | { type: 'component'; id: string }
  | { type: 'resource'; id: string }
  | { type: 'crossing'; id: string };

const RESOURCE_ICONS: Record<string, ReactNode> = {
  'cloud-account': <path d="M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.4 1.6A3.3 3.3 0 0 0 7 18Z" />,
  region: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M4 12h16M12 4c2.5 2.6 2.5 13.4 0 16M12 4c-2.5 2.6-2.5 13.4 0 16" />
    </>
  ),
  network: (
    <>
      <circle cx="12" cy="5.5" r="2" />
      <circle cx="5.5" cy="18" r="2" />
      <circle cx="18.5" cy="18" r="2" />
      <path d="M12 7.5v4M12 11.5l-5 4.8M12 11.5l5 4.8" />
    </>
  ),
  cluster: (
    <>
      <path d="M12 3 20 7.5v9L12 21l-8-4.5v-9Z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  namespace: <rect x="4" y="5" width="16" height="14" rx="2" strokeDasharray="3 2.5" />,
  bucket: (
    <path d="M5 7h14l-1.6 11.2a2 2 0 0 1-2 1.8H8.6a2 2 0 0 1-2-1.8ZM4.5 7c0-1.4 3.4-2.5 7.5-2.5s7.5 1.1 7.5 2.5" />
  ),
  'managed-gateway': <path d="M4.5 20V11a7.5 7.5 0 0 1 15 0v9M9.5 20v-5.5h5V20" />,
  function: <path d="M8 20l4.2-9M7 5h2.5l6.5 15" />,
  'managed-database': (
    <>
      <ellipse cx="12" cy="6" rx="7" ry="2.5" />
      <path d="M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5" />
    </>
  ),
  'managed-queue': <path d="M4 8h16M4 12h16M4 16h10" />,
  datacenter: <path d="M4 20V8l8-4 8 4v12M9 20v-5h6v5M8 10h.01M12 10h.01M16 10h.01" />,
  vm: (
    <>
      <rect x="4" y="5" width="16" height="11" rx="1.5" />
      <path d="M9 20h6M12 16v4" />
    </>
  ),
  host: (
    <>
      <rect x="4" y="4.5" width="16" height="6" rx="1.5" />
      <rect x="4" y="13.5" width="16" height="6" rx="1.5" />
      <path d="M8 7.5h.01M8 16.5h.01" />
    </>
  ),
};

export function ResourceIcon({ kind, size = 18 }: { kind: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="resource-icon"
    >
      {RESOURCE_ICONS[kind] ?? RESOURCE_ICONS['host']}
    </svg>
  );
}

/** The environment switch every deployment prototype shows in its top bar. */
export function EnvironmentSwitch({
  value,
  onChange,
}: {
  value: string;
  onChange(id: string): void;
}) {
  return (
    <nav className="segmented" aria-label="Environment">
      {environments.map((environment) => (
        <button
          key={environment.id}
          type="button"
          aria-pressed={environment.id === value}
          onClick={() => onChange(environment.id)}
        >
          {environment.name}
        </button>
      ))}
    </nav>
  );
}

export function SiteBadge({ site }: { site: Site }) {
  return <span className={`site-badge site-${site}`}>{SITE_LABEL[site]}</span>;
}

/** Component, resource or crossing: the same facts in every deployment prototype. */
export function DeployDetails({
  selection,
  environmentId,
  onSelect,
}: {
  selection: DeploySelection | undefined;
  environmentId: string;
  onSelect(selection: DeploySelection): void;
}) {
  if (selection?.type === 'component')
    return (
      <Details
        selection={{ type: 'component', id: selection.id }}
        onSelect={(next) => next.type === 'component' && onSelect(next)}
      />
    );
  return (
    <aside className="details" aria-label="Details">
      {selection === undefined ? (
        <p className="details-empty">
          Select a component, a resource or a call to see where it runs and what it crosses.
        </p>
      ) : selection.type === 'resource' ? (
        <ResourceDetails id={selection.id} environmentId={environmentId} onSelect={onSelect} />
      ) : (
        <CrossingDetails id={selection.id} environmentId={environmentId} onSelect={onSelect} />
      )}
    </aside>
  );
}

function ResourceDetails({
  id,
  environmentId,
  onSelect,
}: {
  id: string;
  environmentId: string;
  onSelect(selection: DeploySelection): void;
}) {
  const item = resource(id);
  if (!item) return <p className="details-empty">Unknown resource.</p>;
  const path = resourcePath(id).slice(0, -1);
  const children = [...model.deploymentResources.values()].filter((child) => child.parentId === id);
  const owner = resourceEnvironment(id);
  const deployments = [...model.deploymentsByComponent.entries()].flatMap(([componentId, list]) =>
    list
      .filter((deployment) => deployment.resourceId === id)
      .map((deployment) => ({
        componentId,
        environment: deployment.environmentId
          ? (model.environments.get(deployment.environmentId)?.name ?? deployment.environmentId)
          : 'Every environment',
      })),
  );
  return (
    <div className="details-body">
      <header className="details-head">
        <span className="details-icon">
          <ResourceIcon kind={item.kind} size={22} />
        </span>
        <div>
          <h2>{item.name}</h2>
          <p className="details-meta">
            {item.kind.replace(/-/g, ' ')}
            {item.provider ? ` · ${item.provider}` : ''}
          </p>
        </div>
      </header>
      <p className="details-chips">
        <SiteBadge site={siteOfResource(id)} />
        <span className="chip">
          {owner ? (model.environments.get(owner)?.name ?? owner) : 'Every environment'}
        </span>
      </p>
      {item.description && <p className="details-purpose">{item.description}</p>}
      {path.length > 0 && (
        <section>
          <h3>Inside</h3>
          <p className="resource-path">
            {path.map((parent, index) => (
              <span key={parent.id}>
                {index > 0 && ' › '}
                <button
                  type="button"
                  className="details-link"
                  onClick={() => onSelect({ type: 'resource', id: parent.id })}
                >
                  {parent.name}
                </button>
              </span>
            ))}
          </p>
        </section>
      )}
      {children.length > 0 && (
        <section>
          <h3>Holds</h3>
          <ul className="details-links">
            {children.map((child) => (
              <li key={child.id}>
                <button
                  type="button"
                  className="details-link resource-link"
                  onClick={() => onSelect({ type: 'resource', id: child.id })}
                >
                  <ResourceIcon kind={child.kind} size={15} /> {child.name}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h3>Runs here</h3>
        {deployments.length === 0 ? (
          <p className="details-empty-inline">Nothing is deployed to it directly.</p>
        ) : (
          <ul className="details-links">
            {deployments.map((item) => (
              <li key={`${item.componentId}-${item.environment}`}>
                <button
                  type="button"
                  className="details-link resource-link"
                  onClick={() => onSelect({ type: 'component', id: item.componentId })}
                >
                  <KindIcon
                    kind={model.components.get(item.componentId)?.kind ?? 'unknown'}
                    size={15}
                  />{' '}
                  {model.components.get(item.componentId)?.name ?? item.componentId}
                </button>
                <span className="details-sub">{item.environment}</span>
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
      <p className="details-meta">Shown for {model.environments.get(environmentId)?.name}.</p>
    </div>
  );
}

function CrossingDetails({
  id,
  environmentId,
  onSelect,
}: {
  id: string;
  environmentId: string;
  onSelect(selection: DeploySelection): void;
}) {
  const interaction = model.interactions.get(id);
  if (!interaction) return <p className="details-empty">Unknown call.</p>;
  const from = siteOf(interaction.sourceId, environmentId);
  const to = siteOf(interaction.targetId, environmentId);
  const end = (componentId: string, site: Site) => {
    const found = model.components.get(componentId);
    return (
      <li>
        <button
          type="button"
          className="details-link resource-link"
          onClick={() => onSelect({ type: 'component', id: componentId })}
        >
          <KindIcon kind={found?.kind ?? 'unknown'} size={15} /> {found?.name ?? componentId}
        </button>
        <span className="details-sub">
          {SITE_LABEL[site]}
          {(() => {
            const deployments = model.deploymentsByComponent.get(componentId) ?? [];
            const here = deployments.find((item) => item.environmentId === environmentId);
            const target = resource(here?.resourceId);
            return target
              ? ` · ${placementLabel({ resource: target, path: resourcePath(target.id) })}`
              : '';
          })()}
        </span>
      </li>
    );
  };
  const only = interaction.environmentIds ?? [];
  return (
    <div className="details-body">
      <header>
        <p className="details-meta">
          Call {from === to ? 'inside one place' : 'across a boundary'}
        </p>
        <h2>{interaction.name ?? interaction.id}</h2>
      </header>
      <p className="details-chips">
        <span className="chip">{interaction.protocol}</span>
        {from !== to && <span className="chip warn">{boundaryOf({ from, to })}</span>}
      </p>
      {interaction.description && <p className="details-purpose">{interaction.description}</p>}
      <section>
        <h3>From and to</h3>
        <ul className="details-links">
          {end(interaction.sourceId, from)}
          {end(interaction.targetId, to)}
        </ul>
      </section>
      <section>
        <h3>Environments</h3>
        <p>
          {only.length === 0
            ? 'Every environment'
            : only.map((item) => model.environments.get(item)?.name ?? item).join(', ')}
        </p>
      </section>
    </div>
  );
}
