import { componentLogs, type DatasetModel } from '@domain-map/core';
import type { LogName } from '@domain-map/schema';
import { useModel } from '../app/dataset.tsx';
import { useFilterContext } from '../app/filters.ts';
import { ComponentLink, ExternalLink } from '../components/links.tsx';

/**
 * Where a component's logs can be read (ADR 0021): each log source it writes to, with its names
 * in the environment chosen, the filter for the component's own lines and who else writes there.
 * The log tool opens only when clicked; nothing is queried.
 */
export default function ComponentLogs({ id }: { id: string }) {
  const { model } = useModel();
  const environmentId = useFilterContext().filter.environmentId;
  const logs = componentLogs(model, id, environmentId);
  return (
    <section className="card" aria-labelledby="logs-title">
      <h2 id="logs-title">Logs</h2>
      {logs.length === 0 ? (
        <p className="empty">
          {environmentId && model.logSourcesByComponent.has(id)
            ? `No log source recorded in ${model.environments.get(environmentId)?.name ?? environmentId}.`
            : 'No log source recorded.'}
        </p>
      ) : (
        <ul className="log-sources">
          {logs.map(({ source, names, filter, sharedWith }) => (
            <li key={source.id}>
              <span className="muted">
                {source.system} {source.kind}
              </span>
              <ul>
                {names.map((name) => (
                  <li key={name.name}>
                    <code>{name.name}</code> <span className="muted">{whereLogs(model, name)}</span>
                    {name.url && (
                      <>
                        {' '}
                        <ExternalLink url={name.url}>open</ExternalLink>
                      </>
                    )}
                  </li>
                ))}
              </ul>
              {filter && (
                <p>
                  Its lines: <code>{filter}</code>
                </p>
              )}
              {sharedWith.length > 0 && (
                <p className="muted">
                  Shared with{' '}
                  {sharedWith.map((other, index) => (
                    <span key={other}>
                      {index > 0 && ', '}
                      <ComponentLink id={other} />
                    </span>
                  ))}
                </p>
              )}
              {source.description && <p className="prose">{source.description}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Where a log source has a name: every environment, some, or all but some. */
function whereLogs(model: DatasetModel, name: LogName): string {
  const names = (ids: readonly string[]) =>
    ids.map((id) => model.environments.get(id)?.name ?? id).join(', ');
  if (name.environmentIds?.length) return `in ${names(name.environmentIds)}`;
  if (name.exceptEnvironmentIds?.length)
    return `everywhere but ${names(name.exceptEnvironmentIds)}`;
  return 'in every environment';
}
