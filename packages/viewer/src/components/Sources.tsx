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

/**
 * Where the repository of a source shows its commit and its version, for the hosts whose
 * addresses are known: GitHub, GitLab, Bitbucket and Azure DevOps. The version is shown as a tag
 * of that name. Nothing for other hosts, as their addresses would be guessed.
 */
export function repositoryLinks(
  model: DatasetModel,
  source: Source,
): { commit?: string; version?: string } {
  const url = source.repositoryId ? model.repositories.get(source.repositoryId)?.url : undefined;
  if (!url) return {};
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return {};
  }
  const base = url.replace(/\/+$/, '').replace(/\.git$/, '');
  const commit = source.commit === undefined ? undefined : encodeURIComponent(source.commit);
  const version = source.version === undefined ? undefined : encodeURIComponent(source.version);
  const pick = (commitPath: (id: string) => string, versionPath: (tag: string) => string) => ({
    ...(commit !== undefined ? { commit: `${base}${commitPath(commit)}` } : {}),
    ...(version !== undefined ? { version: `${base}${versionPath(version)}` } : {}),
  });
  if (host.includes('github'))
    return pick(
      (id) => `/commit/${id}`,
      (tag) => `/tree/${tag}`,
    );
  if (host.includes('gitlab'))
    return pick(
      (id) => `/-/commit/${id}`,
      (tag) => `/-/tree/${tag}`,
    );
  if (host.includes('bitbucket'))
    return pick(
      (id) => `/commits/${id}`,
      (tag) => `/src/${tag}`,
    );
  if (host === 'dev.azure.com' || host.endsWith('.visualstudio.com'))
    return pick(
      (id) => `/commit/${id}`,
      (tag) => `?version=GT${tag}`,
    );
  return {};
}

/** A source's commit, short, linked to it where the repository's host is known. */
export function SourceCommit({ model, source }: { model: DatasetModel; source: Source }) {
  if (source.commit === undefined) return null;
  const href = repositoryLinks(model, source).commit;
  const code = <code title={source.commit}>{source.commit.slice(0, 12)}</code>;
  return href ? <ExternalLink url={href}>{code}</ExternalLink> : code;
}

/** The version a source was read at, linked to its tag where the repository's host is known. */
export function SourceVersion({ model, source }: { model: DatasetModel; source: Source }) {
  if (source.version === undefined) return null;
  const href = repositoryLinks(model, source).version;
  const code = <code>{source.version}</code>;
  return href ? <ExternalLink url={href}>{code}</ExternalLink> : code;
}

/** One line about a source: what it is, its version and commit, and when it was read. */
export function sourceSummary(model: DatasetModel, source: Source, now: Date): string {
  const age = sourceAgeInDays(source, now);
  return [
    sourceLabel(model, source).replace(/\.$/, ''),
    source.version !== undefined ? ` ${source.version}` : '',
    source.commit !== undefined ? ` at ${source.commit.slice(0, 12)}` : '',
    source.capturedAt !== undefined
      ? `, read ${source.capturedAt}${age !== undefined ? ` (${ageText(age)})` : ''}`
      : '',
  ].join('');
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
            {source.version && (
              <>
                {' '}
                <SourceVersion model={model} source={source} />
              </>
            )}
            {source.commit && (
              <>
                {' '}
                at <SourceCommit model={model} source={source} />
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
