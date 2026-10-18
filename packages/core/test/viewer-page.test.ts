import { describe, expect, it } from 'vitest';
import { DATASET_META, pageWithDataset, ViewerPageError } from '../src/index.ts';

describe('pageWithDataset', () => {
  const page = `<head>\n<meta name="${DATASET_META}" content="" />\n<title>DomainMap</title></head>`;

  it('names the dataset in the meta tag', () => {
    expect(pageWithDataset(page, 'dataset.json')).toBe(
      `<head>\n<meta name="${DATASET_META}" content="dataset.json" />\n<title>DomainMap</title></head>`,
    );
  });

  it('replaces a dataset named before and escapes the URL', () => {
    const once = pageWithDataset(page, 'old.json');
    expect(pageWithDataset(once, 'data/a "b" & <c>.json')).toContain(
      'content="data/a &quot;b&quot; &amp; &lt;c&gt;.json"',
    );
  });

  it('refuses a page without the meta tag', () => {
    expect(() => pageWithDataset('<head></head>', 'dataset.json')).toThrow(ViewerPageError);
  });
});
