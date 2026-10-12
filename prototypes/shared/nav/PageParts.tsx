import { entityStructures, inspectDocument } from '@domain-map/core';
import type { ReactNode } from 'react';
import { model } from '../data.ts';
import { KindIcon } from '../kinds.tsx';
import { href } from './route.ts';
import { FORMATS, page as findPage, pageOf, related, type Page } from './site.ts';
import { linkedViews, pendingRound } from './views.ts';

const PAGE_ICONS: Record<string, ReactNode> = {
  home: <path d="M4 11.5 12 4.5l8 7M6.5 9.5V20h11V9.5" />,
  architecture: (
    <>
      <rect x="3.5" y="4" width="7" height="6" rx="1.5" />
      <rect x="13.5" y="14" width="7" height="6" rx="1.5" />
      <path d="M7 10v4.5a1.5 1.5 0 0 0 1.5 1.5h5M17 14V8.5A1.5 1.5 0 0 0 15.5 7h-5" />
    </>
  ),
  flows: (
    <>
      <circle cx="5.5" cy="6" r="2" />
      <circle cx="18.5" cy="18" r="2" />
      <path d="M7.5 6h7a3 3 0 0 1 0 6h-5a3 3 0 0 0 0 6h7" />
    </>
  ),
  flow: (
    <>
      <circle cx="5.5" cy="6" r="2" />
      <circle cx="18.5" cy="18" r="2" />
      <path d="M7.5 6h7a3 3 0 0 1 0 6h-5a3 3 0 0 0 0 6h7" />
    </>
  ),
  data: (
    <>
      <rect x="4" y="4.5" width="16" height="15" rx="2" />
      <path d="M4 9.5h16M4 14.5h16M10 9.5v10" />
    </>
  ),
  entity: (
    <>
      <rect x="4" y="4.5" width="16" height="15" rx="2" />
      <path d="M4 9.5h16M4 14.5h16M10 9.5v10" />
    </>
  ),
  contracts: (
    <>
      <path d="M7 3.5h7.5L19 8v12.5H7z" />
      <path d="M14.5 3.5V8H19M10 12h6M10 16h6" />
    </>
  ),
  contract: (
    <>
      <path d="M7 3.5h7.5L19 8v12.5H7z" />
      <path d="M14.5 3.5V8H19M10 12h6M10 16h6" />
    </>
  ),
  deployment: (
    <>
      <rect x="3.5" y="4" width="17" height="6.5" rx="1.5" />
      <rect x="3.5" y="13.5" width="17" height="6.5" rx="1.5" />
      <path d="M7 7.25h.01M7 16.75h.01" />
    </>
  ),
  resource: (
    <>
      <rect x="3.5" y="4" width="17" height="6.5" rx="1.5" />
      <rect x="3.5" y="13.5" width="17" height="6.5" rx="1.5" />
      <path d="M7 7.25h.01M7 16.75h.01" />
    </>
  ),
  domain: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" strokeDasharray="3 2.2" />
      <rect x="7.5" y="8" width="9" height="8" rx="1.5" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="m15 15 5 5" />
    </>
  ),
};

/** The icon of a page: the component kind, or what kind of page it is. */
export function PageIcon({ page, size = 16 }: { page: Page; size?: number }) {
  if (page.kind === 'component' || page.kind === 'store')
    return <KindIcon kind={page.icon} size={size} />;
  return <LineIcon name={page.icon} size={size} />;
}

export function LineIcon({ name, size = 16 }: { name: string; size?: number }) {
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
      className="kind-icon"
    >
      {PAGE_ICONS[name] ?? PAGE_ICONS['domain']}
    </svg>
  );
}

/** A page's icon, title and a note, for links and rows. */
export function PageLabel({ pageKey, note }: { pageKey: string; note?: string | undefined }) {
  const target = findPage(pageKey);
  if (!target) return null;
  return (
    <>
      <span className={`page-link-icon s${target.slot}`}>
        <PageIcon page={target} size={15} />
      </span>
      <span className="page-link-title">{target.title}</span>
      {note && <span className="page-link-note">{note}</span>}
    </>
  );
}

/** A link to a page, with its icon and domain color. */
export function PageLink({
  pageKey,
  note,
  view,
  className = 'page-link',
}: {
  pageKey: string;
  note?: string | undefined;
  view?: string;
  className?: string;
}) {
  if (!findPage(pageKey)) return null;
  return (
    <a className={className} href={href(pageKey, view)}>
      <PageLabel pageKey={pageKey} note={note} />
    </a>
  );
}

