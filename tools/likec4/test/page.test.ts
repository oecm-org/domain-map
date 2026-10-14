import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hardenPage, inlineScripts, pagePolicy } from '../page.ts';

const page = [
  '<!DOCTYPE html><html><head>',
  '<meta charset="utf-8" />',
  '<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,AAAA">',
  '<title>LikeC4</title>',
  '<script type="module" crossorigin>const a = "İ <\\/script>"; run(a, "�");</script>',
  '<script type="module" src="./other.js"></script>',
  '</head><body><div id="root"></div><script>start()</script></body></html>',
].join('');

const sha256 = (text: string) => `sha256-${createHash('sha256').update(text).digest('base64')}`;

describe('the LikeC4 page', () => {
  it('finds inline scripts without lowercasing the page, and skips external ones', () => {
    const scripts = inlineScripts(page).map((script) => script.content);
    expect(scripts).toEqual(['const a = "İ <\\/script>"; run(a, "�");', 'start()']);
  });

  it('pins every inline script by its hash in a policy first in the head', () => {
    const hardened = hardenPage(page, { title: 'Wallet' });
    const head = hardened.slice(hardened.indexOf('<head>') + '<head>'.length);
    expect(head.startsWith('<meta http-equiv="Content-Security-Policy"')).toBe(true);
    const hashes = inlineScripts(hardened).map((script) => sha256(script.content));
    expect(hardened).toContain(pagePolicy(hashes));
    expect(pagePolicy(hashes)).not.toMatch(/unsafe-eval|wasm-unsafe-eval|'self'/);
  });

  it('writes the dataset name into the title as text and sends no referrer', () => {
    const hardened = hardenPage(page, { title: '<Wallet> & "co"' });
    expect(hardened).toContain('<title>&lt;Wallet&gt; &amp; &quot;co&quot;</title>');
    expect(hardened).toContain('<meta name="referrer" content="no-referrer">');
  });

  it('keeps replacement patterns in a dataset name as text', () => {
    const hardened = hardenPage(page, { title: "a $' $& $` b" });
    expect(hardened.match(/<title>/g)).toHaveLength(1);
    expect(hardened).toContain("<title>a $' $&amp; $` b</title>");
    expect(hardened.endsWith('</html>')).toBe(true);
  });

  it('removes the icon link and escapes replacement characters', () => {
    const hardened = hardenPage(page, { title: 'Wallet' });
    expect(hardened).not.toContain('rel="icon"');
    expect(hardened).not.toContain('�');
    expect(hardened).toContain('\\uFFFD');
  });
});
