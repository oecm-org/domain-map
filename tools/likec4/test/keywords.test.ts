import { describe, expect, it } from 'vitest';
import { likec4Name } from '../../../packages/core/src/index.ts';
import { grammarKeywords, unescapedKeywords } from '../keywords.ts';

const grammar = [
  '{"$type":"ParserRule","name":"Model","definition":{"$type":"Group","elements":[',
  '{"$type":"Keyword","value":"model"},{"$type":"Keyword","value":"{"},',
  '{"$type":"Keyword","value":"autoLayout"},{"$type":"Keyword","value":"element.kind"},',
  '{"$type":"Keyword","value":"->"},{"$type":"Keyword","value":"model"}]}}',
].join('');

describe('the LikeC4 grammar keywords', () => {
  it('reads the word keywords of a serialized grammar, lowercased', () => {
    expect(grammarKeywords(grammar)).toEqual(['autolayout', 'model']);
  });

  it('finds a keyword that a dataset ID would keep as its name', () => {
    expect(unescapedKeywords(['autolayout', 'model', 'neverakeyword'], likec4Name)).toEqual([
      'neverakeyword',
    ]);
  });
});
