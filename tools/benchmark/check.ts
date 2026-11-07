// Checks an agent's answer against what a task expects.
import type { Expectation } from './system.ts';

export interface Verdict {
  correct: boolean;
  /** The answer line, without "ANSWER:"; null when the reply has none. */
  answer: string | null;
  /** The expected groups that no term of matched. */
  missing: string[][];
  /** The forbidden terms that appear. */
  forbidden: string[];
}

/** Lowercases, turns "-" and "_" into spaces and collapses whitespace, so names compare loosely. */
export function normalize(text: string): string {
  return text.toLowerCase().replace(/[`*]/g, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** The last line of a reply that starts with "ANSWER:", without the prefix. */
export function answerLine(reply: string): string | null {
  const lines = reply.split(/\r?\n/).map((line) => line.replace(/^[\s>*_`#-]+/, '').trim());
  for (let index = lines.length - 1; index >= 0; index--) {
    const match = /^answer[\s*_]*:[\s*_`]*(.*)$/i.exec(lines[index]!);
    if (match) return match[1]!.replace(/[\s*_`]+$/, '').trim();
  }
  return null;
}

const contains = (text: string, term: string) => {
  const needle = normalize(term);
  // Whole words, with an optional plural "s": "transfer" matches "transfers", but "30" does
  // not match inside "300" and "sign" not inside "signal".
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(^|[^a-z0-9])${escaped}s?(?=$|[^a-z0-9])`);
  return pattern.test(text);
};

export function check(expect: Expectation, reply: string): Verdict {
  const answer = answerLine(reply);
  if (answer === null) return { correct: false, answer, missing: expect.all, forbidden: [] };
  const text = normalize(answer);
  const missing = expect.all.filter((group) => !group.some((term) => contains(text, term)));
  const forbidden = expect.none.filter((term) => contains(text, term));
  return { correct: missing.length === 0 && forbidden.length === 0, answer, missing, forbidden };
}
