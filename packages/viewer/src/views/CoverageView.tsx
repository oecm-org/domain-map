import { COVERAGE_LEVELS, sourceAgeInDays, type Coverage } from '@domain-map/core';
import { useModel } from '../app/dataset.tsx';
import { buildHash, useRoute } from '../app/router.ts';
import { COVERAGE_TEXT } from '../components/CoverageBadge.tsx';
import { ObjectLink } from '../components/ObjectLink.tsx';
import { ageText, sourceLabel } from '../components/Sources.tsx';

/** How well each component is known, what is still missing, and the sources the dataset rests on. */
export function CoverageView() {
  const { model } = useModel();
  const route = useRoute();
  const now = new Date();
  const info = model.dataset.dataset;
  const components = [...model.components.values()];
  const at = (level: Coverage | undefined) =>
    components.filter((component) => component.coverage === level);
  const notStated = at(undefined);
  const sources = model.dataset.sources ?? [];

  return (
    <section aria-labelledby="coverage-title">
      <header className="view-header">
        <h1 id="coverage-title">Coverage</h1>
        <p className="lead">
          How well each component is known: covered when its own code or configuration was analyzed,
          partially covered when it is described from indirect sources, uncovered when it is known
          to exist but nothing specific enough is known yet. Interactions, data stores and contracts
          take their coverage from their components. The dataset describes what is known; it is not
          a guaranteed complete inventory.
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

      <section className="card" aria-labelledby="coverage-summary-title">
        <h2 id="coverage-summary-title">Components by coverage</h2>
        <ul>
          {COVERAGE_LEVELS.map((level) => (
            <li key={level}>
              <a href={buildHash([], route.params, { coverage: level })}>
                {at(level).length} {COVERAGE_TEXT[level].label}
              </a>
              <span className="muted"> {COVERAGE_TEXT[level].title.toLowerCase()}</span>
            </li>
          ))}
          {notStated.length > 0 && (
            <li>
              {notStated.length} without a stated coverage
              <span className="muted"> the dataset does not say how well they are known</span>
            </li>
          )}
        </ul>
      </section>

      <div className="detail-grid">
        {(['uncovered', 'partial'] as const).map((level) => (
          <section key={level} className="card" aria-labelledby={`coverage-${level}-title`}>
            <h2 id={`coverage-${level}-title`}>{capitalize(COVERAGE_TEXT[level].label)}</h2>
            {at(level).length === 0 ? (
              <p className="empty">No component is {COVERAGE_TEXT[level].label}.</p>
            ) : (
              <ul>
                {at(level).map((component) => (
                  <li key={component.id}>
                    <ObjectLink id={component.id} />
                    {component.coverageNote && (
                      <span className="muted"> {component.coverageNote}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      {notStated.length > 0 && (
        <section className="card" aria-labelledby="coverage-unstated-title">
          <h2 id="coverage-unstated-title">Without a stated coverage</h2>
          <p>
            {notStated.map((component, index) => (
              <span key={component.id}>
                {index > 0 && ', '}
                <ObjectLink id={component.id} />
              </span>
            ))}
          </p>
        </section>
      )}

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
                <th scope="col">Commit</th>
                <th scope="col">Read</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((source) => {
                const age = sourceAgeInDays(source, now);
                return (
                  <tr key={source.id}>
                    <td>
                      {sourceLabel(model, source)}
                      {source.description && source.repositoryId && (
                        <div className="muted">{source.description}</div>
                      )}
                    </td>
                    <td>{source.kind}</td>
                    <td>{source.commit ? <code>{source.commit}</code> : ''}</td>
                    <td>
                      {source.capturedAt ?? ''}
                      {age !== undefined && <div className="muted">{ageText(age)}</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </section>
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
