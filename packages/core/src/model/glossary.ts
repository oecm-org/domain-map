import type { GlossaryTerm } from '@domain-map/schema';
import { flattenSteps, stepComponents } from './flows.ts';
import type { DatasetModel } from './model.ts';

export type GlossaryScope = NonNullable<GlossaryTerm['scope']>;
export type GlossaryLevel = NonNullable<GlossaryTerm['level']>;

/** A value of a glossary scale, with how readers see it named and explained. */
export interface GlossaryGrade<T extends string> {
  id: T;
  label: string;
  description: string;
}

/** Who uses a term with its meaning, from everyone to this organisation only. */
export const GLOSSARY_SCOPES: readonly GlossaryGrade<GlossaryScope>[] = [
  {
    id: 'common',
    label: 'Common',
    description: 'Everyone uses it with this meaning, in everyday language.',
  },
  {
    id: 'industry',
    label: 'Industry',
    description: 'The trade or profession uses it with this meaning, in any company of it.',
  },
  {
    id: 'company',
    label: 'Company',
    description: 'Only this organisation uses it with this meaning: its own jargon and names.',
  },
];

/** How much prior knowledge a term takes, from general knowledge to a specialist's. */
export const GLOSSARY_LEVELS: readonly GlossaryGrade<GlossaryLevel>[] = [
  { id: 'basic', label: 'Basic', description: 'General knowledge.' },
  {
    id: 'intermediate',
    label: 'Intermediate',
    description: 'Known to anyone who works in business or IT.',
  },
  { id: 'advanced', label: 'Advanced', description: 'Known to people who work in this field.' },
  { id: 'expert', label: 'Expert', description: 'Narrow specialist knowledge.' },
];

/** What a glossary term concerns, rolled up from the objects it names. */
export interface TermReach {
  componentIds: Set<string>;
  systemIds: Set<string>;
  domainIds: Set<string>;
}

/**
 * The components, systems and domains a term concerns. The objects it names lead to components: a
 * flow to those its steps involve, a data store or table to the component that holds it, a
 * contract to the components it describes, an interaction to its two ends. A component then
 * counts for its system and its domain, a system for its domain, and a domain for those above it.
 */
export function termReach(model: DatasetModel, term: GlossaryTerm): TermReach {
  const reach: TermReach = { componentIds: new Set(), systemIds: new Set(), domainIds: new Set() };
  const addDomain = (id: string | undefined) => {
    // The domains above it too; a parent cycle is reported elsewhere and stops here.
    for (let current = id; current !== undefined && !reach.domainIds.has(current);) {
      reach.domainIds.add(current);
      current = model.domains.get(current)?.parentId;
    }
  };
  const addSystem = (id: string | undefined) => {
    if (id === undefined) return;
    reach.systemIds.add(id);
    addDomain(model.systems.get(id)?.domainId);
  };
  const addComponent = (id: string | undefined) => {
    const component = id === undefined ? undefined : model.components.get(id);
    if (!component) return;
    reach.componentIds.add(component.id);
    addSystem(component.systemId);
    addDomain(component.domainId);
  };
  for (const id of term.relatedIds ?? []) {
    if (model.components.has(id)) addComponent(id);
    else if (model.systems.has(id)) addSystem(id);
    else if (model.domains.has(id)) addDomain(id);
    else if (model.flows.has(id)) {
      const flow = model.flows.get(id);
      for (const { step } of flattenSteps(flow?.steps ?? []))
        for (const componentId of stepComponents(model, step)) addComponent(componentId);
    } else if (model.dataStores.has(id)) addComponent(model.dataStores.get(id)?.componentId);
    else if (model.dataEntities.has(id))
      addComponent(model.dataEntities.get(id)?.store.componentId);
    else if (model.documents.has(id))
      for (const componentId of model.documentedBy.get(id) ?? []) addComponent(componentId);
    else if (model.interactions.has(id)) {
      const interaction = model.interactions.get(id);
      addComponent(interaction?.sourceId);
      addComponent(interaction?.targetId);
    }
  }
  return reach;
}

