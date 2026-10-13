// One search over every page: the dataset's own index for names, aliases, codenames and
// infrastructure IDs, and the page titles for what it does not cover.
import { createSearchIndex, type SearchResult } from '@domain-map/core';
import { model } from '../data.ts';
import { allPages, page, type Family } from './site.ts';

export interface Hit {
  key: string;
  /** Why it matched, when not by its name: "codename", "interaction Charge card". */
  why?: string;
  score: number;
}

const index = createSearchIndex(model);

function keyFor(result: SearchResult): { key: string; why?: string } | undefined {
  switch (result.type) {
    case 'component':
      return { key: `component/${result.id}` };
    case 'flow':
      return { key: `flow/${result.id}` };
    case 'document':
      return { key: `contract/${result.id}` };
    case 'dataEntity':
      return { key: `entity/${result.id}` };
    case 'deploymentResource':
      return { key: `resource/${result.id}` };
    case 'interaction': {
      const interaction = model.interactions.get(result.id);
      return interaction
        ? { key: `component/${interaction.sourceId}`, why: `sends “${result.label}”` }
        : undefined;
    }
    default:
      return undefined;
  }
}

function quality(text: string, word: string): number {
  const lower = text.toLowerCase();
  if (lower === word) return 4;
  if (lower.startsWith(word)) return 3;
  if (lower.split(/[^a-z0-9]+/).some((part) => part.startsWith(word))) return 2;
  return lower.includes(word) ? 1 : 0;
}

export function search(query: string, family?: Family, limit = 30): Hit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const hits = new Map<string, Hit>();
  const add = (hit: Hit) => {
    const known = hits.get(hit.key);
    if (!known || known.score < hit.score) hits.set(hit.key, hit);
  };
  for (const result of index.search(query, 60)) {
    const target = keyFor(result);
    if (!target) continue;
    const why =
      target.why ??
      (['name', 'term'].includes(result.field) ? undefined : `matches its ${result.field}`);
    add({ key: target.key, score: result.score, ...(why ? { why } : {}) });
  }
  for (const item of allPages) {
    let score = 0;
    for (const word of words) {
      const best = Math.max(
        8 * quality(item.title, word),
        2 * quality(item.label, word),
        quality(item.summary, word),
      );
      if (best === 0) {
        score = 0;
        break;
      }
      score += best;
    }
    if (score > 0) add({ key: item.key, score });
  }
  return [...hits.values()]
    .filter((hit) => !family || page(hit.key)?.family === family)
    .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key))
    .slice(0, limit);
}
