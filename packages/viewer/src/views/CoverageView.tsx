import { evidenceStatus, type EvidenceStatus } from '@domain-map/core';
import { useModel } from '../app/dataset.tsx';
import { ObjectLink } from '../components/ObjectLink.tsx';

/** What the dataset covers, how its facts are known, and where they are uncertain. */
export function CoverageView() {
  const { model } = useModel();
  const now = new Date();
  const info = model.dataset.dataset;
  const statuses = (ids: Iterable<string>) =>
    [...ids].map((id) => ({ id, status: evidenceStatus(model, id, now) }));
  const components = statuses(model.components.keys());
  const interactions = statuses(model.interactions.keys());
  const all = [...components, ...interactions];
  const withEvidence = (items: { status: EvidenceStatus }[]) =>
    items.filter((item) => item.status.evidence.length > 0).length;
  const byBasis = new Map<string, number>();
  for (const { status } of all) {
    const key = status.strongestBasis ?? 'no evidence';
    byBasis.set(key, (byBasis.get(key) ?? 0) + 1);
  }
  const outdated = all.filter((item) => item.status.outdated);
  const unresolved = components.filter((item) => item.status.unresolved);
  const contradictions = model.dataset.contradictions ?? [];
  const runs = model.dataset.discoveryRuns ?? [];
  const sources = model.dataset.sources ?? [];

  return (
    <section aria-labelledby="coverage-title">
      <header className="view-header">
        <h1 id="coverage-title">Coverage and evidence</h1>
        <p className="lead">
          This dataset describes the interactions that are known. It is not a guaranteed complete
          inventory.
        </p>
        <p className="muted">
          {[
            info.revision && `Revision ${info.revision}`,
            info.generatedAt && `generated ${info.generatedAt}`,
            info.generator && `by ${info.generator.name}`,
          ]
            .filter(Boolean)
            .join(', ')}
        </p>
      </header>

      <div className="detail-grid">
        <section className="card" aria-labelledby="evidence-summary-title">
          <h2 id="evidence-summary-title">How facts are known</h2>
          <p>
            {withEvidence(components)} of {components.length} components and{' '}
            {withEvidence(interactions)} of {interactions.length} interactions have evidence.
          </p>
          <ul>
            {[...byBasis].map(([basis, count]) => (
              <li key={basis}>
                {basis}: {count}
              </li>
            ))}
          </ul>
        </section>

        <section className="card" aria-labelledby="unresolved-title">
          <h2 id="unresolved-title">Unresolved</h2>
          {unresolved.length === 0 ? (
            <p className="empty">Nothing is marked as unresolved.</p>
          ) : (
            <ul>
              {unresolved.map(({ id }) => (
                <li key={id}>
                  <ObjectLink id={id} />
                  <span className="muted"> {model.components.get(id)?.resolutionHint}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="outdated-title">
          <h2 id="outdated-title">Outdated</h2>
          {outdated.length === 0 ? (
            <p className="empty">No evidence is older than {info.staleAfterDays ?? 180} days.</p>
          ) : (
            <ul>
              {outdated.map(({ id, status }) => (
                <li key={id}>
                  <ObjectLink id={id} />
                  <span className="muted"> last confirmed {status.lastObservedAt}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="contradictions-title">
          <h2 id="contradictions-title">Contradictions</h2>
          {contradictions.length === 0 ? (
            <p className="empty">No sources disagree.</p>
          ) : (
            <ul>
              {contradictions.map((contradiction) => (
                <li key={contradiction.id}>
                  <ObjectLink id={contradiction.subjectId} /> <code>{contradiction.field}</code>:{' '}
                  {contradiction.claims.map((claim) => JSON.stringify(claim.value)).join(' or ')}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card" aria-labelledby="runs-title">
        <h2 id="runs-title">Discovery</h2>
        {runs.length === 0 ? (
          <p className="empty">The dataset does not say how it was collected.</p>
        ) : (
          runs.map((run) => (
            <div key={run.id}>
              <h3>
                {run.method}
                {run.tool
                  ? ` with ${run.tool.name}${run.tool.version ? ` ${run.tool.version}` : ''}`
                  : ''}
                {run.startedAt
                  ? `, ${run.startedAt}${run.completedAt ? ` to ${run.completedAt}` : ''}`
                  : ''}
              </h3>
              {run.notes && <p>{run.notes}</p>}
              {run.analyzedIds?.length ? (
                <p>
                  Analyzed:{' '}
                  {run.analyzedIds.map((id) => (
                    <span key={id} className="item">
                      <ObjectLink id={id} />
                    </span>
                  ))}
                </p>
              ) : null}
              {run.excludedIds?.length ? (
                <p>
                  Not analyzed:{' '}
                  {run.excludedIds.map((id) => (
                    <span key={id} className="item">
                      <ObjectLink id={id} />
                    </span>
                  ))}
                </p>
              ) : null}
            </div>
          ))
        )}
      </section>

      <section className="card" aria-labelledby="sources-title">
        <h2 id="sources-title">Sources</h2>
        {sources.length === 0 ? (
          <p className="empty">No sources are listed.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">Source</th>
                <th scope="col">Kind</th>
                <th scope="col">Where</th>
                <th scope="col">When</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((source) => (
                <tr key={source.id}>
                  <td>
                    <code>{source.id}</code>
                    {source.description && <div className="muted">{source.description}</div>}
                  </td>
                  <td>{source.kind}</td>
                  <td>
                    {source.repositoryId && <ObjectLink id={source.repositoryId} />}
                    {source.commit && (
                      <span>
                        {' '}
                        @ <code>{source.commit}</code>
                      </span>
                    )}
                    {source.path && (
                      <span>
                        {' '}
                        <code>{source.path}</code>
                      </span>
                    )}
                    {source.version && <span> version {source.version}</span>}
                  </td>
                  <td>{source.capturedAt ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </section>
  );
}
