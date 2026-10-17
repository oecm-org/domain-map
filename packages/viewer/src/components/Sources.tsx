import { sourceAgeInDays, type DatasetModel } from '@domain-map/core';
import type { Source } from '@domain-map/schema';
import { ExternalLink } from './links.tsx';

/** What a source is, in a few words: the repository and path, or its description. */
export function sourceLabel(model: DatasetModel, source: Source): string {
  if (source.repositoryId) {
    const name = model.repositories.get(source.repositoryId)?.name ?? source.repositoryId;
    return source.path ? `${name}/${source.path}` : name;
  }
  if (source.documentId) return model.documents.get(source.documentId)?.name ?? source.documentId;
  return source.description ?? source.id;
}

/** How long ago, in words a reader takes in at a glance. */
export function ageText(days: number): string {
  if (days < 1) return 'today';
  if (days < 2) return 'yesterday';
  if (days < 60) return `${days} days ago`;
  const months = Math.round(days / 30.4);
  return months < 24 ? `${months} months ago` : `${Math.round(days / 365)} years ago`;
}

/** The sources a description rests on: what each is, the commit, and when it was read. */
export function SourceList({
  model,
  sources,
  now,
}: {
  model: DatasetModel;
  sources: readonly Source[];
  now: Date;
}) {
  if (sources.length === 0) return null;
  return (
    <ul className="sources">
      {sources.map((source) => {
        const age = sourceAgeInDays(source, now);
        // The date follows the label, so a description's full stop goes.
        const label = sourceLabel(model, source).replace(/\.$/, '');
        return (
          <li key={source.id}>
            {source.url ? <ExternalLink url={source.url}>{label}</ExternalLink> : label}
            {source.commit && (
              <>
                {' '}
                at <code>{source.commit}</code>
              </>
            )}
            {source.capturedAt && (
              <span className="muted">
                , read {source.capturedAt}
                {age !== undefined ? ` (${ageText(age)})` : ''}
              </span>
            )}
            {source.description && source.repositoryId && (
              <span className="muted"> {source.description}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
