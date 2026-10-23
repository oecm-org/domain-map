import type { DatasetModel } from './model.ts';

export type SearchResultType =
  | 'component'
  | 'system'
  | 'interaction'
  | 'flow'
  | 'document'
  | 'dataEntity'
  | 'glossaryTerm'
  | 'repository'
  | 'deploymentResource';

export interface SearchResult {
  id: string;
  type: SearchResultType;
  label: string;
  /** The field that matched best, for example "codename". */
  field: string;
  score: number;
}

/** Search is behind an interface so that libraries can be compared without changing callers. */
export interface SearchIndex {
  search(query: string, limit?: number): SearchResult[];
}

interface Entry {
  id: string;
  type: SearchResultType;
  label: string;
  fields: { name: string; weight: number; text: string }[];
}

/**
 * A small built-in index: every query word must match the start of a word, or a substring,
 * of some field. Exact and prefix matches and important fields score higher.
 */
export function createSearchIndex(model: DatasetModel): SearchIndex {
  const entries: Entry[] = [];
  const add = (
    id: string,
    type: SearchResultType,
    label: string,
    fields: [string, number, unknown][],
  ) =>
    entries.push({
      id,
      type,
      label,
      fields: fields.flatMap(([name, weight, value]) =>
        (Array.isArray(value) ? value : [value])
          .filter((text): text is string => typeof text === 'string' && text.length > 0)
          .map((text) => ({ name, weight, text: text.toLowerCase() })),
      ),
    });

  for (const component of model.components.values()) {
    add(component.id, 'component', component.name, [
      ['name', 10, component.name],
      ['id', 8, component.id],
      ['alias', 7, component.aliases],
      ['codename', 7, component.codenames],
      ['infrastructure ID', 6, component.infrastructureIds],
      ['technology', 4, Object.values(component.technology ?? {})],
      ['kind', 3, component.kind],
      ['purpose', 2, component.purpose],
      [
        'repository',
        5,
        (component.repositoryIds ?? []).map((id) => model.repositories.get(id)?.name),
      ],
    ]);
  }
  for (const interaction of model.interactions.values()) {
    add(interaction.id, 'interaction', interaction.name ?? interaction.id, [
      ['name', 6, interaction.name],
      ['id', 5, interaction.id],
      ['protocol', 2, interaction.protocol],
    ]);
  }
  for (const system of model.systems.values()) {
    add(system.id, 'system', system.name, [
      ['name', 9, system.name],
      ['id', 7, system.id],
      ['alias', 7, system.aliases],
    ]);
  }
  for (const flow of model.flows.values()) {
    add(flow.id, 'flow', flow.name, [
      ['name', 8, flow.name],
      ['id', 6, flow.id],
      ['trigger', 2, flow.trigger],
    ]);
  }
  for (const document of model.documents.values()) {
    add(document.id, 'document', document.name, [
      ['name', 7, document.name],
      ['id', 5, document.id],
    ]);
  }
  for (const { entity, store } of model.dataEntities.values()) {
    add(
      entity.id,
      'dataEntity',
      `${entity.namespace ? `${entity.namespace}.` : ''}${entity.name}`,
      [
        ['name', 8, entity.name],
        ['id', 6, entity.id],
        ['data store', 3, store.id],
        ['description', 1, entity.description],
      ],
    );
  }
  for (const term of model.glossary.values()) {
    add(term.id, 'glossaryTerm', term.term, [
      ['term', 9, term.term],
      ['synonym', 7, term.synonyms],
    ]);
  }
  for (const repository of model.repositories.values()) {
    add(repository.id, 'repository', repository.name, [
      ['name', 7, repository.name],
      ['id', 5, repository.id],
    ]);
  }
  for (const resource of model.deploymentResources.values()) {
    add(resource.id, 'deploymentResource', resource.name, [
      ['name', 6, resource.name],
      ['id', 5, resource.id],
      ['infrastructure ID', 5, resource.infrastructureIds],
    ]);
  }

  return {
    search(query, limit = 20) {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      if (words.length === 0) return [];
      const results: SearchResult[] = [];
      for (const entry of entries) {
        let total = 0;
        let best = { field: '', score: 0 };
        for (const word of words) {
          let wordBest = { field: '', score: 0 };
          for (const field of entry.fields) {
            const score = field.weight * matchQuality(field.text, word);
            if (score > wordBest.score) wordBest = { field: field.name, score };
          }
          if (wordBest.score === 0) {
            total = 0;
            break;
          }
          total += wordBest.score;
          if (wordBest.score > best.score) best = wordBest;
        }
        if (total > 0)
          results.push({
            id: entry.id,
            type: entry.type,
            label: entry.label,
            field: best.field,
            score: total,
          });
      }
      return results
        .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
        .slice(0, limit);
    },
  };
}

function matchQuality(text: string, word: string): number {
  if (text === word) return 4;
  if (text.startsWith(word)) return 3;
  if (text.split(/[^a-z0-9]+/).some((part) => part.startsWith(word))) return 2;
  return text.includes(word) ? 1 : 0;
}
