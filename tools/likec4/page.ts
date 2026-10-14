import { createHash } from 'node:crypto';

/**
 * The policy of the LikeC4 page (ADR 0005): its scripts only by hash, inline styles, images and
 * fonts only from data: and blob:, no connections, no forms, no base URL, never eval.
 */
export function pagePolicy(scriptHashes: readonly string[]): string {
  return [
    "default-src 'none'",
    `script-src ${scriptHashes.map((hash) => `'${hash}'`).join(' ')}`,
    "style-src 'unsafe-inline'",
    'img-src data: blob:',
    'font-src data:',
    "connect-src 'none'",
    'worker-src blob:',
    "manifest-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
  ].join('; ');
}

export interface InlineScript {
  /** Where the content starts and ends in the page. */
  start: number;
  end: number;
  content: string;
}

/**
 * The inline scripts of a page, in order. A script ends at the first "</script" after it, as in
 * an HTML parser; bundlers write that sequence escaped inside scripts.
 */
export function inlineScripts(html: string): InlineScript[] {
  const scripts: InlineScript[] = [];
  const open = /<script\b[^>]*>/gi;
  // Searched case-insensitively in place: lowercasing the page could change its length.
  const close = /<\/script/gi;
  let match: RegExpExecArray | null;
  while ((match = open.exec(html)) !== null) {
    const start = match.index + match[0].length;
    close.lastIndex = start;
    const end = close.exec(html)?.index;
    if (end === undefined) break;
    if (!/\bsrc\s*=/i.test(match[0])) scripts.push({ start, end, content: html.slice(start, end) });
    open.lastIndex = end;
  }
  return scripts;
}

/**
 * Makes LikeC4's single-file page safe to serve next to the viewer: its own policy first in the
 * head, pinning every inline script by its hash; no referrer; the dataset's name as the title;
 * no icon link; and escaped replacement characters, which some hosts refuse in a page.
 */
export function hardenPage(html: string, options: { title: string }): string {
  const REPLACEMENT = String.fromCharCode(0xfffd);
  const ESCAPED = `${String.fromCharCode(92)}uFFFD`;
  const cleaned = html
    .replace(/<link rel="icon"[^>]*>/g, '')
    .split(REPLACEMENT)
    .join(ESCAPED)
    // A function inserts the title as it is: "$&" or "$'" in a dataset's name stay text.
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(options.title)}</title>`);
  const hashes = inlineScripts(cleaned).map(
    (script) => `sha256-${createHash('sha256').update(script.content, 'utf8').digest('base64')}`,
  );
  const head = cleaned.search(/<head[^>]*>/i);
  if (head < 0) throw new Error('The LikeC4 page has no <head>');
  const after = cleaned.indexOf('>', head) + 1;
  const meta = [
    `<meta http-equiv="Content-Security-Policy" content="${pagePolicy(hashes)}">`,
    '<meta name="referrer" content="no-referrer">',
  ].join('');
  return `${cleaned.slice(0, after)}${meta}${cleaned.slice(after)}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** A file URL up to its fragment or query, as LikeC4 writes them into the page. */
const FILE_URL = /file:\/\/\/[^"'`\s#?]*/g;

/**
 * LikeC4 records where each relative link points from the model's folder, as a file URL of the
 * machine that built the page, in its own encoding. Each one keeps only its last segment, in the
 * given folder, so that no path of the machine reaches the page and every build of a model
 * gives the same page. The links themselves stay relative.
 */
export function withModelFolder(html: string, folder: string): string {
  return html.replace(FILE_URL, (url) => `${folder}/${url.slice(url.lastIndexOf('/') + 1)}`);
}

/** File URLs in the page outside the given folder, which would name a folder of this machine. */
export function machinePaths(html: string, folder: string): string[] {
  return [...html.matchAll(/file:\/\/[^"'`\s]*/g)]
    .map((match) => match[0])
    .filter((url) => !url.startsWith(`${folder}/`));
}
