#!/usr/bin/env node
// Serves the built viewer on the loopback interface only.
// Usage: node packages/viewer/serve.ts [--port 4173] [--dir <built viewer directory>]
//          [--likec4 <directory with a LikeC4 page>]
// Stop it with Ctrl+C.
import { readFile, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { LIKEC4_PAGE_CONTENT_SECURITY_POLICY } from './likec4-policy.ts';
import { CONTENT_SECURITY_POLICY } from './security.ts';

export const HOST = '127.0.0.1';

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.yaml': 'text/yaml; charset=utf-8',
  '.yml': 'text/yaml; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': `${CONTENT_SECURITY_POLICY}; frame-ancestors 'none'`,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  // Pages of other sites cannot reach the viewer's window, while a tab the viewer opens itself
  // stays reachable: a learning app it opens takes the glossary's terms that way (ADR 0020).
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cache-Control': 'no-store',
};

/** Where the LikeC4 page is served, next to the viewer (ADR 0005). */
export const LIKEC4_PATH = '/likec4/';
/** The view index of that page, which the viewer reads to offer its links. */
const LIKEC4_INDEX = `${LIKEC4_PATH}views.json`;

/** What changes for the LikeC4 page: only its policy. */
const LIKEC4_PAGE_HEADERS: Record<string, string> = {
  'Content-Security-Policy': `${LIKEC4_PAGE_CONTENT_SECURITY_POLICY}; frame-ancestors 'none'`,
};

/**
 * Starts the server; port 0 picks a free port. Resolves once it is listening. With `likec4`, a
 * directory holding a LikeC4 page is served under /likec4/ with the page's own policy.
 */
export function startServer(options: {
  port: number;
  root: string;
  likec4?: string;
}): Promise<Server> {
  const root = resolve(options.root);
  const likec4 = options.likec4 === undefined ? undefined : resolve(options.likec4);
  // The port is read once: a closing server has no address, while the requests of connections
  // still open are answered.
  let port = 0;
  const server = createServer((request, response) => {
    handle(request, response, root, likec4, port).catch(() => {
      send(response, 500, 'Internal error');
    });
  });
  return new Promise((resolvePromise, reject) => {
    server.once('error', reject);
    server.listen(options.port, HOST, () => {
      port = (server.address() as AddressInfo).port;
      resolvePromise(server);
    });
  });
}

async function handle(
  request: IncomingMessage,
  response: ServerResponse,
  viewerRoot: string,
  likec4Root: string | undefined,
  port: number,
) {
  // Requests must name this server; this blocks DNS rebinding from other web pages.
  const host = request.headers.host ?? '';
  if (host !== `${HOST}:${port}` && host !== `localhost:${port}`) {
    return send(response, 421, 'Misdirected request');
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    return send(response, 405, 'Method not allowed');
  }

  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(request.url ?? '/', `http://${host}`).pathname);
  } catch {
    return send(response, 400, 'Bad request');
  }
  if (pathname.includes('\0')) return send(response, 400, 'Bad request');

  // Without a LikeC4 page, the viewer's question for its index gets an empty answer instead of
  // an error, which browsers would log on every page load.
  if (likec4Root === undefined && pathname === LIKEC4_INDEX) {
    response.writeHead(204, SECURITY_HEADERS);
    return response.end();
  }

  // The URL parser has removed dot segments, so a path under /likec4/ stays under it.
  const page = likec4Root !== undefined && pathname.startsWith(LIKEC4_PATH);
  const root = page ? likec4Root : viewerRoot;
  const relativePath = page ? pathname.slice(LIKEC4_PATH.length) : pathname;
  let file = resolve(join(root, relativePath));
  if (file !== root && !file.startsWith(root + sep)) return send(response, 404, 'Not found');
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    const body = await readFile(file);
    response.writeHead(200, {
      ...SECURITY_HEADERS,
      ...(page ? LIKEC4_PAGE_HEADERS : {}),
      'Content-Type': CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': body.length,
    });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch {
    send(response, 404, 'Not found');
  }
}

function send(response: ServerResponse, status: number, message: string) {
  if (response.headersSent) return response.end();
  response.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
  response.end(message);
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      port: { type: 'string', default: '4173' },
      dir: { type: 'string', default: join(import.meta.dirname, 'dist') },
      likec4: { type: 'string' },
    },
  });
  try {
    await stat(join(values.dir, 'index.html'));
  } catch {
    process.stderr.write(`No built viewer in ${values.dir}. Run "npm run viewer:build" first.\n`);
    process.exit(1);
  }
  if (values.likec4 !== undefined) {
    try {
      await stat(join(values.likec4, 'index.html'));
    } catch {
      process.stderr.write(
        `No LikeC4 page in ${values.likec4}. Run "npm run likec4:build" first.\n`,
      );
      process.exit(1);
    }
  }
  startServer({
    port: Number(values.port),
    root: values.dir,
    ...(values.likec4 !== undefined ? { likec4: values.likec4 } : {}),
  })
    .then((server) => {
      const { port } = server.address() as AddressInfo;
      process.stdout.write(
        `DomainMap is running at http://${HOST}:${port}/ (press Ctrl+C to stop)\n`,
      );
      if (values.likec4 !== undefined)
        process.stdout.write(`The LikeC4 page is at http://${HOST}:${port}${LIKEC4_PATH}\n`);
      const stop = () => server.close(() => process.exit(0));
      process.on('SIGINT', stop);
      process.on('SIGTERM', stop);
    })
    .catch((error: NodeJS.ErrnoException) => {
      const reason =
        error.code === 'EADDRINUSE' ? `port ${values.port} is already in use` : error.message;
      process.stderr.write(`DomainMap could not start: ${reason}\n`);
      process.exit(1);
    });
}
