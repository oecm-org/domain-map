import {
  componentVersions,
  coverageStatus,
  type Coverage,
  type CoverageStatus,
  type DatasetModel,
  type RunningVersion,
} from '@domain-map/core';
import { useModel } from '../app/dataset.tsx';
import { useFilterContext } from '../app/filters.ts';
import { useHref } from './links.tsx';
import { sourceSummary } from './Sources.tsx';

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
      <span className={`badge badge-${text.tone}`} title={text.title}>
        {text.label}
      </span>
    </span>
  );
}

/** Where a version runs, in words: "Production runs 3.9.0". */
function runsText(model: DatasetModel, running: RunningVersion): string {
  const where =
    running.environmentId === undefined
      ? 'Every environment'
      : (model.environments.get(running.environmentId)?.name ?? running.environmentId);
  return `${where} runs ${running.version}`;
}

/**
 * The coverage of a component, as a link to its row in the inventory; on hover, what it rests on:
 * each source with its version and commit and when it was read. When a version runs that its
 * description was not read at, a second badge says that the description may be out of date.
 */
export function ComponentCoverageBadge({ id }: { id: string }) {
  const { model } = useModel();
  const { now } = useFilterContext();
  const href = useHref();
  const status = coverageStatus(model, id);
  const versions = componentVersions(model, id);
  const read = versions.described.map((item) => item.version).join(', ');
  const behind =
    versions.newer.length > 0
      ? `${versions.newer.map((item) => runsText(model, item)).join('; ')}; its description was read at ${read}.`
      : undefined;
  if (!status.coverage && !behind) return null;
  const text = status.coverage ? COVERAGE_TEXT[status.coverage] : undefined;
  const title = [
    text ? `${text.title}.` : '',
    ...status.sources.map((source) => `From ${sourceSummary(model, source, now)}.`),
    ...versions.running.map((item) => `${runsText(model, item)}.`),
    'Opens its row in the inventory.',
  ]
    .filter(Boolean)
    .join('\n');
  return (
    <span className="badges">
      {text && (
        <a
          className={`badge badge-${text.tone} badge-link`}
          href={href(['inventory'], { q: id })}
          title={title}
        >
          {text.label}
        </a>
      )}
      {behind && (
        <span className="badge badge-warning" title={behind}>
          may be out of date
        </span>
      )}
    </span>
  );
}
