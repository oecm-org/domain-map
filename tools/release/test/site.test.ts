import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { clearSite, findTraces, readme, recordAssets } from '../site.ts';

describe('the public site check', () => {
  it('finds traces of a private machine or secret', () => {
    const text = [
      'const ok = "nothing to see";',
      'at C:\\Users\\someone\\project\\file.ts',
      'from /home/someone/project/file.ts',
      'from /Users/someone/project/file.ts',
      '-----BEGIN OPENSSH PRIVATE KEY-----',
      '//registry.example.com/:_authToken=abc',
      'AKIAABCDEFGHIJKLMNOP',
      '//# sourceMappingURL=index.js.map',
    ].join('\n');
    expect(findTraces(text).map((finding) => finding.line)).toEqual([2, 3, 4, 5, 6, 7, 8]);
  });

  it('finds the terms of a private denylist, whatever their case', () => {
    expect(findTraces('Built for Example Corp', ['example corp'])).toEqual([
      { what: 'a term of the denylist', line: 1 },
    ]);
  });

  it('passes the README it writes', () => {
    expect(findTraces(readme('1.2.3'))).toEqual([]);
    expect(readme('1.2.3')).toContain('version 1.2.3');
  });
});

describe('a site published again', () => {
  /** A viewer build with these asset files. */
  const build = (root: string, name: string, assets: string[]) => {
    const dist = join(root, name);
    mkdirSync(join(dist, 'assets'), { recursive: true });
    for (const asset of assets) writeFileSync(join(dist, 'assets', asset), asset);
    return dist;
  };
  /** Publishes a build the way the tool does, with only its files and the list of its assets. */
  const publish = (dist: string, site: string) => {
    clearSite(site);
    for (const asset of readdirSync(join(dist, 'assets')))
      writeFileSync(join(site, 'assets', asset), asset);
    writeFileSync(join(site, 'index.html'), dist);
    recordAssets(dist, site);
  };

  it("keeps the custom domain that GitHub Pages' settings wrote, and nothing else of the old site", () => {
    const root = mkdtempSync(join(tmpdir(), 'domainmap-site-'));
    try {
      const site = join(root, 'site');
      mkdirSync(join(site, '.git'), { recursive: true });
      writeFileSync(join(site, 'CNAME'), 'demo.example.com');
      writeFileSync(join(site, 'README.md'), 'old');
      writeFileSync(join(site, 'index.html'), 'old');
      clearSite(site);
      expect(readdirSync(site).sort()).toEqual(['.git', 'CNAME']);
      expect(readFileSync(join(site, 'CNAME'), 'utf8')).toBe('demo.example.com');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('keeps the assets of the build before, for tabs still open on it, and no older ones', () => {
    const root = mkdtempSync(join(tmpdir(), 'domainmap-site-'));
    try {
      const site = join(root, 'site');
      mkdirSync(join(site, '.git'), { recursive: true });
      mkdirSync(join(site, 'assets'), { recursive: true });
      publish(build(root, 'one', ['index-1.js', 'map-1.js']), site);
      publish(build(root, 'two', ['index-2.js', 'map-1.js']), site);
      expect(readdirSync(join(site, 'assets')).sort()).toEqual([
        '.published',
        'index-1.js',
        'index-2.js',
        'map-1.js',
      ]);
      publish(build(root, 'three', ['index-3.js']), site);
      expect(readdirSync(join(site, 'assets')).sort()).toEqual([
        '.published',
        'index-2.js',
        'index-3.js',
        'map-1.js',
      ]);
      expect(existsSync(join(site, '.git'))).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
