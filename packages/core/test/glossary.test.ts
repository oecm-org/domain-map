import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildModel,
  flashcardRows,
  glossaryTopics,
  quizRows,
  termReach,
  toCsv,
  validateText,
  type GlossaryTerm,
} from '../src/index.ts';

const demoPath = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'examples',
  'demo',
  'wallet.dataset.yaml',
);
const dataset = validateText(readFileSync(demoPath, 'utf8')).dataset;
if (!dataset) throw new Error('the demo dataset must be valid');
const model = buildModel(dataset);
const term = (id: string) => {
  const found = model.glossary.get(id);
  if (!found) throw new Error(`the demo has ${id}`);
  return found;
};

describe('termReach', () => {
  it('rolls a component up to its system and domain', () => {
    const reach = termReach(model, term('term-wallet'));
    expect(reach.componentIds.has('wallet-service')).toBe(true);
    expect(reach.systemIds.has('money-movement')).toBe(true);
    expect(reach.domainIds.has('payments')).toBe(true);
  });

  it('leads a system to its domain without naming its components', () => {
    const reach = termReach(model, term('term-moneybox'));
    expect([...reach.systemIds]).toEqual(['money-movement']);
    expect(reach.domainIds.has('payments')).toBe(true);
    expect(reach.componentIds.size).toBe(0);
  });

  it('leads a flow to the components its steps involve', () => {
    const reach = termReach(model, term('term-chargeback'));
    expect(reach.componentIds.has('payment-provider')).toBe(true);
    expect(reach.componentIds.has('transfer-service')).toBe(true);
  });
});

describe('glossaryTopics', () => {
  it('counts the terms of each topic', () => {
    const topics = glossaryTopics(model.glossary.values());
    expect(topics.find((item) => item.topic === 'Accounting')?.count).toBe(5);
    expect(topics.map((item) => item.topic)).toEqual(
      [...topics.map((item) => item.topic)].sort((a, b) => a.localeCompare(b)),
    );
  });
});

const terms: GlossaryTerm[] = [
  {
    id: 'a',
    term: 'Alpha',
    definition: 'First, with a comma',
    topics: ['Greek'],
    scope: 'company',
    level: 'basic',
    synonyms: ['A'],
  },
  { id: 'b', term: 'Beta', definition: 'Second', topics: ['Greek'], level: 'basic' },
  { id: 'c', term: 'Gamma', definition: 'Third "quoted"' },
  { id: 'd', term: 'Delta', definition: 'Fourth', topics: ['Other'] },
  { id: 'e', term: 'Epsilon', definition: 'Fifth' },
];

describe('flashcardRows', () => {
  it('puts the term on the front, the definition on the back and the grades as tags', () => {
    const rows = flashcardRows(terms);
    expect(rows[0]).toEqual(['Term', '', 'Definition', '', '']);
    expect(rows[1]).toEqual([
      'Alpha<br><small><em>Also called: A</em></small>',
      '',
      'First, with a comma',
      '',
      '',
      'Company',
      expect.stringContaining('organisation'),
      'Basic',
      'General knowledge.',
      'Greek',
      '',
    ]);
  });
});

describe('quizRows', () => {
  it('asks for the term of each definition, with three others of the same topic first', () => {
    const rows = quizRows(terms);
    expect(rows).toHaveLength(5);
    const alpha = rows[0] ?? [];
    expect(alpha.slice(0, 5)).toEqual([
      '<small>Which term means this?</small><br>First, with a comma',
      'Company · Basic · Greek',
      '1',
      'Alpha<br><small><em>Also called: A</em></small>',
      // Every answer has its definition as the hint, so that the right one does not stand out.
      'First, with a comma',
    ]);
    expect(alpha).toHaveLength(11);
    // The other Greek term at the same level comes first among the wrong answers.
    expect(alpha[5]).toBe('Beta');
    expect(alpha[6]).toBe('Second');
    expect(quizRows(terms)).toEqual(rows);
  });

  it('writes cells as the HTML the learning apps show', () => {
    const tricky: GlossaryTerm[] = [
      { id: 'x', term: 'P&L', definition: 'Under <100 ms\nor later', synonyms: ['A & B'] },
      { id: 'y', term: 'Other', definition: 'Another one' },
    ];
    expect(flashcardRows(tricky)[1]?.slice(0, 3)).toEqual([
      'P&amp;L<br><small><em>Also called: A &amp; B</em></small>',
      '',
      'Under &lt;100 ms<br>or later',
    ]);
    expect(quizRows(tricky)[0]?.slice(0, 4)).toEqual([
      '<small>Which term means this?</small><br>Under &lt;100 ms<br>or later',
      '',
      '1',
      'P&amp;L<br><small><em>Also called: A &amp; B</em></small>',
    ]);
  });

  it('asks nothing when there is no other term to choose', () => {
    expect(quizRows([terms[0] as GlossaryTerm])).toEqual([]);
  });
});

describe('toCsv', () => {
  it('quotes the values that need it', () => {
    expect(toCsv([['a', 'b,c', 'd "e"', 'f\ng']])).toBe('a,"b,c","d ""e""","f\ng"\r\n');
  });
});
