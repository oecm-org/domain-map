import type { Coverage, CoverageStatus } from '@domain-map/core';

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
