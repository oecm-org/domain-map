import {
  EXPORT_PROTOCOL_VERSION,
  flashcardRows,
  glossaryExportTitle,
  quizRows,
  toCsv,
  type ExportMessage,
  type Integration,
} from '@domain-map/core';
import type { GlossaryTerm } from '@domain-map/schema';
import { Fragment, useEffect, useRef, useState } from 'react';
import { useModel } from '../app/dataset.tsx';
import { sendToIntegration, useIntegrations, type SendStatus } from './integrations.ts';

/**
 * "Open in" for each learning app listed next to the viewer (ADR 0020), after the glossary's
 * downloads, and what became of the last terms sent. It loads with the glossary, after its first
 * paint, and shows nothing while no app is listed.
 */
export default function LearningApps({
  shown,
  all,
  selection,
}: {
  shown: readonly GlossaryTerm[];
  all: readonly GlossaryTerm[];
  selection: Parameters<typeof glossaryExportTitle>[0];
}) {
  const { model } = useModel();
  const integrations = useIntegrations();
  const [sending, setSending] = useState<{ title: string; status: SendStatus }>();
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);

  const openIn = (integration: Integration) => {
    stop.current?.();
    const rows = integration.format === 'quiz' ? quizRows(shown, all) : flashcardRows(shown);
    const message: ExportMessage = {
      type: 'domain-map:export',
      version: EXPORT_PROTOCOL_VERSION,
      format: integration.format,
      dataset: { id: model.dataset.dataset.id, name: model.dataset.dataset.name },
      title: glossaryExportTitle(selection),
      csv: toCsv(rows),
    };
    stop.current = sendToIntegration(integration, message, (status) =>
      setSending({ title: integration.title, status }),
    );
  };

  return (
    <>
      {integrations.map((integration) => (
        <Fragment key={`${integration.format} ${integration.url}`}>
          {' · '}
          <button
            type="button"
            className="link-button"
            title={`Opens ${new URL(integration.url).host} in a new tab and hands it the terms shown`}
            disabled={integration.format === 'quiz' && all.length < 2}
            onClick={() => openIn(integration)}
          >
            Open in {integration.title}
            <span aria-hidden="true"> ↗</span>
          </button>
        </Fragment>
      ))}
      {sending && (
        <>
          {' · '}
          <span className="muted">{sendingText(sending.title, sending.status)}</span>
        </>
      )}
    </>
  );
}

/** What became of the terms sent to an app, in a sentence. */
function sendingText(title: string, status: SendStatus): string {
  switch (status.kind) {
    case 'opening':
      return `Opening ${title}…`;
    case 'sending':
      return `Handing the terms to ${title}…`;
    case 'received':
      return `${title} has the terms.`;
    case 'failed':
      return `${title} could not take the terms: ${status.reason}`;
    case 'blocked':
      return `The browser did not open ${title}; allow pop-ups here, or download the sheet.`;
    case 'silent':
      return `${title} did not answer; download the sheet instead.`;
  }
}
