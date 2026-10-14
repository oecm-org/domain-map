import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildModel,
  exportLikeC4,
  likec4Name,
  likec4ViewHref,
  parseLikeC4Manifest,
  validateText,
  ViewerUrlError,
  type Dataset,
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
const demo = validateText(readFileSync(demoPath, 'utf8')).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const exported = exportLikeC4(buildModel(demo), { viewerUrl: '../#/?dataset=demo' });

describe('exportLikeC4', () => {
  it('writes the landscape, all components, and a view per domain, component and environment', () => {
    const { source, manifest } = exported;
    expect(source).toContain('view index {');
    expect(source).toContain('view all_components {');
    for (const domain of demo.domains ?? [])
      expect(source).toContain(`view ${manifest.views.domains[domain.id]} of `);
    for (const component of demo.components ?? [])
      expect(source).toContain(`view ${manifest.views.components[component.id]} of `);
    expect(Object.keys(manifest.views.environments).length).toBeGreaterThan(0);
    for (const name of Object.values(manifest.views.environments))
      expect(source).toContain(`deployment view ${name} {`);
  });

  it('writes no dynamic views of flows yet', () => {
    expect(exported.source).not.toContain('dynamic view');
  });

  it('gives the same text whatever order the dataset lists things in', () => {
    const reversed: Dataset = {
      ...demo,
      domains: [...(demo.domains ?? [])].reverse(),
      components: [...(demo.components ?? [])].reverse(),
      interactions: [...(demo.interactions ?? [])].reverse(),
      deployments: [...(demo.deployments ?? [])].reverse(),
      deploymentResources: [...(demo.deploymentResources ?? [])].reverse(),
      environments: [...(demo.environments ?? [])].reverse(),
    };
    expect(exportLikeC4(buildModel(reversed), { viewerUrl: '../#/?dataset=demo' }).source).toBe(
      exported.source,
    );
  });

  it('writes dataset text as plain single-line strings', () => {
    const tricky: Dataset = {
      ...demo,
      components: (demo.components ?? []).map((component) =>
        component.id === 'ledger-service'
          ? {
              ...component,
              name: "Ledger 'core'\\ \n link javascript:alert(1)",
              purpose:
                'See [the docs](https://example.com/x) and ![a chart](https://example.com/c.png)‮.',
            }
          : component,
      ),
    };
    const source = exportLikeC4(buildModel(tricky)).source;
    expect(source).toContain("'Ledger \\'core\\'\\\\ link javascript:alert(1)'");
    expect(source).toContain("description 'See the docs and a chart .'");
    expect(source).not.toContain('https://example.com');
    expect(source).not.toMatch(/[‪-‮]/);
  });

  it('maps every ID to a distinct LikeC4 name', () => {
    expect(likec4Name('ledger-service')).toBe('ledger_service');
    expect(likec4Name('1x')).toBe('n__1x');
    expect(likec4Name('n-1x')).toBe('n_1x');
    expect(likec4Name('model')).toBe('model_');
    expect(likec4Name('views')).toBe('views_');
    const ids = (demo.components ?? []).map((component) => component.id);
    expect(new Set(ids.map(likec4Name)).size).toBe(ids.length);
  });

  it('marks message and data relationships', () => {
    expect(exported.source).toContain('-[message]->');
    expect(exported.source).toContain('-[data]->');
  });

  it('links components, domains and environments to their viewer pages', () => {
    expect(exported.source).toContain(
      "link ../#/component/ledger-service?dataset=demo 'Open in DomainMap'",
    );
    expect(exported.source).toContain(
      "link ../#/?domain=payments&dataset=demo 'Open in DomainMap'",
    );
    expect(exported.source).toContain(
      "link ../#/?view=deployment&env=production&dataset=demo 'Open in DomainMap'",
    );
  });

  it('accepts http(s) URLs and relative paths for the viewer', () => {
    const model = buildModel(demo);
    expect(exportLikeC4(model, { viewerUrl: 'http://127.0.0.1:4173/' }).source).toContain(
      'link http://127.0.0.1:4173/#/component/ledger-service ',
    );
    expect(exportLikeC4(model, { viewerUrl: './' }).source).toContain(
      'link ./#/component/ledger-service ',
    );
  });

  it('refuses viewer URLs that are not http(s) or paths LikeC4 can read', () => {
    const model = buildModel(demo);
    for (const viewerUrl of [
      'javascript:alert(1)',
      ' JaVaScRiPt:alert(1)',
      'data:text/html,x',
      'file:///etc',
      '//example.com/',
      "../'x",
      '../#/component/x',
      // LikeC4 cannot read these as links.
      'index.html#/?dataset=demo',
      'viewer/',
      '..',
      '#/?dataset=demo',
      'http:example.com/',
    ])
      expect(() => exportLikeC4(model, { viewerUrl }), viewerUrl).toThrow(ViewerUrlError);
  });

  it('treats kinds named like built-in object members as unknown kinds', () => {
    const odd: Dataset = {
      ...demo,
      components: (demo.components ?? []).map((component, index) =>
        index < 3
          ? { ...component, kind: ['constructor', 'toString', '__proto__'][index] ?? '' }
          : component,
      ),
    };
    odd.deploymentResources = (demo.deploymentResources ?? []).map((resource, index) =>
      index === 0 ? { ...resource, kind: 'constructor' } : resource,
    );
    // An environment without deployments has no view, whatever its ID.
    odd.environments = [
      ...(demo.environments ?? []),
      { id: 'constructor', name: 'Constructor', kind: 'other' },
    ];
    const { source } = exportLikeC4(buildModel(odd));
    expect(source).not.toContain('native code');
    expect(source).not.toContain('include constructor.**');
    expect(source).not.toContain('other_0');
    expect(source).toMatch(/element other_1 \{/);
  });

  it('suffixes every keyword of the LikeC4 grammar', () => {
    for (const word of ['order', 'notes', 'size', 'line', 'rank', 'from', 'head', 'tail', 'icons'])
      expect(likec4Name(word)).toBe(`${word}_`);
  });

  it('writes no links without a viewer URL', () => {
    expect(exportLikeC4(buildModel(demo)).source).not.toContain('link ');
  });

  it('nests subdomains in their parent domain', () => {
    const nested: Dataset = {
      ...demo,
      domains: [...(demo.domains ?? []), { id: 'payouts', name: 'Payouts', parentId: 'payments' }],
      components: (demo.components ?? []).map((component) =>
        component.id === 'risk-service' ? { ...component, domainId: 'payouts' } : component,
      ),
    };
    const source = exportLikeC4(buildModel(nested)).source;
    expect(source).toContain('view component_risk_service of payments.payouts.risk_service {');
  });

  it('gives unknown component kinds their own element kind', () => {
    const odd: Dataset = {
      ...demo,
      components: (demo.components ?? []).map((component) =>
        component.id === 'risk-service' ? { ...component, kind: 'rules-engine' } : component,
      ),
    };
    const source = exportLikeC4(buildModel(odd)).source;
    expect(source).toContain("element other_1 {\n    notation 'rules-engine'");
    expect(source).toContain("risk_service = other_1 'Risk service'");
  });
});

describe('the view index', () => {
  const text = JSON.stringify(exported.manifest);

  it('describes the views it wrote', () => {
    expect(exported.manifest.datasetId).toBe('wallet-demo');
    expect(exported.manifest.views.landscape).toBe('index');
    expect(likec4ViewHref(exported.manifest.views.all)).toBe('#/view/all_components/');
  });

  it('is read back for the dataset it belongs to', () => {
    expect(parseLikeC4Manifest(text, 'wallet-demo')).toEqual(exported.manifest);
  });

  it('is refused for another dataset, another version, unsafe names or bad JSON', () => {
    expect(parseLikeC4Manifest(text, 'other')).toBeUndefined();
    expect(
      parseLikeC4Manifest(
        text.replace('"manifestVersion":1', '"manifestVersion":2'),
        'wallet-demo',
      ),
    ).toBeUndefined();
    expect(
      parseLikeC4Manifest(text.replace('"index"', '"index/../x"'), 'wallet-demo'),
    ).toBeUndefined();
    expect(parseLikeC4Manifest('{', 'wallet-demo')).toBeUndefined();
  });

  it('does not answer for inherited keys', () => {
    const manifest = parseLikeC4Manifest(text, 'wallet-demo');
    expect(manifest?.views.components['constructor']).toBeUndefined();
  });
});
