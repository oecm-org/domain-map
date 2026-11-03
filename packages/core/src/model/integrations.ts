import { GLOSSARY_LEVELS, GLOSSARY_SCOPES } from './glossary.ts';

/**
 * Apps that take the glossary's terms to learn them with, listed in the viewer's
 * integrations.json (ADR 0020). Each one receives one of the sheets the glossary also downloads,
 * by the export protocol below, in a tab of its own that the viewer opens.
 */

/** The sheets of the glossary an app can take: those of its two downloads. */
export const GLOSSARY_EXPORT_FORMATS = ['flashcards', 'quiz'] as const;
export type GlossaryExportFormat = (typeof GLOSSARY_EXPORT_FORMATS)[number];

export interface Integration {
  /** The app's name, shown as "Open in <title>". */
  title: string;
  /** The page of the app that receives an export, an http or https address. */
  url: string;
  /** The sheet the app takes. */
  format: GlossaryExportFormat;
}

/** The longest title shown, and the most apps listed. */
const MAX_TITLE = 60;
const MAX_INTEGRATIONS = 20;

/**
 * The apps of an integrations.json, with a sentence for each entry left out. A file that is not
 * a list of apps gives no app and one problem.
 */
export function parseIntegrations(text: string): {
  integrations: Integration[];
  problems: string[];
} {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { integrations: [], problems: ['not JSON'] };
  }
  const list = (value as { integrations?: unknown } | null)?.integrations;
  if (!Array.isArray(list))
    return { integrations: [], problems: ['expected an object with an "integrations" list'] };

  const integrations: Integration[] = [];
  const problems: string[] = [];
  list.forEach((entry: unknown, index) => {
    const problem = integrationProblem(entry);
    if (problem !== undefined) problems.push(`integrations[${index}]: ${problem}`);
    else if (integrations.length >= MAX_INTEGRATIONS)
      problems.push(`integrations[${index}]: more than ${MAX_INTEGRATIONS} apps`);
    else {
      const { title, url, format } = entry as Integration;
      integrations.push({ title: title.trim(), url, format });
    }
  });
  return { integrations, problems };
}

function integrationProblem(entry: unknown): string | undefined {
  if (typeof entry !== 'object' || entry === null) return 'expected an object';
  const { title, url, format } = entry as Record<string, unknown>;
  if (typeof title !== 'string' || title.trim() === '' || title.length > MAX_TITLE)
    return `title must be a text of 1 to ${MAX_TITLE} characters`;
  if (typeof url !== 'string' || !isWebAddress(url)) return 'url must be an http or https address';
  if (!GLOSSARY_EXPORT_FORMATS.includes(format as GlossaryExportFormat))
    return `format must be one of ${GLOSSARY_EXPORT_FORMATS.join(', ')}`;
  return undefined;
}

function isWebAddress(text: string): boolean {
  try {
    const url = new URL(text);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.username === '';
  } catch {
    return false;
  }
}

/**
 * The export protocol, version 1. The viewer opens the app's page as a new tab; the page says it
 * is ready, the viewer answers with the export, and the page says whether it took it:
 *
 *   page   → viewer  { type: 'domain-map:ready', version: 1 }
 *   viewer → page    { type: 'domain-map:export', version: 1, format, dataset, title, csv }
 *   page   → viewer  { type: 'domain-map:received', version: 1 }
 *                  or { type: 'domain-map:failed', version: 1, reason }
 */
export const EXPORT_PROTOCOL_VERSION = 1;

export interface ExportMessage {
  type: 'domain-map:export';
  version: typeof EXPORT_PROTOCOL_VERSION;
  format: GlossaryExportFormat;
  /** The dataset the terms come from; an app lists its exports under the name. */
  dataset: { id: string; name: string };
  /** Which terms were exported; sending the same dataset and title again replaces them. */
  title: string;
  /** The sheet as comma-separated values, exactly as the glossary downloads it. */
  csv: string;
}

export type ExportReply =
  { kind: 'ready' } | { kind: 'received' } | { kind: 'failed'; reason: string };

/** A message of an app as a reply of the protocol, or undefined for anything else. */
export function readExportReply(data: unknown): ExportReply | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const { type, version, reason } = data as Record<string, unknown>;
  if (version !== EXPORT_PROTOCOL_VERSION) return undefined;
  if (type === 'domain-map:ready') return { kind: 'ready' };
  if (type === 'domain-map:received') return { kind: 'received' };
  if (type === 'domain-map:failed')
    return {
      kind: 'failed',
      reason:
        typeof reason === 'string' && reason.trim() !== ''
          ? reason.trim().slice(0, 300)
          : 'no reason given',
    };
  return undefined;
}

/** What the glossary shows, as a short title: the filters in use, or "All terms". */
export function glossaryExportTitle(selection: {
  words?: string;
  topics?: readonly string[];
  scope?: string;
  level?: string;
  /** The name of the domain, system or component the terms concern. */
  concerns?: string;
}): string {
  const parts = [
    selection.topics?.length ? selection.topics.join(', ') : undefined,
    GLOSSARY_SCOPES.find((grade) => grade.id === selection.scope)?.label,
    GLOSSARY_LEVELS.find((grade) => grade.id === selection.level)?.label,
    selection.concerns,
    selection.words?.trim() ? `"${selection.words.trim()}"` : undefined,
  ].filter((part): part is string => part !== undefined && part !== '');
  return parts.length > 0 ? parts.join(' · ') : 'All terms';
}
