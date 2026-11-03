import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { connect, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LIKEC4_PAGE_CONTENT_SECURITY_POLICY } from '../likec4-policy.ts';
import { CONTENT_SECURITY_POLICY } from '../security.ts';
import { HOST, startServer } from '../serve.ts';

let port = 0;
let close = () => {};
const root = mkdtempSync(join(tmpdir(), 'domain-map-serve-'));

beforeAll(async () => {
  mkdirSync(join(root, 'site', 'assets'), { recursive: true });
  writeFileSync(join(root, 'site', 'index.html'), '<!doctype html><title>viewer</title>');
  writeFileSync(join(root, 'site', 'assets', 'app.js'), 'console.log(1);');
  writeFileSync(join(root, 'secret.txt'), 'outside the served directory');
  mkdirSync(join(root, 'likec4'), { recursive: true });
  writeFileSync(join(root, 'likec4', 'index.html'), '<!doctype html><title>likec4</title>');
  writeFileSync(join(root, 'likec4', 'views.json'), '{}');
  const server = await startServer({
    port: 0,
    root: join(root, 'site'),
    likec4: join(root, 'likec4'),
  });
  port = (server.address() as AddressInfo).port;
  close = () => server.close();
});

afterAll(() => {
  close();
  rmSync(root, { recursive: true, force: true });
});

function get(path: string, options: { host?: string; method?: string; port?: number } = {}) {
  const target = options.port ?? port;
  return new Promise<{ status: number; headers: Record<string, unknown>; body: string }>(
    (resolve, reject) => {
      const req = request(
        {
          host: HOST,
          port: target,
          path,
          method: options.method ?? 'GET',
          headers: { host: options.host ?? `${HOST}:${target}` },
        },
        (res) => {
          let body = '';
          res.on('data', (chunk) => (body += chunk));
          res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
        },
      );
      req.on('error', reject);
      req.end();
    },
  );
}

describe('loopback server', () => {
  it('serves the viewer with security headers', async () => {
    const response = await get('/');
    expect(response.status).toBe(200);
    expect(response.body).toContain('<title>viewer</title>');
    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
    expect(response.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['cache-control']).toBe('no-store');
    // Other sites' pages cannot reach the viewer; a learning app it opens can (ADR 0020).
    expect(response.headers['cross-origin-opener-policy']).toBe('same-origin-allow-popups');
    expect((await get('/assets/app.js')).headers['content-type']).toContain('text/javascript');
  });

  it('refuses requests addressed to other host names', async () => {
    expect((await get('/', { host: 'attacker.example' })).status).toBe(421);
    expect((await get('/', { host: `localhost:${port}` })).status).toBe(200);
  });

  it('never serves files outside its directory', async () => {
    expect((await get('/../secret.txt')).status).toBe(404);
    expect((await get('/%2e%2e/secret.txt')).status).toBe(404);
    expect((await get('/missing.js')).status).toBe(404);
  });

  it('only answers GET and HEAD', async () => {
    expect((await get('/', { method: 'POST' })).status).toBe(405);
    const head = await get('/', { method: 'HEAD' });
    expect([head.status, head.body]).toEqual([200, '']);
  });

  it('keeps the viewer policy, exactly, on every path outside the LikeC4 page', async () => {
    for (const path of ['/', '/assets/app.js', '/likec4x/', '/likec4/../index.html', '/missing']) {
      expect((await get(path)).headers['content-security-policy'], path).toBe(
        `${CONTENT_SECURITY_POLICY}; frame-ancestors 'none'`,
      );
    }
  });

  it('serves the LikeC4 page and its view index with the page policy', async () => {
    const page = await get('/likec4/');
    expect(page.body).toContain('<title>likec4</title>');
    expect(page.headers['content-security-policy']).toBe(
      `${LIKEC4_PAGE_CONTENT_SECURITY_POLICY}; frame-ancestors 'none'`,
    );
    expect((await get('/likec4/views.json')).status).toBe(200);
  });

  it('never serves files outside the LikeC4 directory', async () => {
    expect((await get('/likec4/%2e%2e/secret.txt')).status).toBe(404);
    expect((await get('/likec4/../secret.txt')).status).toBe(404);
  });
});

describe('loopback server without a LikeC4 page', () => {
  it('answers a question for the LikeC4 index with no content', async () => {
    const server = await startServer({ port: 0, root: join(root, 'site') });
    try {
      const other = (server.address() as AddressInfo).port;
      const index = await get('/likec4/views.json', { port: other });
      expect([index.status, index.body]).toEqual([204, '']);
      expect(index.headers['content-security-policy']).toBe(
        `${CONTENT_SECURITY_POLICY}; frame-ancestors 'none'`,
      );
      expect((await get('/likec4/', { port: other })).status).toBe(404);
    } finally {
      server.close();
    }
  });

  it('still answers a request that was arriving while it closed', async () => {
    const server = await startServer({ port: 0, root: join(root, 'site') });
    const other = (server.address() as AddressInfo).port;
    const socket = connect(other, HOST);
    try {
      await new Promise<void>((resolve) => socket.once('connect', () => resolve()));
      let answer = '';
      socket.on('data', (chunk) => (answer += chunk));
      // Half a request, then the server closes, then the rest of the request.
      socket.write(`GET / HTTP/1.1\r\nHost: ${HOST}:${other}\r\n`);
      await new Promise((resolve) => setTimeout(resolve, 50));
      server.close();
      socket.write('Connection: close\r\n\r\n');
      await new Promise((resolve) => socket.once('close', resolve));
      expect(answer).toMatch(/^HTTP\/1\.1 200 /);
    } finally {
      socket.destroy();
      server.closeAllConnections();
    }
  });
});