/** The related pages, grouped. */
export function RelatedGroups({
  pageKey,
  headingLevel = 3,
  className = 'related',
  idPrefix,
}: {
  pageKey: string;
  headingLevel?: 2 | 3;
  className?: string;
  /** Gives every group an anchor, for a table of contents. */
  idPrefix?: string;
}) {
  const groups = related(pageKey);
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  if (groups.length === 0) return null;
  return (
    <div className={className}>
      {groups.map((group) => (
        <section key={group.title} id={idPrefix ? `${idPrefix}${slug(group.title)}` : undefined}>
          <Heading>
            {group.title} <span className="muted">{group.links.length}</span>
          </Heading>
          <ul>
            {group.links.map((link) => (
              <li key={link.key}>
                <PageLink pageKey={link.key} note={link.note} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

/** The views that open as their own page, with a link when one is known. */
export function LinkedViews({ page }: { page: Page }) {
  const views = linkedViews(page);
  if (views.length === 0) return null;
  return (
    <p className="linked-views">
      <span className="muted">Also as its own page:</span>
      {views.map((view) =>
        view.url ? (
          <a key={view.name} href={view.url} target="_blank" rel="noreferrer" title={view.note}>
            {view.label} ↗
          </a>
        ) : (
          <span key={view.name} className="muted" title={`${view.note}; not published yet`}>
            {view.label}
          </span>
        ),
      )}
    </p>
  );
}

/** Children of a section or a group, as cards. */
export function SectionIndex({ page }: { page: Page }) {
  return (
    <ul className="section-index">
      {page.children.map((key) => {
        const child = pageOf(key);
        return (
          <li key={key}>
            <a className={`section-card s${child.slot}`} href={href(key)}>
              <span className="section-card-head">
                <PageIcon page={child} size={18} />
                <strong>{child.title}</strong>
              </span>
              <span className="muted">{child.label}</span>
              {child.summary && <span className="section-card-text">{child.summary}</span>}
              {child.children.length > 0 && (
                <span className="muted">{child.children.length} inside</span>
              )}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Where a view is not chosen yet: a plain stand-in that shows the facts such a view will
 * draw, so the links around it can be tried.
 */
export function Placeholder({ page }: { page: Page }) {
  const pending = pendingRound(page);
  return (
    <div className="placeholder">
      {pending && (
        <p className="placeholder-note">
          <strong>Stand-in.</strong> The {pending.what} is chosen in {pending.round}; here are the
          facts it will show.
        </p>
      )}
      <LinkedViews page={page} />
      <PlaceholderFacts page={page} />
    </div>
  );
}

function PlaceholderFacts({ page }: { page: Page }) {
  switch (page.kind) {
    case 'section':
    case 'home':
      return <SectionIndex page={page} />;
    case 'store': {
      const store = model.dataStores.get(page.id);
      if (!store) return null;
      return (
        <>
          <dl className="facts">
            <dt>Engine</dt>
            <dd>
              {store.engine}
              {store.engineVersion && ` ${store.engineVersion}`}
            </dd>
            <dt>Snapshots</dt>
            <dd>
              {(store.snapshots ?? [])
                .map(
                  (snapshot) =>
                    `${snapshot.origin}${snapshot.environmentId ? ` (${model.environments.get(snapshot.environmentId)?.name ?? snapshot.environmentId})` : ''}`,
                )
                .join(', ') || 'none'}
            </dd>
          </dl>
          <SectionIndex page={page} />
        </>
      );
    }
    case 'entity': {
      const structures = entityStructures(model, page.id);
      const latest = structures.at(-1);
      if (!latest) return <p className="muted">No snapshot describes this table.</p>;
      return (
        <>
          <p className="muted">
            From the {latest.snapshot.origin} snapshot
            {latest.snapshot.capturedAt && ` of ${latest.snapshot.capturedAt.slice(0, 10)}`}
            {structures.length > 1 && `, one of ${structures.length}`}.
          </p>
          <table className="facts-table">
            <thead>
              <tr>
                <th>Field</th>
                <th>Type</th>
                <th>Null</th>
              </tr>
            </thead>
            <tbody>
              {(latest.structure.fields ?? []).map((field) => (
                <tr key={field.name}>
                  <td>
                    <code>{field.name}</code>
                    {(latest.structure.keys ?? []).some(
                      (key) => key.kind === 'primary' && key.fields.includes(field.name),
                    ) && <span className="chip">key</span>}
                  </td>
                  <td>
                    <code>{field.type}</code>
                  </td>
                  <td>{field.nullable ? 'yes' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      );
    }
    case 'contract':
      return <ContractFacts id={page.id} />;
    case 'resource': {
      const resource = model.deploymentResources.get(page.id);
      if (!resource) return null;
      return (
        <dl className="facts">
          <dt>Kind</dt>
          <dd>{resource.kind}</dd>
          {resource.provider && (
            <>
              <dt>Operated by</dt>
              <dd>{resource.provider}</dd>
            </>
          )}
          {resource.environmentId && (
            <>
              <dt>Environment</dt>
              <dd>{model.environments.get(resource.environmentId)?.name}</dd>
            </>
          )}
          {resource.infrastructureIds && resource.infrastructureIds.length > 0 && (
            <>
              <dt>Infrastructure IDs</dt>
              <dd>
                {resource.infrastructureIds.map((id) => (
                  <code key={id}>{id} </code>
                ))}
              </dd>
            </>
          )}
          <dt>Inside it</dt>
          <dd>
            {page.children.length} resources,{' '}
            {(model.deploymentsByResource.get(page.id) ?? []).length} deployments
          </dd>
        </dl>
      );
    }
    default:
      return null;
  }
}

interface Operation {
  method: string;
  path: string;
  id?: string;
  summary?: string;
}

function ContractFacts({ id }: { id: string }) {
  const document = model.documents.get(id);
  if (!document) return null;
  const inspected = inspectDocument(document);
  const value = inspected.value as Record<string, unknown> | undefined;
  const operations: Operation[] = [];
  if (document.format === 'openapi' && value?.['paths']) {
    for (const [path, item] of Object.entries(value['paths'] as Record<string, unknown>)) {
      for (const [method, operation] of Object.entries(item as Record<string, unknown>)) {
        const fields = operation as { operationId?: string; summary?: string };
        if (typeof fields !== 'object') continue;
        operations.push({
          method: method.toUpperCase(),
          path,
          ...(fields.operationId ? { id: fields.operationId } : {}),
          ...(fields.summary ? { summary: fields.summary } : {}),
        });
      }
    }
  } else if (document.format === 'asyncapi' && value?.['operations']) {
    for (const [key, operation] of Object.entries(value['operations'] as Record<string, unknown>)) {
      const fields = operation as {
        action?: string;
        summary?: string;
        channel?: { $ref?: string };
      };
      operations.push({
        method: (fields.action ?? 'use').toUpperCase(),
        path: fields.channel?.$ref?.split('/').at(-1) ?? '',
        id: key,
        ...(fields.summary ? { summary: fields.summary } : {}),
      });
    }
  }
  const info = value?.['info'] as { description?: string } | undefined;
  return (
    <>
      <dl className="facts">
        <dt>Format</dt>
        <dd>
          {FORMATS[document.format] ?? document.format}
          {document.formatVersion && ` ${document.formatVersion}`}
        </dd>
        {document.documentVersion && (
          <>
            <dt>Version</dt>
            <dd>{document.documentVersion}</dd>
          </>
        )}
      </dl>
      {info?.description && <p>{info.description}</p>}
      {operations.length > 0 ? (
        <table className="facts-table">
          <thead>
            <tr>
              <th>{document.format === 'asyncapi' ? 'Action' : 'Method'}</th>
              <th>{document.format === 'asyncapi' ? 'Channel' : 'Path'}</th>
              <th>Operation</th>
            </tr>
          </thead>
          <tbody>
            {operations.map((operation) => (
              <tr key={`${operation.method} ${operation.path} ${operation.id}`}>
                <td>
                  <span className="chip">{operation.method}</span>
                </td>
                <td>
                  <code>{operation.path}</code>
                </td>
                <td>
                  {operation.id && <code>{operation.id}</code>}
                  {operation.summary && <div className="muted">{operation.summary}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <pre className="facts-source">{document.content.split('\n').slice(0, 24).join('\n')}</pre>
      )}
    </>
  );
}
