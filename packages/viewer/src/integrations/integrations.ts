import {
  parseIntegrations,
  readExportReply,
  type ExportMessage,
  type Integration,
} from '@domain-map/core';
import { useEffect, useState } from 'react';

/** The list of apps, next to the viewer's page (ADR 0020). */
const LIST = './integrations.json';

let list: Promise<Integration[]> | undefined;

/**
 * Reads the apps listed next to the viewer, once per page load. It is a request to the viewer's
 * own server; without the file, with an empty list, or when the viewer is opened as a file, there
 * are no apps and no buttons.
 */
function readIntegrations(): Promise<Integration[]> {
  list ??= fetch(LIST, { credentials: 'omit', redirect: 'error', cache: 'no-store' })
    .then((response) => (response.ok ? response.text() : ''))
    .then((text) =>
      text !== '' && text.length < 100_000 ? parseIntegrations(text).integrations : [],
    )
    .catch(() => []);
  return list;
}

export function useIntegrations(): readonly Integration[] {
  const [integrations, setIntegrations] = useState<readonly Integration[]>([]);
  useEffect(() => {
    let current = true;
    void readIntegrations().then((read) => {
      if (current) setIntegrations(read);
    });
    return () => {
      current = false;
    };
  }, []);
  return integrations;
}

export type SendStatus =
  | { kind: 'opening' }
  | { kind: 'sending' }
  | { kind: 'received' }
  | { kind: 'failed'; reason: string }
  | { kind: 'blocked' }
  | { kind: 'silent' };

/** How long the app may take to load, take the export and answer. */
const ANSWER_MS = 60_000;

/**
 * Opens the app's page in a new tab and hands it the export once the page says it is ready.
 * Only that tab is answered, and only on the host of the listed address, which may have moved
 * from http to https. Reports each step; the returned function stops listening.
 */
export function sendToIntegration(
  integration: Integration,
  message: ExportMessage,
  report: (status: SendStatus) => void,
): () => void {
  const host = new URL(integration.url).hostname;
  // Not "noopener": the page needs its opener to talk to.
  const tab = window.open(integration.url, '_blank');
  if (!tab) {
    report({ kind: 'blocked' });
    return () => undefined;
  }
  report({ kind: 'opening' });

  let sent = false;
  const stop = () => {
    window.removeEventListener('message', onMessage);
    window.clearTimeout(timer);
  };
  const onMessage = (event: MessageEvent) => {
    if (event.source !== tab || hostOf(event.origin) !== host) return;
    const reply = readExportReply(event.data);
    if (reply === undefined) return;
    if (reply.kind === 'ready') {
      if (sent) return;
      sent = true;
      tab.postMessage(message, event.origin);
      report({ kind: 'sending' });
      return;
    }
    stop();
    report(reply);
  };
  window.addEventListener('message', onMessage);
  const timer = window.setTimeout(() => {
    stop();
    report({ kind: 'silent' });
  }, ANSWER_MS);
  return stop;
}

function hostOf(origin: string): string | undefined {
  try {
    return new URL(origin).hostname;
  } catch {
    return undefined;
  }
}
