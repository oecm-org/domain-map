// Compares the keywords of the installed LikeC4 grammar with the names the export writes
// (ADR 0005): a dataset ID that is a keyword must get a name that is not.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The keywords in serialized Langium grammars that a name could collide with, lowercased. */
export function grammarKeywords(text: string): string[] {
  const words = new Set<string>();
  for (const match of text.matchAll(/"\$type":"Keyword","value":"([^"\\]*)"/g)) {
    const word = (match[1] ?? '').toLowerCase();
    if (/^[a-z][a-z0-9]*$/.test(word)) words.add(word);
  }
  return [...words].sort();
}

/** The keywords in every script of an installed package's dist folder. */
export function installedKeywords(dist: string): string[] {
  const words = new Set<string>();
  for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.m?js$/.test(entry.name)) continue;
    const text = readFileSync(join(entry.parentPath, entry.name), 'utf8');
    for (const word of grammarKeywords(text)) words.add(word);
  }
  return [...words].sort();
}

/** The keywords that a dataset ID would keep as its name. */
export function unescapedKeywords(words: readonly string[], name: (id: string) => string) {
  return words.filter((word) => name(word) === word);
}
