import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { EXIT, run } from '../src/cli.ts';

const root = join(import.meta.dirname, '..', '..', '..');
const example = (path: string) => join(root, 'examples', path);

function cli(...args: string[]) {
  let stdout = '';
  let stderr = '';
  const code = run(args, {
    stdout: (text) => (stdout += text),
    stderr: (text) => (stderr += text),
  });
  return { code, stdout, stderr };
}

describe('domain-map validate', () => {
  it('accepts a valid model', () => {
    const result = cli('validate', example('minimal/minimal.oecm.yaml'));
    expect(result.code).toBe(EXIT.ok);
    expect(result.stdout).toContain('valid (0 errors, 0 warnings)');
  });

  it('reports problems with file positions and codes', () => {
    const result = cli('validate', example('diagnostics/duplicate-id.yaml'));
    expect(result.code).toBe(EXIT.problems);
    expect(result.stdout).toMatch(/duplicate-id\.yaml:9:3 {2}error {2}.+\[duplicate-id\]/);
    expect(result.stdout).toMatch(/see .+duplicate-id\.yaml:6:3/);
  });

  it('prints JSON', () => {
    const result = cli(
      'validate',
      example('diagnostics/unknown-reference.yaml'),
      '--format',
      'json',
    );
    const output = JSON.parse(result.stdout);
    expect(output.valid).toBe(false);
    expect(output.summary).toEqual({ errors: 1, warnings: 0, infos: 0 });
    expect(output.diagnostics[0]).toMatchObject({ code: 'unknown-reference', line: 9, column: 29 });
  });

  it('fails on warnings only with --strict', () => {
    const file = example('diagnostics/self-interaction.yaml');
    expect(cli('validate', file).code).toBe(EXIT.ok);
    expect(cli('validate', file, '--strict').code).toBe(EXIT.problems);
  });

  it('compares with the previous revision', () => {
    const result = cli(
      'validate',
      example('diagnostics/removed-id.yaml'),
      '--previous',
      example('diagnostics/removed-id.previous.yaml'),
    );
    expect(result.code).toBe(EXIT.ok);
    expect(result.stdout).toContain("component 'legacy-worker' from the previous revision");
  });

  it('rejects wrong usage and unreadable files', () => {
    expect(cli('frobnicate', 'file.yaml').code).toBe(EXIT.usage);
    expect(cli('validate').code).toBe(EXIT.usage);
    expect(cli('validate', 'file.yaml', '--format', 'xml').code).toBe(EXIT.usage);
    expect(cli('validate', 'file.yaml', '--colour').code).toBe(EXIT.usage);
    const missing = cli('validate', example('missing.yaml'));
    expect(missing.code).toBe(EXIT.usage);
    expect(missing.stderr).toContain('cannot read');
  });

  it('prints help', () => {
    const result = cli('--help');
    expect(result.code).toBe(EXIT.ok);
    expect(result.stdout).toContain('Usage:');
  });
});

