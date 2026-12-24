#!/usr/bin/env node
// Assembles the public demo site from a viewer build: the viewer with its demo datasets, the
// project's license and notice, the third-party notices and a README. Before anything is written,
// every file is checked for traces of a private machine or secret; one finding stops it.
// Usage: node tools/release/site.ts <viewer dist> <site checkout> <version>
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, relative, resolve } from 'node:path';

/** Where the site is served; links in its README point there. */
export const SITE_URL = 'https://oecm-org.github.io/domain-map-demo/';

/** What must never reach a public build, by what it would give away. */
export const FORBIDDEN: readonly { what: string; pattern: RegExp }[] = [
  { what: 'a Windows user folder', pattern: /[A-Za-z]:(\\\\|\\|\/)Users(\\\\|\\|\/)/ },
  { what: 'a macOS user folder', pattern: /\/Users\/[A-Za-z0-9._-]+\// },
  { what: 'a Linux home folder', pattern: /\/home\/[a-z0-9._-]+\// },
  { what: 'a private key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { what: 'an npm token', pattern: /_authToken=/ },
  { what: 'a GitHub token', pattern: /\bgh[pousr]_[A-Za-z0-9]{30,}/ },
  { what: 'an AWS access key', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { what: 'a source map', pattern: /sourceMappingURL=/ },
];

/** The findings in one text: what was found and the line it is on. */
export function findTraces(
  text: string,
  terms: readonly string[] = [],
): { what: string; line: number }[] {
  const findings: { what: string; line: number }[] = [];
  const lines = text.split('\n');
  lines.forEach((line, index) => {
    for (const { what, pattern } of FORBIDDEN)
      if (pattern.test(line)) findings.push({ what, line: index + 1 });
    const lower = line.toLowerCase();
    for (const term of terms)
      if (lower.includes(term)) findings.push({ what: 'a term of the denylist', line: index + 1 });
  });
  return findings;
}

export function readme(version: string): string {
  const demo = (id: string) => `${SITE_URL}#/home?dataset=${id}`;
  return `# DomainMap demo

DomainMap turns one validated dataset into an offline, read-only explorer for the architecture,
flows, contracts, data and deployment of a system. This repository holds a built copy of the
viewer, version ${version}, with four fictional demo datasets. It is published from each
release; the source is not public yet.

Try it at ${SITE_URL} with one of the demos:

- [Town library](${demo('library')}): three layers, a web front end, an API and a database, on
  two servers.
- [Online grocery](${demo('grocery')}): thirteen components, an event bus and card payments,
  with production and staging.
- [Multi-currency wallet](${demo('demo')}): half in the cloud, half on premises, with flows,
  contracts, data and coverage.
- [Online marketplace](${demo('marketplace')}): about 230 components in twelve domains, talking
  over APIs and an event bus; how a large system reads.

You can also open a dataset file of your own. The viewer runs entirely in your browser: it makes
no requests to other sites, and the files you open are never uploaded.

DomainMap is licensed under the Apache License 2.0 (see [LICENSE](LICENSE) and [NOTICE](NOTICE));
[THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt) lists the licenses of the bundled packages.
`;
}

function filesIn(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === '.git') return [];
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesIn(path) : [path];
  });
}

/**
 * The list of a published build's own asset files, beside them, so that the next publish keeps
 * them for one version.
 */
export const OWN_ASSETS = '.published';

/**
 * Files of the site checkout that belong to the public repository, not to a build: CNAME holds
 * the custom domain that GitHub Pages' settings write there, and Pages drops the domain when the
 * file goes.
 */
export const KEPT_FILES: ReadonlySet<string> = new Set(['CNAME']);

/**
 * Empties a site checkout for a new build, but for its Git history, its kept files and the assets
 * of the build published last: a tab opened on that build loads its parts as it needs them, and would fail,
 * and reload without the file the reader opened, if they were gone. Assets older than that go. A
 * site published before the list existed keeps every asset it has, once.
 */
export function clearSite(site: string): void {
  const assets = join(site, 'assets');
  const list = join(assets, OWN_ASSETS);
  const keep = existsSync(list)
    ? new Set(readFileSync(list, 'utf8').split('\n').filter(Boolean))
    : undefined;
  for (const entry of readdirSync(site)) {
    if (entry === '.git' || KEPT_FILES.has(entry)) continue;
    if (entry === 'assets' && statSync(assets).isDirectory()) {
      for (const name of readdirSync(assets))
        if (name === OWN_ASSETS || (keep !== undefined && !keep.has(name)))
          rmSync(join(assets, name), { recursive: true, force: true });
      continue;
    }
    rmSync(join(site, entry), { recursive: true, force: true });
  }
}

/** Notes the asset files of the build just published, for the next publish to keep. */
export function recordAssets(dist: string, site: string): void {
  const assets = join(dist, 'assets');
  const own = existsSync(assets) ? readdirSync(assets).sort() : [];
  mkdirSync(join(site, 'assets'), { recursive: true });
  writeFileSync(join(site, 'assets', OWN_ASSETS), own.map((name) => `${name}\n`).join(''));
}

function main([dist, site, version]: string[]): number {
  if (!dist || !site || !version) {
    console.error('Usage: node tools/release/site.ts <viewer dist> <site checkout> <version>');
    return 2;
  }
  const root = resolve(import.meta.dirname, '..', '..');
  if (!existsSync(join(dist, 'index.html'))) {
    console.error(`site: ${dist} holds no viewer build; run npm run viewer:build first`);
    return 2;
  }
  const terms = process.env['DOMAINMAP_DENYLIST']
    ? readFileSync(process.env['DOMAINMAP_DENYLIST'], 'utf8')
        .split(/\r?\n/)
        .map((line) => line.replace(/#.*/, '').trim().toLowerCase())
        .filter(Boolean)
    : [];

  // Check everything that will be published before touching the site.
  const sources = [
    ...filesIn(dist)
      .filter((path) => !relative(dist, path).split(/[\\/]/).includes('.vite'))
      .map((path) => ({ path, name: relative(dist, path) })),
    { path: join(root, 'LICENSE'), name: 'LICENSE' },
    { path: join(root, 'NOTICE'), name: 'NOTICE' },
  ];
  const findings = sources.flatMap(({ path, name }) =>
    findTraces(readFileSync(path, 'utf8'), terms).map(
      (finding) => `${name}:${finding.line}: ${finding.what}`,
    ),
  );
  const text = readme(version);
  findings.push(
    ...findTraces(text, terms).map((finding) => `README.md:${finding.line}: ${finding.what}`),
  );
  if (findings.length > 0) {
    console.error(
      `site: not published, the build holds what must stay private:\n${findings.join('\n')}`,
    );
    return 1;
  }

  mkdirSync(site, { recursive: true });
  clearSite(site);
  for (const { path, name } of sources) {
    mkdirSync(join(site, name, '..'), { recursive: true });
    cpSync(path, join(site, name));
  }
  recordAssets(dist, site);
  writeFileSync(join(site, 'README.md'), text);
  // Serves every file as it is, without a Jekyll build.
  writeFileSync(join(site, '.nojekyll'), '');
  const size = filesIn(site).reduce((sum, path) => sum + statSync(path).size, 0);
  console.log(`site: ${version} assembled in ${site} (${(size / 1048576).toFixed(1)} MB)`);
  return 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
