import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Where the source of each bundled dependency under a file-level copyleft license can be
 * found. Such dependencies are used unmodified, and their notices name the source.
 */
export const WEAK_COPYLEFT_SOURCES: Readonly<Record<string, string>> = {
  elkjs: 'https://github.com/kieler/elkjs',
};

const WEAK_COPYLEFT = /\b(EPL|MPL)-2\.0\b/;

export interface NoticedPackage {
  name: string;
  version: string;
  license: string;
}

/** Reads the dependency list that Vite writes to .vite/license.md with build.license. */
export function listedPackages(markdown: string): NoticedPackage[] {
  return [...markdown.matchAll(/^## (.+) - (\S+) \((.+)\)$/gm)].map((match) => ({
    name: match[1] ?? '',
    version: match[2] ?? '',
    license: match[3] ?? '',
  }));
}

/**
 * The third-party notices of a build: which file-level copyleft dependencies it contains,
 * under which license, unmodified, and where their source is, followed by the license texts
 * of every bundled dependency.
 */
export function thirdPartyNotices(licenses: string): string {
  const copyleft = listedPackages(licenses).filter((item) => WEAK_COPYLEFT.test(item.license));
  const missing = copyleft.filter((item) => WEAK_COPYLEFT_SOURCES[item.name] === undefined);
  if (missing.length > 0) {
    throw new Error(
      `No source location for ${missing.map((item) => item.name).join(', ')}; add it to WEAK_COPYLEFT_SOURCES in packages/viewer/notices.ts`,
    );
  }
  const statements = copyleft.map((item) => {
    const chosen = item.license.match(WEAK_COPYLEFT)?.[0] ?? item.license;
    const from = item.license === chosen ? '' : ` (chosen from "${item.license}")`;
    return [
      `${item.name} ${item.version}`,
      `  License: ${chosen}${from}, unmodified, in object code form.`,
      `  Source: ${WEAK_COPYLEFT_SOURCES[item.name]} (version ${item.version}), and the npm package ${item.name}@${item.version}.`,
    ].join('\n');
  });
  return [
    'Third-party software in the DomainMap viewer',
    '',
    'The viewer bundles the dependencies listed below, each under its own license.',
    ...(statements.length > 0
      ? ['', 'Dependencies under a file-level copyleft license:', '', statements.join('\n\n')]
      : []),
    '',
    '---',
    '',
    licenses.trim(),
    '',
  ].join('\n');
}

/** Writes THIRD-PARTY-NOTICES.txt next to the viewer, from Vite's dependency report. */
export function thirdPartyNoticesPlugin(): Plugin {
  return {
    name: 'domain-map-third-party-notices',
    apply: 'build',
    writeBundle(options) {
      const directory = options.dir ?? 'dist';
      const report = join(directory, '.vite', 'license.md');
      if (!existsSync(report)) throw new Error('No .vite/license.md; keep build.license enabled');
      writeFileSync(
        join(directory, 'THIRD-PARTY-NOTICES.txt'),
        thirdPartyNotices(readFileSync(report, 'utf8')),
      );
    },
  };
}
