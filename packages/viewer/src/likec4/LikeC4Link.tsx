import { likec4ViewHref, parseLikeC4Manifest, type LikeC4Manifest } from '@domain-map/core';
import { useEffect, useState } from 'react';
import { useModel } from '../app/dataset.tsx';

/** Where a LikeC4 page built for the open dataset sits, next to the viewer (ADR 0005). */
const PAGE = './likec4/';

let index: Promise<string | undefined> | undefined;

/**
 * Reads the view index of a LikeC4 page served next to the viewer, once per page load. It is a
 * request to the viewer's own server; without a page, or when the viewer is opened as a file,
 * there is no index and no link.
 */
function readIndex(): Promise<string | undefined> {
  index ??= fetch(`${PAGE}views.json`, {
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
  })
    .then((response) => (response.ok ? response.text() : undefined))
    .then((text) => (text !== undefined && text.length < 1_000_000 ? text : undefined))
    .catch(() => undefined);
  return index;
}

function useLikeC4Manifest(): LikeC4Manifest | undefined {
  const { model } = useModel();
  const datasetId = model.dataset.dataset.id;
  const [manifest, setManifest] = useState<LikeC4Manifest>();
  useEffect(() => {
    let current = true;
    void readIndex().then((text) => {
      if (current && text !== undefined) setManifest(parseLikeC4Manifest(text, datasetId));
    });
    return () => {
      current = false;
    };
  }, [datasetId]);
  return manifest;
}

export type LikeC4Target =
  { kind: 'landscape' } | { kind: 'domain' | 'component' | 'environment' | 'flow'; id: string };

/** "Open in LikeC4", shown only when a LikeC4 page of the open dataset has a view of it. */
export function LikeC4Link({ target }: { target: LikeC4Target }) {
  const manifest = useLikeC4Manifest();
  if (!manifest) return null;
  const { views } = manifest;
  const view =
    target.kind === 'landscape'
      ? views.landscape
      : target.kind === 'domain'
        ? lookup(views.domains, target.id)
        : target.kind === 'component'
          ? lookup(views.components, target.id)
          : target.kind === 'flow'
            ? lookup(views.flows, target.id)
            : lookup(views.environments, target.id);
  if (view === undefined) return null;
  return (
    <a
      className="likec4-link"
      href={`${PAGE}${likec4ViewHref(view)}`}
      target="_blank"
      rel="noopener"
    >
      Open in LikeC4
    </a>
  );
}

function lookup(table: Readonly<Record<string, string>>, id: string): string | undefined {
  return Object.hasOwn(table, id) ? table[id] : undefined;
}