describe('domain-map export likec4', () => {
  const output = mkdtempSync(join(tmpdir(), 'domain-map-likec4-'));
  afterAll(() => rmSync(output, { recursive: true, force: true }));
  const demo = example('demo/wallet.oecm.yaml');

  it('writes a LikeC4 model and an index of its views', () => {
    const target = join(output, 'plain');
    const result = cli('export', 'likec4', demo, '--output', target);
    expect(result.code).toBe(EXIT.ok);
    const model = readFileSync(join(target, 'wallet-demo.c4'), 'utf8');
    expect(model).toContain('specification {');
    expect(model).not.toContain('link ');
    const views = JSON.parse(readFileSync(join(target, 'views.json'), 'utf8'));
    expect(views.datasetId).toBe('wallet-demo');
    expect(views.views.components['ledger-service']).toBe('component_ledger_service');
  });

  it('links elements to their viewer pages when given a viewer URL', () => {
    const target = join(output, 'linked');
    const result = cli(
      'export',
      'likec4',
      demo,
      '--output',
      target,
      '--viewer-url',
      '../#/?dataset=demo',
    );
    expect(result.code).toBe(EXIT.ok);
    const model = readFileSync(join(target, 'wallet-demo.c4'), 'utf8');
    expect(model).toContain("link ../#/component/ledger-service?dataset=demo 'Open in DomainMap'");
  });

  it('refuses a directory that holds another LikeC4 model, and updates its own', () => {
    const target = join(output, 'shared');
    expect(cli('export', 'likec4', demo, '--output', target).code).toBe(EXIT.ok);
    expect(cli('export', 'likec4', demo, '--output', target).code).toBe(EXIT.ok);
    const other = cli('export', 'likec4', example('minimal/minimal.oecm.yaml'), '--output', target);
    expect(other.code).toBe(EXIT.usage);
    expect(other.stderr).toContain('already holds another LikeC4 model (wallet-demo.c4)');
  });

  it('refuses a directory with a LikeC4 model of any extension, also in a subfolder', () => {
    for (const file of ['team.likec4', 'team.like-c4', 'source/other.c4']) {
      const target = join(output, `with-${file.replace(/[^a-z]/g, '-')}`);
      mkdirSync(join(target, 'source'), { recursive: true });
      writeFileSync(join(target, file), 'model {}\n');
      const result = cli('export', 'likec4', demo, '--output', target);
      expect(result.code, file).toBe(EXIT.usage);
      expect(result.stderr, file).toContain(`already holds another LikeC4 model (${file})`);
    }
  });

  it('refuses viewer URLs that are not http(s) or relative', () => {
    for (const url of [
      'javascript:alert(1)',
      'data:text/html,x',
      'file:///etc',
      '//example.com/',
    ]) {
      const result = cli(
        'export',
        'likec4',
        demo,
        '--output',
        join(output, 'refused'),
        '--viewer-url',
        url,
      );
      expect(result.code, url).toBe(EXIT.usage);
    }
    expect(existsSync(join(output, 'refused'))).toBe(false);
  });

  it('writes nothing for an invalid model', () => {
    const target = join(output, 'invalid');
    const result = cli(
      'export',
      'likec4',
      example('diagnostics/duplicate-id.yaml'),
      '--output',
      target,
    );
    expect(result.code).toBe(EXIT.problems);
    expect(existsSync(target)).toBe(false);
  });

  it('rejects a missing or unknown export format and a missing --output', () => {
    expect(cli('export').code).toBe(EXIT.usage);
    expect(cli('export', 'mermaid', demo, '--output', output).code).toBe(EXIT.usage);
    expect(cli('export', 'likec4', demo).code).toBe(EXIT.usage);
  });

  it('names the command and its options in the help', () => {
    const help = cli('--help').stdout;
    expect(help).toContain('export likec4 <model> --output <directory>');
    expect(help).not.toContain('bundle');
    expect(help).toContain('--viewer-url');
  });
});