/** The topics of a glossary, each with how many terms it holds, in alphabetical order. */
export function glossaryTopics(terms: Iterable<GlossaryTerm>): { topic: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const term of terms)
    for (const topic of new Set(term.topics ?? [])) counts.set(topic, (counts.get(topic) ?? 0) + 1);
  return [...counts]
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => a.topic.localeCompare(b.topic));
}

const gradeOf = <T extends string>(grades: readonly GlossaryGrade<T>[], id: T | undefined) =>
  id === undefined ? undefined : grades.find((grade) => grade.id === id);

/**
 * Text as a cell of a learning sheet. The flashcard and quiz apps show cells as HTML, so the
 * characters that would start markup are escaped and line breaks become <br>.
 */
function cell(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r?\n/g, '<br>');
}

/** A term as a card's front or a quiz answer: its name, and below it, set apart, its other names. */
function termOf(term: GlossaryTerm): string {
  return term.synonyms?.length
    ? `${cell(term.term)}<br><small><em>Also called: ${cell(term.synonyms.join(', '))}</em></small>`
    : cell(term.term);
}

/** What a quiz asks, in small print on a line of its own above the definition. */
const QUIZ_PROMPT = '<small>Which term means this?</small><br>';

/**
 * The glossary as rows of a flashcard sheet: a header, then a card per term with the term and its
 * other names on the front and its definition on the back, columns for sound and repetitions left empty, and its
 * scope, level and topics as label and description pairs. Cells are HTML, as the app shows them.
 */
export function flashcardRows(terms: readonly GlossaryTerm[]): string[][] {
  const rows: string[][] = [['Term', '', 'Definition', '', '']];
  for (const term of terms) {
    const tags: string[] = [];
    for (const grade of [
      gradeOf(GLOSSARY_SCOPES, term.scope),
      gradeOf(GLOSSARY_LEVELS, term.level),
    ])
      if (grade) tags.push(cell(grade.label), cell(grade.description));
    for (const topic of term.topics ?? []) tags.push(cell(topic), '');
    rows.push([termOf(term), '', cell(term.definition), '', '', ...tags]);
  }
  return rows;
}

/**
 * The glossary as rows of a quiz sheet, one question per term: which term a definition means,
 * with the term as the first answer and up to three others as the wrong ones, every answer with
 * its own definition as the hint, the right one too: the sheets are for learning, and an answer
 * without a hint would stand out. The wrong answers come first from the same topics, then from the same
 * level, in an order that stays the same from one export to the next. A quiz shuffles the
 * answers itself. Terms are asked only when there is another term to choose from. Cells are HTML,
 * as the app shows them.
 */
export function quizRows(
  terms: readonly GlossaryTerm[],
  choices: readonly GlossaryTerm[] = terms,
): string[][] {
  const rows: string[][] = [];
  for (const term of terms) {
    const others = choices
      .filter((other) => other.id !== term.id && other.term !== term.term)
      .map((other) => ({
        other,
        rank:
          (shares(term.topics, other.topics) ? 0 : 2) +
          (term.level !== undefined && term.level === other.level ? 0 : 1),
        order: hash(`${term.id} ${other.id}`),
      }))
      .sort((a, b) => a.rank - b.rank || a.order - b.order)
      .slice(0, 3)
      .map(({ other }) => other);
    if (others.length === 0) continue;
    const note = [
      gradeOf(GLOSSARY_SCOPES, term.scope)?.label,
      gradeOf(GLOSSARY_LEVELS, term.level)?.label,
      ...(term.topics ?? []),
    ]
      .filter(Boolean)
      .join(' · ');
    rows.push([
      `${QUIZ_PROMPT}${cell(term.definition)}`,
      cell(note),
      '1',
      termOf(term),
      cell(term.definition),
      ...others.flatMap((other) => [termOf(other), cell(other.definition)]),
    ]);
  }
  return rows;
}

/** Rows as comma-separated values, quoted where a value needs it. */
export function toCsv(rows: readonly (readonly string[])[]): string {
  const cell = (value: string) =>
    /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  return rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

function shares(first: readonly string[] | undefined, second: readonly string[] | undefined) {
  return (first ?? []).some((topic) => second?.includes(topic));
}

/** A small stable hash, so that the same pair of terms always sorts the same way. */
function hash(value: string): number {
  let result = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}
