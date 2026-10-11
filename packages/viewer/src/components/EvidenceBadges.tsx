import type { EvidenceStatus } from '@domain-map/core';

const BASIS_TEXT: Record<string, string> = {
  observed: 'Seen in a running system or an export',
  declared: 'Stated in code or configuration',
  documented: 'Stated in documentation',
  inferred: 'Deduced, for example by analysis',
  asserted: 'Stated by a person without further evidence',
};

/** Evidence status as text badges; colors only reinforce the text. */
export function EvidenceBadges({
  status,
  compact = false,
}: {
  status: EvidenceStatus;
  compact?: boolean;
}) {
  const badges: { key: string; label: string; title: string; tone: string }[] = [];
  if (status.unresolved) {
    badges.push({
      key: 'unresolved',
      label: 'unresolved',
      title: 'Known to exist, but not identified',
      tone: 'warning',
    });
  }
  if (status.evidence.length === 0) {
    if (!compact)
      badges.push({
        key: 'none',
        label: 'no evidence',
        title: 'No evidence recorded',
        tone: 'muted',
      });
  } else {
    if (status.strongestBasis) {
      badges.push({
        key: 'basis',
        label: status.strongestBasis,
        title: BASIS_TEXT[status.strongestBasis] ?? status.strongestBasis,
        tone:
          status.strongestBasis === 'inferred' || status.strongestBasis === 'asserted'
            ? 'warning'
            : 'info',
      });
    }
    if (status.confidence && !compact) {
      badges.push({
        key: 'confidence',
        label: `${status.confidence} confidence`,
        title: 'How certain the producer is; separate from how recent the evidence is',
        tone: status.confidence === 'low' ? 'warning' : 'muted',
      });
    }
  }
  if (status.outdated) {
    badges.push({
      key: 'outdated',
      label: 'outdated',
      title: `Last confirmed ${status.lastObservedAt ?? 'long ago'}`,
      tone: 'warning',
    });
  }
  if (status.contradicted) {
    badges.push({
      key: 'contradicted',
      label: 'contradicted',
      title: 'Sources disagree',
      tone: 'danger',
    });
  }
  if (badges.length === 0) return null;
  return (
    <span className="badges">
      {badges.map((badge) => (
        <span key={badge.key} className={`badge badge-${badge.tone}`} title={badge.title}>
          {badge.label}
        </span>
      ))}
    </span>
  );
}