describe('domain-map site', () => {
  const work = mkdtempSync(join(tmpdir(), 'domain-map-site-'));
  afterAll(() => rmSync(work, { recursive: true, force: true }));
  const viewer = join(work, 'viewer');
  mkdirSync(join(viewer, 'assets'), { recursive: true });
  writeFileSync(
    join(viewer, 'index.html'),
    '<head><meta name="domainmap-dataset" content="" /></head><body>viewer</body>',
  );
  writeFileSync(join(viewer, 'assets', 'app.js'), 'console.log(1);');
  writeFileSync(join(viewer, 'assets', 'wallet.oecm-AbC12_x.yaml'), 'a demo');
  const minimal = example('minimal/minimal.oecm.yaml');
  const site = (output: string, ...more: string[]) =>
    cli('site', minimal, '--output', output, '--viewer', viewer, ...more);

  it('writes the viewer with the model it opens, without the demos', () => {
    const output = join(work, 'plain');
    const result = site(output);
    expect(result.code).toBe(EXIT.ok);
    expect(result.stdout).toContain(`Wrote ${output}`);
    expect(readFileSync(join(output, 'index.html'), 'utf8')).toContain(
      '<meta name="domainmap-dataset" content="dataset.json" />',
    );
    const model = JSON.parse(readFileSync(join(output, 'dataset.json'), 'utf8'));
    expect(model.oecm).toBe('1.0');
    expect(existsSync(join(output, 'assets', 'app.js'))).toBe(true);
    expect(existsSync(join(output, 'assets', 'wallet.oecm-AbC12_x.yaml'))).toBe(false);
  });

  it('lists the learning apps of --integrations next to the viewer', () => {
    const output = join(work, 'integrations');
    const list = join(work, 'apps.json');
    writeFileSync(
      list,
      JSON.stringify({
        integrations: [{ title: 'Quiz', url: 'https://quiz.example.com/receive', format: 'quiz' }],
      }),
    );
    expect(site(output, '--integrations', list).code).toBe(EXIT.ok);
    expect(JSON.parse(readFileSync(join(output, 'integrations.json'), 'utf8'))).toEqual({
      integrations: [{ title: 'Quiz', url: 'https://quiz.example.com/receive', format: 'quiz' }],
    });
  });

  it('refuses an --integrations file with an entry it cannot use', () => {
    const output = join(work, 'bad-integrations');
    const list = join(work, 'bad-apps.json');
    writeFileSync(
      list,
      JSON.stringify({
        integrations: [{ title: 'Quiz', url: 'ftp://quiz.example.com/', format: 'quiz' }],
      }),
    );
    const result = site(output, '--integrations', list);
    expect(result.code).toBe(EXIT.usage);
    expect(result.stderr).toContain('integrations[0]: url must be an http or https address');
    expect(existsSync(output)).toBe(false);
  });

  it('writes the model as JSON, with its embedded documents', () => {
    const output = join(work, 'tour');
    const tour = example('feature-tour/feature-tour.oecm.yaml');
    expect(cli('site', tour, '--output', output, '--viewer', viewer).code).toBe(EXIT.ok);
    const model = JSON.parse(readFileSync(join(output, 'dataset.json'), 'utf8'));
    expect(Object.values(model.documents).every((item) => 'content' in (item as object))).toBe(
      true,
    );
  });

  it('replaces a site written before and keeps hidden entries', () => {
    const output = join(work, 'again');
    expect(site(output).code).toBe(EXIT.ok);
    mkdirSync(join(output, '.git'));
    writeFileSync(join(output, 'assets', 'stale.js'), 'old');
    expect(site(output).code).toBe(EXIT.ok);
    expect(existsSync(join(output, '.git'))).toBe(true);
    expect(existsSync(join(output, 'assets', 'stale.js'))).toBe(false);
    expect(existsSync(join(output, 'dataset.json'))).toBe(true);
  });

  it('keeps the site written before when the model has errors', () => {
    const output = join(work, 'kept');
    expect(site(output).code).toBe(EXIT.ok);
    const result = cli(
      'site',
      example('diagnostics/duplicate-id.yaml'),
      '--output',
      output,
      '--viewer',
      viewer,
    );
    expect(result.code).toBe(EXIT.problems);
    expect(existsSync(join(output, 'dataset.json'))).toBe(true);
  });

  it('refuses a directory with other files', () => {
    const output = join(work, 'other');
    mkdirSync(output);
    writeFileSync(join(output, 'notes.txt'), 'mine');
    const result = site(output);
    expect(result.code).toBe(EXIT.usage);
    expect(result.stderr).toContain('holds other files');
    expect(readFileSync(join(output, 'notes.txt'), 'utf8')).toBe('mine');
  });

  it('refuses a viewer that is missing or cannot be given a model', () => {
    expect(site(join(work, 'none'), '--viewer', join(work, 'missing')).stderr).toContain(
      'no built viewer',
    );
    const old = join(work, 'old-viewer');
    mkdirSync(old);
    writeFileSync(join(old, 'index.html'), '<head></head>');
    const result = cli('site', minimal, '--output', join(work, 'none'), '--viewer', old);
    expect(result.code).toBe(EXIT.usage);
    expect(result.stderr).toContain('no DomainMap viewer of this version');
  });

  it('serves a LikeC4 page next to the viewer', () => {
    const likec4 = join(work, 'likec4-page');
    mkdirSync(likec4);
    writeFileSync(join(likec4, 'index.html'), 'likec4');
    const output = join(work, 'with-likec4');
    expect(site(output, '--likec4', likec4).code).toBe(EXIT.ok);
    expect(readFileSync(join(output, 'likec4', 'index.html'), 'utf8')).toBe('likec4');
    expect(site(join(work, 'no-likec4'), '--likec4', join(work, 'missing')).code).toBe(EXIT.usage);
  });

  it('needs --output', () => {
    expect(cli('site', minimal, '--viewer', viewer).code).toBe(EXIT.usage);
  });
});

describe('executable', () => {
  it('runs with plain node', () => {
    const result = spawnSync(
      process.execPath,
      [join(root, 'packages/cli/src/main.ts'), 'validate', example('minimal/minimal.oecm.yaml')],
      { encoding: 'utf8' },
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('valid');
  });
});
