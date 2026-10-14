/** Licenses that dependencies bundled into the viewer may use without further review. */
export const PERMISSIVE_LICENSES: readonly string[] = [
  '0BSD',
  'Apache-2.0',
  'BlueOak-1.0.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'CC0-1.0',
  'ISC',
  'MIT',
  'Unlicense',
  'Zlib',
];

/**
 * File-level copyleft licenses: acceptable for unmodified dependencies, whose license texts
 * then ship in the third-party notices. Anything else needs a decision record first.
 */
export const WEAK_COPYLEFT_LICENSES: readonly string[] = ['EPL-2.0', 'MPL-2.0'];

export type LicenseVerdict = 'permissive' | 'weak-copyleft' | 'not-allowed';

export interface BundledPackage {
  name: string;
  version: string;
  license: string;
}

/** Reads the dependency list that Vite writes to .vite/license.md with build.license. */
export function parseLicenseList(markdown: string): BundledPackage[] {
  return [...markdown.matchAll(/^## (.+) - (\S+) \((.+)\)$/gm)].map((match) => ({
    name: match[1] ?? '',
    version: match[2] ?? '',
    license: match[3] ?? '',
  }));
}

const RANK: Record<LicenseVerdict, number> = {
  permissive: 2,
  'weak-copyleft': 1,
  'not-allowed': 0,
};

/**
 * Judges an SPDX license expression. With OR the most permissive choice counts, with AND
 * the most restrictive part; exceptions (WITH) do not change the verdict.
 */
export function judgeLicense(expression: string): LicenseVerdict {
  const tokens = expression.match(/\(|\)|[^\s()]+/g) ?? [];
  let position = 0;
  const peek = () => tokens[position]?.toUpperCase();

  const atom = (): LicenseVerdict => {
    const token = tokens[position++];
    if (token === '(') {
      const inner = or();
      position++; // the closing parenthesis
      return inner;
    }
    if (peek() === 'WITH') position += 2;
    const id = (token ?? '').replace(/\+$/, '');
    if (PERMISSIVE_LICENSES.includes(id)) return 'permissive';
    if (WEAK_COPYLEFT_LICENSES.includes(id)) return 'weak-copyleft';
    return 'not-allowed';
  };
  const and = (): LicenseVerdict => {
    let verdict = atom();
    while (peek() === 'AND') {
      position++;
      const next = atom();
      if (RANK[next] < RANK[verdict]) verdict = next;
    }
    return verdict;
  };
  const or = (): LicenseVerdict => {
    let verdict = and();
    while (peek() === 'OR') {
      position++;
      const next = and();
      if (RANK[next] > RANK[verdict]) verdict = next;
    }
    return verdict;
  };

  if (tokens.length === 0) return 'not-allowed';
  const verdict = or();
  return position === tokens.length ? verdict : 'not-allowed';
}

/**
 * The weak-copyleft packages whose notices the build does not ship: their name and version,
 * the line with their license and the line naming their source must be in the notices, and
 * so must the license text listed for them.
 */
export function missingNotices(
  packages: readonly (BundledPackage & { verdict: LicenseVerdict })[],
  notices: string,
): string[] {
  return packages
    .filter((item) => item.verdict === 'weak-copyleft')
    .filter((item) => {
      const statement = new RegExp(
        `^${escape(item.name)} ${escape(item.version)}\\n  License: .+\\n  Source: \\S+`,
        'm',
      );
      const text = notices.includes(`## ${item.name} - ${item.version} (${item.license})`);
      return !statement.test(notices) || !text;
    })
    .map((item) => `${item.name}@${item.version}`);
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
