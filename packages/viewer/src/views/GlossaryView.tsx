import { useEffect } from 'react';
import { useModel } from '../app/dataset.tsx';
import { useRoute } from '../app/router.ts';
import { ObjectLink } from '../components/ObjectLink.tsx';

/** The business vocabulary of the dataset. */
export function GlossaryView() {
  const { model } = useModel();
  const route = useRoute();
  const selected = route.params.get('term');
  const terms = [...model.glossary.values()].sort((a, b) => a.term.localeCompare(b.term));

  useEffect(() => {
    if (selected) document.getElementById(`term-${selected}`)?.scrollIntoView({ block: 'center' });
  }, [selected]);

  return (
    <section aria-labelledby="glossary-title">
      <header className="view-header">
        <h1 id="glossary-title">Glossary</h1>
        <p className="lead">The business terms used in this system.</p>
      </header>
      {terms.length === 0 ? (
        <p className="empty">This dataset has no glossary.</p>
      ) : (
        <dl className="glossary">
          {terms.map((term) => (
            <div
              key={term.id}
              id={`term-${term.id}`}
              className={term.id === selected ? 'card highlight' : 'card'}
            >
              <dt>{term.term}</dt>
              <dd>
                <p>{term.definition}</p>
                {term.synonyms?.length ? (
                  <p className="muted">Also called: {term.synonyms.join(', ')}</p>
                ) : null}
                {term.relatedIds?.length ? (
                  <p>
                    Related:{' '}
                    {term.relatedIds.map((id) => (
                      <span key={id} className="item">
                        <ObjectLink id={id} />
                      </span>
                    ))}
                  </p>
                ) : null}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
