import { describe, expect, it } from 'vitest';
import { glossaryExportTitle, parseIntegrations, readExportReply } from '../src/index.ts';

describe('parseIntegrations', () => {
  it('reads the apps of a list', () => {
    const text = JSON.stringify({
      integrations: [
        { title: ' Cards ', url: 'https://cards.example.com/?receive', format: 'flashcards' },
        { title: 'Quiz', url: 'http://quiz.example.com/receive', format: 'quiz' },
      ],
    });
    expect(parseIntegrations(text)).toEqual({
      integrations: [
        { title: 'Cards', url: 'https://cards.example.com/?receive', format: 'flashcards' },
        { title: 'Quiz', url: 'http://quiz.example.com/receive', format: 'quiz' },
      ],
      problems: [],
    });
  });

  it('turns everything off with an empty list', () => {
    expect(parseIntegrations('{"integrations": []}')).toEqual({ integrations: [], problems: [] });
  });

  it('leaves out the entries it cannot use and says why', () => {
    const text = JSON.stringify({
      integrations: [
        'Quiz',
        { title: '', url: 'https://quiz.example.com/', format: 'quiz' },
        { title: 'Script', url: 'javascript:alert(1)', format: 'quiz' },
        { title: 'Signed in', url: 'https://user:secret@quiz.example.com/', format: 'quiz' },
        { title: 'Slides', url: 'https://slides.example.com/', format: 'slides' },
        { title: 'Quiz', url: 'https://quiz.example.com/receive', format: 'quiz' },
      ],
    });
    const { integrations, problems } = parseIntegrations(text);
    expect(integrations.map((integration) => integration.title)).toEqual(['Quiz']);
    expect(problems).toEqual([
      'integrations[0]: expected an object',
      'integrations[1]: title must be a text of 1 to 60 characters',
      'integrations[2]: url must be an http or https address',
      'integrations[3]: url must be an http or https address',
      'integrations[4]: format must be one of flashcards, quiz',
    ]);
  });

  it('gives no app for a file that is not a list', () => {
    expect(parseIntegrations('not json').problems).toEqual(['not JSON']);
    expect(parseIntegrations('[]').problems).toEqual([
      'expected an object with an "integrations" list',
    ]);
  });
});

describe('readExportReply', () => {
  it('reads the replies of the protocol', () => {
    expect(readExportReply({ type: 'domain-map:ready', version: 1 })).toEqual({ kind: 'ready' });
    expect(readExportReply({ type: 'domain-map:received', version: 1 })).toEqual({
      kind: 'received',
    });
    expect(readExportReply({ type: 'domain-map:failed', version: 1, reason: ' Full. ' })).toEqual({
      kind: 'failed',
      reason: 'Full.',
    });
    expect(readExportReply({ type: 'domain-map:failed', version: 1 })).toEqual({
      kind: 'failed',
      reason: 'no reason given',
    });
  });

  it('ignores other messages and other versions', () => {
    expect(readExportReply('domain-map:ready')).toBeUndefined();
    expect(readExportReply({ type: 'domain-map:ready', version: 2 })).toBeUndefined();
    expect(readExportReply({ type: 'something-else', version: 1 })).toBeUndefined();
  });
});

describe('glossaryExportTitle', () => {
  it('names the filters in use', () => {
    expect(glossaryExportTitle({})).toBe('All terms');
    expect(
      glossaryExportTitle({
        words: ' card ',
        topics: ['Payments', 'Risk'],
        scope: 'company',
        level: 'advanced',
        concerns: 'Ledger',
      }),
    ).toBe('Payments, Risk · Company · Advanced · Ledger · "card"');
  });
});
