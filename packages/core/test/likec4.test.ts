import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildModel,
  exportLikeC4,
  LIKEC4_COMPONENTS_PER_VIEW,
  LIKEC4_WAYS_PER_FLOW,
  likec4Name,
  likec4ViewHref,
  parseLikeC4Manifest,
  validateText,
  ViewerUrlError,
  type Dataset,
  type Flow,
  type Step,
} from '../src/index.ts';

const demoPath = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'examples',
  'demo',
  'wallet.oecm.yaml',
);
const demo = validateText(readFileSync(demoPath, 'utf8')).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const exported = exportLikeC4(buildModel(demo), { viewerUrl: '../#/?dataset=demo' });

/** The names of the dynamic views in an exported model, in order. */
function views(source: string): string[] {
  return [...source.matchAll(/^ {2}dynamic view (\w+) \{$/gm)].map((match) => match[1] ?? '');
}

/** The text of one view of an exported model. */
function view(source: string, name: string): string {
  const start = source.indexOf(`  dynamic view ${name} {\n`);
  if (start < 0) throw new Error(`no view ${name}`);
  return source.slice(start, source.indexOf('\n  }\n', start) + 5);
}

/** A flow with five choices in a row: 32 ways through it. */
function manyWays(id: string): Flow {
  return {
    id,
    name: 'Many ways',
    steps: [
      ...[1, 2, 3, 4, 5].map((n): Step => ({
        type: 'choice',
        id: `choice-${n}`,
        branches: [
          {
            condition: `Yes ${n}`,
            steps: [
              {
                type: 'action',
                id: `yes-${n}`,
                componentId: 'wallet-service',
                description: `Says yes ${n}.`,
              },
            ],
          },
          {
            condition: `No ${n}`,
            steps: [
              {
                type: 'action',
                id: `no-${n}`,
                componentId: 'wallet-service',
                description: `Says no ${n}.`,
              },
            ],
          },
        ],
      })),
    ] as [Step, ...Step[]],
  };
}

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

  it('draws no picture with more components than LikeC4 can lay out in reasonable time', () => {
    // The demo with a crowd of further services, all in the same place.
    const service = demo.components?.find((item) => item.id === 'wallet-service');
    const deployment = demo.deployments?.find((item) => item.id === 'wallet-production');
    if (!service || !deployment) throw new Error('the demo has a wallet service in production');
    const crowd = Array.from({ length: LIKEC4_COMPONENTS_PER_VIEW }, (_, n) => `crowd-${n}`);
    const large = structuredClone(demo);
    large.components = [
      ...(large.components ?? []),
      ...crowd.map((id) => ({ ...service, id, name: id })),
    ];
    large.deployments = [
      ...(large.deployments ?? []),
      ...crowd.map((id) => ({ ...deployment, id: `${id}-production`, componentId: id })),
    ];
    const { source, manifest, notes } = exportLikeC4(buildModel(large));
    expect(source).not.toContain('all_components');
    expect(manifest.views.all).toBeUndefined();
    expect(notes.join()).toContain('The picture of all components left out');
    expect(parseLikeC4Manifest(JSON.stringify(manifest), demo.dataset.id)).toEqual(manifest);

    const deploymentView = (name: string) => {
      const start = source.indexOf(`  deployment view ${name} {\n`);
      return start < 0 ? undefined : source.slice(start, source.indexOf('\n  }\n', start));
    };
    // The environment shows its places; what runs in a place has a view of its own.
    expect(manifest.views.environments['production']).toBe('deployment_production');
    expect(deploymentView('deployment_production')).toMatch(/include production, production\.\w+/);
    expect(deploymentView('deployment_production')).not.toContain('*');
    expect(deploymentView('deployment_production______payments_namespace')).toMatch(
      /title 'Production deployment: .+'\n[^]*include (production\.\S+), \1\.\*/,
    );
    // Nothing runs in the cloud account itself, and few enough run in staging.
    expect(deploymentView('deployment_production______cloud_account')).toBeUndefined();
    expect(deploymentView('deployment_staging')).toContain('include staging.**');
  });

  it('writes a dynamic view for every way through each flow, the usual way first', () => {
    const { source, manifest } = exported;
    for (const flow of demo.flows ?? []) {
      expect(manifest.views.flows[flow.id]).toBe(`flow_${likec4Name(flow.id)}`);
      expect(source).toContain(`dynamic view ${manifest.views.flows[flow.id]} {`);
    }
    const ways = (flow: string) => views(source).filter((name) => name.endsWith(`_${flow}`));
    expect(ways('top_up')).toEqual(
      ['flow_top_up', 2, 3, 4, 5, 6].map((way) =>
        typeof way === 'string' ? way : `flow_${way}_top_up`,
      ),
    );
    const usual = view(source, 'flow_top_up');
    expect(usual).toContain("title 'Add money from a card'");
    expect(usual).toContain('Ends successfully.');
    expect(view(source, 'flow_2_top_up')).toMatch(/title 'Add money from a card: [^']+'/);
  });

  it('gives every way of every flow a view name of its own', () => {
    const names = views(exported.source);
    expect(new Set(names).size).toBe(names.length);
    const odd: Dataset = {
      ...demo,
      flows: [...(demo.flows ?? []), { ...manyWays('n'), id: 'n' }, { ...manyWays('2'), id: '2' }],
    };
    const all = views(exportLikeC4(buildModel(odd)).source);
    expect(new Set(all).size).toBe(all.length);
  });

  it('draws requests, answers, actions and parallel branches as steps', () => {
    const usual = view(exported.source, 'flow_top_up');
    expect(usual).toContain(
      "customer_experience.web_wallet -> customer_experience.api_gateway 'Start top-up' {",
    );
    expect(usual).toContain(
      "customer_experience.web_wallet <- customer_experience.api_gateway 'Answer: Start top-up' {",
    );
    expect(usual).toMatch(/payments\.transfer_service -> payments\.transfer_service 'Waits for/);
    expect(usual).toMatch(/\n {4}parallel \{\n(?: {6}.*\n)+ {4}\}\n/);
    expect(usual).toContain("technology 'http'");
    expect(usual).toContain('Uses startTopUp.');
    expect(usual).toContain('Retried: up to 3 attempts');
  });

  it('says which way a step was reached and leads into a subflow’s own view', () => {
    const usual = view(exported.source, 'flow_top_up');
    expect(usual).toContain("notes 'Way taken: Approved.");
    expect(usual).toContain('navigateTo flow_book_journal_entry');
    expect(usual.match(/navigateTo/g)).toHaveLength(1);
  });

  it(`writes at most ${LIKEC4_WAYS_PER_FLOW} ways of a flow and says so`, () => {
    const branchy: Dataset = { ...demo, flows: [...(demo.flows ?? []), manyWays('many-ways')] };
    const result = exportLikeC4(buildModel(branchy));
    expect(views(result.source).filter((name) => name.endsWith('_many_ways'))).toHaveLength(
      LIKEC4_WAYS_PER_FLOW,
    );
    expect(result.notes).toContain(
      `1 flow has more than ${LIKEC4_WAYS_PER_FLOW} ways through it; only the first ` +
        `${LIKEC4_WAYS_PER_FLOW} became views`,
    );
    expect(exported.notes.join(' ')).not.toContain('ways through');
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
      flows: [...(demo.flows ?? [])].reverse(),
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
    expect(likec4Name('1x')).toBe('N_1x');
    expect(likec4Name('n-1x')).toBe('n_1x');
    expect(likec4Name('n_1x')).toBe('n__1x');
    const separated = ['a-b', 'a_b', 'a.b', 'a/b', 'a~b', 'a-b-c', 'a-b.c', 'a.b-c'];
    expect(new Set(separated.map(likec4Name)).size).toBe(separated.length);
    expect(likec4Name('orders/orders-api')).toBe('orders____orders_api');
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
    expect(view(exported.source, 'flow_2_top_up')).toContain(
      "link ../#/flow/top-up?dataset=demo 'Open in DomainMap'",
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
    expect(likec4ViewHref(exported.manifest.views.landscape)).toBe('#/view/index/');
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

  it('reads an index written before flows were exported, without flow views', () => {
    const { flows: _flows, ...older } = exported.manifest.views;
    const text = JSON.stringify({ ...exported.manifest, views: older });
    expect(parseLikeC4Manifest(text, 'wallet-demo')?.views.flows).toEqual({});
    const unsafe = JSON.stringify({
      ...exported.manifest,
      views: { ...older, flows: { 'top-up': 'flow/../x' } },
    });
    expect(parseLikeC4Manifest(unsafe, 'wallet-demo')).toBeUndefined();
  });

  it('does not answer for inherited keys', () => {
    const manifest = parseLikeC4Manifest(text, 'wallet-demo');
    expect(manifest?.views.components['constructor']).toBeUndefined();
  });
});
