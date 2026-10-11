import { componentLabel } from '@domain-map/core';
import type { ReactNode } from 'react';
import { useModel } from '../app/dataset.tsx';
import { buildHash, useRoute } from '../app/router.ts';

/** A link to another view that keeps the current filters. */
export function useHref() {
  const { params } = useRoute();
  return (segments: readonly string[], extra?: Record<string, string | undefined>) =>
    buildHash(segments, params, extra);
}

export function ComponentLink({ id, children }: { id: string; children?: ReactNode }) {
  const { model } = useModel();
  const href = useHref();
  const label = componentLabel(model, id);
  return (
    <a href={href(['component', id])} className="component-link" title={label.purpose || undefined}>
      {children ?? label.name}
    </a>
  );
}

export function PairLink({
  first,
  second,
  children,
}: {
  first: string;
  second: string;
  children: ReactNode;
}) {
  const href = useHref();
  return <a href={href(['pair', first, second])}>{children}</a>;
}

/** External links open only when clicked, in a new tab, without a referrer. */
export function ExternalLink({ url, children }: { url: string; children: ReactNode }) {
  if (!/^(https?:\/\/|mailto:)/i.test(url)) return <>{children}</>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="external-link">
      {children}
    </a>
  );
}

export function KindBadge({ kind }: { kind: string }) {
  return <span className={`kind kind-${kind.replace(/[^a-z0-9-]/g, '')}`}>{kind}</span>;
}
