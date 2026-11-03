import {
  flashcardRows,
  GLOSSARY_LEVELS,
  GLOSSARY_SCOPES,
  glossaryTopics,
  quizRows,
  termReach,
  toCsv,
  type GlossaryGrade,
  type TermReach,
} from '@domain-map/core';
import type { GlossaryTerm } from '@domain-map/schema';
import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useModel } from '../app/dataset.tsx';
import { navigate, routeHash, useRoute } from '../app/router.ts';
import { ObjectLink } from '../components/ObjectLink.tsx';

const LearningApps = lazy(() => import('../integrations/LearningApps.tsx'));

const LEVEL_ORDER = new Map(GLOSSARY_LEVELS.map((grade, index) => [grade.id, index]));

/**
 * The business vocabulary of the dataset, to read and to learn: filtered by words, topic, who
 * uses a term with its meaning, how much it takes to know it and what it concerns, and sorted by
 * name or from basic to expert. The filter stays in the address, and the terms shown download as
 * a flashcard sheet or a quiz sheet, or go to the learning apps listed next to the viewer.
 */
export function GlossaryView() {
  const { model } = useModel();
  const route = useRoute();
  const params = route.params;
  const selected = params.get('term');
  const query = params.get('q') ?? '';
  const topics = (params.get('topic') ?? '').split(',').filter(Boolean);
  const scope = params.get('scope') ?? '';
  const level = params.get('level') ?? '';
  const of = params.get('of') ?? '';
  const byLevel = params.get('sort') === 'level';
  const set = (extra: Record<string, string | undefined>) =>
    navigate(routeHash(route, { term: undefined, ...extra }), { replace: true });

  const all = useMemo(
    () => [...model.glossary.values()].sort((a, b) => a.term.localeCompare(b.term)),
    [model],
  );
  const reaches = useMemo(
    () => new Map(all.map((term) => [term.id, termReach(model, term)])),
    [model, all],
  );
  const topicCounts = useMemo(() => glossaryTopics(all), [all]);
  const subjects = useMemo(() => subjectsOf(model, reaches), [model, reaches]);

  const words = query.trim().toLowerCase();
  const shown = all
    .filter(
      (term) =>
        words === '' ||
        [term.term, term.definition, ...(term.synonyms ?? [])].some((text) =>
          text.toLowerCase().includes(words),
        ),
    )
    .filter((term) => topics.length === 0 || topics.some((topic) => term.topics?.includes(topic)))
    .filter((term) => scope === '' || term.scope === scope)
    .filter((term) => level === '' || term.level === level)
    .filter((term) => of === '' || concerns(reaches.get(term.id), of))
    .sort((a, b) => (byLevel ? levelRank(a) - levelRank(b) || a.term.localeCompare(b.term) : 0));
  const filtered = shown.length !== all.length;

  useEffect(() => {
    if (selected) document.getElementById(`term-${selected}`)?.scrollIntoView({ block: 'center' });
  }, [selected]);

  const toggleTopic = (topic: string) => {
    const next = topics.includes(topic)
      ? topics.filter((item) => item !== topic)
      : [...topics, topic];
    set({ topic: next.length > 0 ? next.join(',') : undefined });
  };
  const name = model.dataset.dataset.id;

  return (
    <section aria-labelledby="glossary-title">
      <header className="view-header">
        <h1 id="glossary-title">Glossary</h1>
        <p className="lead">The business terms used in this system.</p>
      </header>
      {all.length === 0 ? (
        <p className="empty">This dataset has no glossary.</p>
      ) : (
        <>
          <div className="glossary-filters" role="group" aria-label="Filter the terms">
            <input
              type="search"
              className="glossary-search"
              placeholder="Find a term or a word in a definition"
              aria-label="Find a term"
              value={query}
              onChange={(event) => set({ q: event.target.value || undefined })}
            />
            <Grades
              label="Who uses it"
              grades={GLOSSARY_SCOPES}
              value={scope}
              onChange={(value) => set({ scope: value || undefined })}
            />
            <Grades
              label="Level"
              grades={GLOSSARY_LEVELS}
              value={level}
              onChange={(value) => set({ level: value || undefined })}
            />
            {subjects.length > 0 && (
              <label className="glossary-of">
                Concerns{' '}
                <select
                  value={of}
                  onChange={(event) => set({ of: event.target.value || undefined })}
                >
                  <option value="">Anything</option>
                  {subjects.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.items.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
            )}
            <label className="glossary-sort">
              Sort{' '}
              <select
                value={byLevel ? 'level' : 'name'}
                onChange={(event) =>
                  set({ sort: event.target.value === 'level' ? 'level' : undefined })
                }
              >
                <option value="name">By name</option>
                <option value="level">From basic to expert</option>
              </select>
            </label>
          </div>
          {topicCounts.length > 0 && (
            <div className="glossary-topics" role="group" aria-label="Topics">
              <span className="muted">Topics</span>
              {topicCounts.map(({ topic, count }) => (
                <button
                  key={topic}
                  type="button"
                  className="glossary-topic"
                  aria-pressed={topics.includes(topic)}
                  onClick={() => toggleTopic(topic)}
                >
                  {topic} <span className="muted">{count}</span>
                </button>
              ))}
            </div>
          )}
          <p className="glossary-count" role="status">
            {filtered ? `${shown.length} of ${all.length} terms` : `${all.length} terms`}
            {filtered && (
              <>
                {' '}
                <button
                  type="button"
                  className="link-button"
                  onClick={() =>
                    set({
                      q: undefined,
                      topic: undefined,
                      scope: undefined,
                      level: undefined,
                      of: undefined,
                    })
                  }
                >
                  Show all
                </button>
              </>
            )}
            {shown.length > 0 && (
              <>
                {' · '}
                <button
                  type="button"
                  className="link-button"
                  onClick={() => download(`${name}.flashcards.csv`, toCsv(flashcardRows(shown)))}
                >
                  Download as flashcards
                </button>
                {' · '}
                <button
                  type="button"
                  className="link-button"
                  disabled={all.length < 2}
                  onClick={() => download(`${name}.quiz.csv`, toCsv(quizRows(shown, all)))}
                >
                  Download as a quiz
                </button>
                <Suspense fallback={null}>
                  <LearningApps
                    shown={shown}
                    all={all}
                    selection={{
                      words: query,
                      topics,
                      scope,
                      level,
                      concerns: subjects
                        .flatMap((group) => group.items)
                        .find((item) => item.id === of)?.name,
                    }}
                  />
                </Suspense>
              </>
            )}
          </p>
          {shown.length === 0 ? (
            <p className="empty">No term matches.</p>
          ) : (
            <dl className="glossary">
              {shown.map((term) => (
                <TermCard key={term.id} term={term} selected={term.id === selected} />
              ))}
            </dl>
          )}
        </>
      )}
    </section>
  );
}

function TermCard({ term, selected }: { term: GlossaryTerm; selected: boolean }) {
  const scope = GLOSSARY_SCOPES.find((grade) => grade.id === term.scope);
  const level = GLOSSARY_LEVELS.find((grade) => grade.id === term.level);
  const rank = term.level === undefined ? undefined : LEVEL_ORDER.get(term.level);
  return (
    <div id={`term-${term.id}`} className={selected ? 'card highlight' : 'card'}>
      <dt>
        {term.term}
        {(scope || level || term.topics?.length) && (
          <span className="glossary-marks">
            {scope && (
              <span
                className={`glossary-scope glossary-scope-${scope.id}`}
                title={scope.description}
              >
                {scope.label}
              </span>
            )}
            {level && rank !== undefined && (
              <span className="glossary-level" title={level.description}>
                <span className="glossary-meter" aria-hidden="true">
                  {GLOSSARY_LEVELS.map((grade, index) => (
                    <span key={grade.id} className={index <= rank ? 'is-on' : ''} />
                  ))}
                </span>
                {level.label}
              </span>
            )}
            {term.topics?.map((topic) => (
              <span key={topic} className="glossary-topic-mark">
                {topic}
              </span>
            ))}
          </span>
        )}
      </dt>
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
  );
}

/** A choice of one grade of a scale, or all of them. */
function Grades<T extends string>({
  label,
  grades,
  value,
  onChange,
}: {
  label: string;
  grades: readonly GlossaryGrade<T>[];
  value: string;
  onChange(value: string): void;
}) {
  return (
    <div className="segmented glossary-grades" role="group" aria-label={label}>
      <button type="button" aria-pressed={value === ''} onClick={() => onChange('')}>
        {value === '' ? `${label}: any` : 'Any'}
      </button>
      {grades.map((grade) => (
        <button
          key={grade.id}
          type="button"
          title={grade.description}
          aria-pressed={value === grade.id}
          onClick={() => onChange(grade.id)}
        >
          {grade.label}
        </button>
      ))}
    </div>
  );
}

function levelRank(term: GlossaryTerm): number {
  return term.level === undefined ? GLOSSARY_LEVELS.length : (LEVEL_ORDER.get(term.level) ?? 0);
}

/** Whether a term concerns a domain, a system or a component, directly or through its parts. */
function concerns(reach: TermReach | undefined, id: string): boolean {
  return (
    reach !== undefined &&
    (reach.componentIds.has(id) || reach.systemIds.has(id) || reach.domainIds.has(id))
  );
}

/** The domains, systems and components some term concerns, to choose from. */
function subjectsOf(
  model: ReturnType<typeof useModel>['model'],
  reaches: ReadonlyMap<string, TermReach>,
) {
  const domains = new Set<string>();
  const systems = new Set<string>();
  const components = new Set<string>();
  for (const reach of reaches.values()) {
    for (const id of reach.domainIds) domains.add(id);
    for (const id of reach.systemIds) systems.add(id);
    for (const id of reach.componentIds) components.add(id);
  }
  const named = (ids: Set<string>, nameOf: (id: string) => string | undefined) =>
    [...ids]
      .map((id) => ({ id, name: nameOf(id) ?? id }))
      .sort((a, b) => a.name.localeCompare(b.name));
  return [
    { label: 'Domains', items: named(domains, (id) => model.domains.get(id)?.name) },
    { label: 'Systems', items: named(systems, (id) => model.systems.get(id)?.name) },
    { label: 'Components', items: named(components, (id) => model.components.get(id)?.name) },
  ].filter((group) => group.items.length > 0);
}

/** Saves a text as a file the browser downloads. */
function download(fileName: string, text: string) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
