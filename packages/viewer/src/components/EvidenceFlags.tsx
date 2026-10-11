import type { EvidenceFlag } from '@domain-map/core';

const FLAG_TEXT: Partial<Record<EvidenceFlag, [label: string, title: string, tone: string]>> = {
  unresolved: ['unresolved', 'Known to exist, but not identified', 'warning'],
  outdated: ['outdated', 'The evidence is older than the dataset allows', 'warning'],
  contradicted: ['contradicted', 'Sources disagree', 'danger'],
  inferred: ['inferred', 'Deduced, for example by analysis', 'warning'],
  asserted: ['asserted', 'Stated by a person without further evidence', 'warning'],
};

/** Compact flags for lists: only the ones that call for attention. */
export function EvidenceFlags({ flags }: { flags: readonly EvidenceFlag[] }) {
  const shown = flags.filter((flag) => FLAG_TEXT[flag] !== undefined);
  if (shown.length === 0) return null;
  return (
    <span className="badges">
      {shown.map((flag) => {
        const [label, title, tone] = FLAG_TEXT[flag] ?? [flag, flag, 'muted'];
        return (
          <span key={flag} className={`badge badge-${tone}`} title={title}>
            {label}
          </span>
        );
      })}
    </span>
  );
}
