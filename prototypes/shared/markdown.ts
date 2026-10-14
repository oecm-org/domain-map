// From the structured contract view on archive/candidate/contract-custom, unchanged apart from this line.
/**
 * A small Markdown reader for descriptions and Markdown documents. It produces a structure
 * that is rendered as React elements, so no HTML from a document is ever interpreted.
 */
export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'strong'; children: Inline[] }
  | { kind: 'emphasis'; children: Inline[] }
  | { kind: 'link'; href: string; children: Inline[] };

export type Block =
  | { kind: 'heading'; level: number; content: Inline[] }
  | { kind: 'paragraph'; content: Inline[] }
  | { kind: 'list'; ordered: boolean; items: Inline[][] }
  | { kind: 'code'; text: string }
  | { kind: 'table'; header: Inline[][]; rows: Inline[][][] }
  | { kind: 'quote'; content: Inline[] }
  | { kind: 'rule' };

const INLINE =
  /(`[^`]+`)|(\[[^\]]+\]\([^)\s]+\))|(\*\*[^*]+\*\*)|(__[^_]+__)|(\*[^*\s][^*]*\*)|(_[^_\s][^_]*_)/g;

export function parseInline(text: string): Inline[] {
  const result: Inline[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    const token = match[0];
    const index = match.index;
    if (index > last) result.push({ kind: 'text', text: text.slice(last, index) });
    if (token.startsWith('`')) {
      result.push({ kind: 'code', text: token.slice(1, -1) });
    } else if (token.startsWith('[')) {
      const [, label = '', href = ''] = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token) ?? [];
      result.push({ kind: 'link', href, children: parseInline(label) });
    } else if (token.startsWith('**') || token.startsWith('__')) {
      result.push({ kind: 'strong', children: parseInline(token.slice(2, -2)) });
    } else {
      result.push({ kind: 'emphasis', children: parseInline(token.slice(1, -1)) });
    }
    last = index + token.length;
  }
  if (last < text.length) result.push({ kind: 'text', text: text.slice(last) });
  return result;
}

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => parseInline(cell.trim()));

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length > 0)
      blocks.push({ kind: 'paragraph', content: parseInline(paragraph.join(' ')) });
    paragraph = [];
  };

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? '';
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      flush();
      const code: string[] = [];
      while (index + 1 < lines.length && !(lines[index + 1] ?? '').trim().startsWith('```')) {
        code.push(lines[++index] ?? '');
      }
      index++;
      blocks.push({ kind: 'code', text: code.join('\n') });
      continue;
    }
    if (trimmed === '') {
      flush();
      continue;
    }
    const heading = /^(#{1,6})\s+(.*?)\s*#*$/.exec(trimmed);
    if (heading) {
      flush();
      blocks.push({
        kind: 'heading',
        level: heading[1]?.length ?? 1,
        content: parseInline(heading[2] ?? ''),
      });
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flush();
      blocks.push({ kind: 'rule' });
      continue;
    }
    const next = (lines[index + 1] ?? '').trim();
    if (trimmed.startsWith('|') && /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/.test(next)) {
      flush();
      const header = cells(trimmed);
      const rows: Inline[][][] = [];
      index++;
      while (index + 1 < lines.length && (lines[index + 1] ?? '').trim().startsWith('|')) {
        rows.push(cells(lines[++index] ?? ''));
      }
      blocks.push({ kind: 'table', header, rows });
      continue;
    }
    const item = /^([-*+]|\d+[.)])\s+(.*)$/.exec(trimmed);
    if (item) {
      flush();
      const ordered = /\d/.test(item[1] ?? '');
      const items: string[] = [item[2] ?? ''];
      while (index + 1 < lines.length) {
        const following = lines[index + 1] ?? '';
        const nextItem = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(following);
        if (nextItem) {
          items.push(nextItem[2] ?? '');
        } else if (following.trim() !== '' && /^\s+/.test(following)) {
          items[items.length - 1] += ` ${following.trim()}`;
        } else {
          break;
        }
        index++;
      }
      blocks.push({ kind: 'list', ordered, items: items.map(parseInline) });
      continue;
    }
    const quote = /^>\s?(.*)$/.exec(trimmed);
    if (quote) {
      flush();
      blocks.push({ kind: 'quote', content: parseInline(quote[1] ?? '') });
      continue;
    }
    paragraph.push(trimmed);
  }
  flush();
  return blocks;
}

/** Links open only to web addresses; anything else is shown as text. */
export function safeHref(href: string): string | undefined {
  return /^(https?:|mailto:)/i.test(href) ? href : undefined;
}
