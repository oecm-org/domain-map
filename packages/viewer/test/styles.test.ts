import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = join(import.meta.dirname, '..', 'src');

/** The class prefix of each diagram's style sheets; their rules never reach other parts. */
const PREFIXES: Record<string, string> = {
  'diagram/diagram.css': 'dm-',
  'diagram/map/map.css': 'map-',
  'graph/c4/c4.css': 'c4-',
  'graph/map/map.css': 'map-',
  'graph/matrix/matrix.css': 'gmx-',
  'graph/radial/radial.css': 'rd-',
  'flows/flows.css': 'flow-',
  'flows/swimlane/swimlane.css': 'swim-',
  'flows/route/route.css': 'route-',
  'flows/sequence/sequence.css': 'seq-',
  'data/data.css': 'data-',
  'data/matrix/matrix.css': 'mx-',
  'data/er/er.css': 'er-',
  'data/focus/focus.css': 'fx-',
  'data/datamap/datamap.css': 'dmap-',
  'contracts/contracts.css': 'ct-',
  'contracts/reference/reference.css': 'cref-',
  'contracts/graph/graph.css': 'cgr-',
  'contracts/payloads/payloads.css': 'sx-',
  'contracts/fields/fields.css': 'fi-',
  'contracts/operation-card.css': 'oc-',
  'deployment/deployment.css': 'dp-',
  'deployment/infrastructure/infrastructure.css': 'inf-',
  'deployment/matrix/matrix.css': 'em-',
  'deployment/topology/topology.css': 'tp-',
  'deployment/hosting/hosting.css': 'hm-',
  'nav/nav.css': 'nav-',
  'nav/frame.css': 'nav-',
  'renderers/view-menu.css': 'vm-',
  'views/domain.css': 'dom-',
};

function styleSheets(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return styleSheets(path);
    return entry.name.endsWith('.css') ? [path] : [];
  });
}

/** The selectors of a style sheet, leaving out keyframes. */
function selectors(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const result: string[] = [];
  let depth = 0;
  let skipFrom: number | undefined;
  let start = 0;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (character === '{') {
      const prelude = text.slice(start, index).trim();
      if (prelude.startsWith('@keyframes')) skipFrom ??= depth;
      else if (!prelude.startsWith('@') && skipFrom === undefined)
        result.push(...prelude.split(',').map((item) => item.trim()));
      depth++;
      start = index + 1;
    } else if (character === '}') {
      depth--;
      if (skipFrom !== undefined && depth === skipFrom) skipFrom = undefined;
      start = index + 1;
    } else if (character === ';') {
      start = index + 1;
    }
  }
  return result;
}

describe('diagram style sheets', () => {
  const sheets = [
    'diagram',
    'graph',
    'flows',
    'data',
    'contracts',
    'deployment',
    'nav',
    'renderers',
  ].flatMap((part) => styleSheets(join(source, part)));

  it('are all known, with their prefix', () => {
    for (const sheet of sheets)
      expect(PREFIXES, relative(source, sheet)).toHaveProperty([
        relative(source, sheet).split('\\').join('/'),
      ]);
  });

  it('only style their own classes', () => {
    for (const sheet of sheets) {
      const name = relative(source, sheet).split('\\').join('/');
      const prefix = PREFIXES[name];
      if (prefix === undefined) continue;
      for (const selector of selectors(readFileSync(sheet, 'utf8'))) {
        expect(selector, `${name}: ${selector}`).toMatch(new RegExp(`\\.${prefix}[\\w-]`));
      }
    }
  });

  it('reads selectors and skips keyframes', () => {
    expect(
      selectors(
        '.a, .b:hover { x: 1; } @media (x) { .c .d { y: 2; } } @keyframes k { from { z: 0 } }',
      ),
    ).toEqual(['.a', '.b:hover', '.c .d']);
  });
});
