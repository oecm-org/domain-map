import {
  componentVersions,
  coverageStatus,
  sourceAgeInDays,
  type Coverage,
  type CoverageStatus,
  type RunningVersion,
} from '@domain-map/core';
import type { ReactNode } from 'react';
import { useModel } from '../app/dataset.tsx';
import { useFilterContext } from '../app/filters.ts';
import { HoverCard } from './HoverCard.tsx';
import { ExternalLink, useHref } from './links.tsx';
import { ageText, repositoryLinks, sourceLabel } from './Sources.tsx';

export const COVERAGE_TEXT: Record<Coverage, { label: string; title: string; tone: string }> = {
  covered: { label: 'covered', title: 'Its own code or configuration was analyzed', tone: 'info' },
  partial: {
    label: 'partially covered',
    title: 'Described from indirect sources, such as its callers, contracts or documents',
    tone: 'muted',
  },
  uncovered: {
    label: 'uncovered',
    title: 'Known to exist, but nothing specific enough is known yet',
    tone: 'warning',
  },
};

/**
 * How well something is known, as a text badge; colors only reinforce the text. In lists only the
 * levels that call for attention show, so that covered things stay quiet.
 */
export function CoverageBadge({
  status,
  compact = false,
}: {
  status: Pick<CoverageStatus, 'coverage'>;
  compact?: boolean;
}) {
  const { coverage } = status;
  if (!coverage || (compact && coverage === 'covered')) return null;
  const text = COVERAGE_TEXT[coverage];
  return (
    <span className="badges">
      <HoverCard
        label={`What ${text.label} means`}
        trigger={(describedBy) => (
          <span className={`badge badge-${text.tone}`} aria-describedby={describedBy}>
            {text.label}
          </span>
        )}
      >
        {text.title}
      </HoverCard>
    </span>
  );
}

/**
 * The coverage of a component, as a chip that leads to its row in the inventory. Resting on it
 * opens what its description rests on, one fact a line: each source with its version, commit and
 * when it was read, and the versions that run, a version no source was read at marked.
 */
export function ComponentCoverageBadge({ id }: { id: string }) {
  const { model } = useModel();
  const { now } = useFilterContext();
  const href = useHref();
  const status = coverageStatus(model, id);
  if (!status.coverage) return null;
  const text = COVERAGE_TEXT[status.coverage];
  const versions = componentVersions(model, id);
  const newer = new Set(versions.newer);
  const links = new Map(
    status.sources.map((source) => [source.id, repositoryLinks(model, source)]),
  );
  const interactive = [...links.values()].some((item) => item.commit ?? item.version);
  const where = (running: RunningVersion) =>
    running.environmentId === undefined
      ? 'Everywhere'
      : (model.environments.get(running.environmentId)?.name ?? running.environmentId);
  return (
    <span className="badges">
      <HoverCard
        label={`How well ${model.components.get(id)?.name ?? id} is known`}
        interactive={interactive}
        trigger={(describedBy) => (
          <a
            className={`badge badge-${text.tone} badge-link`}
            href={href(['inventory'], { q: id })}
            aria-describedby={describedBy}
          >
            {text.label}
          </a>
        )}
      >
        <span className={`hovercard-title tone-${text.tone}`}>{text.label}</span>
        <span className="hovercard-lead">{text.title}.</span>
        {status.sources.map((source) => {
          const age = sourceAgeInDays(source, now);
          return (
            <dl key={source.id} className="hovercard-facts">
              <dt>Source</dt>
              <dd>{sourceLabel(model, source).replace(/\.$/, '')}</dd>
              {source.version !== undefined && (
                <>
                  <dt>Version</dt>
                  <dd>
                    <Linked href={links.get(source.id)?.version}>
                      <code className="hovercard-version">{source.version}</code>
                    </Linked>
                  </dd>
                </>
              )}
              {source.commit !== undefined && (
                <>
                  <dt>Commit</dt>
                  <dd>
                    <Linked href={links.get(source.id)?.commit}>
                      <code>{source.commit.slice(0, 12)}</code>
                    </Linked>
                  </dd>
                </>
              )}
              {source.capturedAt !== undefined && (
                <>
                  <dt>Read</dt>
                  <dd>
                    {source.capturedAt}
                    {age !== undefined && <span className="muted"> · {ageText(age)}</span>}
                  </dd>
                </>
              )}
            </dl>
          );
        })}
        {versions.running.length > 0 && (
          <dl className="hovercard-facts">
            <dt>Runs</dt>
            <dd>
              {versions.running.map((running, index) => (
                <span key={`${running.environmentId ?? ''}-${index}`} className="hovercard-run">
                  {where(running)}{' '}
                  <code
                    className={newer.has(running) ? 'hovercard-version-other' : 'hovercard-version'}
                    title={newer.has(running) ? 'No source was read at this version' : undefined}
                  >
                    {running.version}
                  </code>
                </span>
              ))}
            </dd>
          </dl>
        )}
        <span className="hovercard-hint">Opens its row in the inventory</span>
      </HoverCard>
    </span>
  );
}

/** A value that links to the repository where its host is known. */
function Linked({ href, children }: { href: string | undefined; children: ReactNode }) {
  return href ? <ExternalLink url={href}>{children}</ExternalLink> : children;
}
