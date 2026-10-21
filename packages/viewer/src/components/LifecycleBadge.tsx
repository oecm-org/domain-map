import type { Component } from '@domain-map/core';

const LIFECYCLE_TEXT = {
  deprecated: { label: 'deprecated', title: 'Still runs, but is being replaced or phased out' },
  retired: { label: 'retired', title: 'No longer runs; kept for its history' },
  peripheral: {
    label: 'peripheral',
    title: 'Supports the system without being part of its architecture',
  },
} as const;

/** What a component's lifecycle says about it, when it says something: retired first. */
export function lifecycleOf(
  component: Pick<Component, 'lifecycle' | 'peripheral'> | undefined,
): keyof typeof LIFECYCLE_TEXT | undefined {
  if (component?.lifecycle === 'retired') return 'retired';
  if (component?.lifecycle === 'deprecated') return 'deprecated';
  if (component?.peripheral) return 'peripheral';
  return undefined;
}

/**
 * That a component is deprecated, retired or peripheral, as a text badge; an active component
 * that is part of the architecture shows none.
 */
export function LifecycleBadge({
  component,
}: {
  component: Pick<Component, 'lifecycle' | 'peripheral'> | undefined;
}) {
  const state = lifecycleOf(component);
  if (!state) return null;
  const text = LIFECYCLE_TEXT[state];
  return (
    <span className="badges">
      <span
        className={`badge ${state === 'deprecated' ? 'badge-warning' : 'badge-muted'}`}
        title={text.title}
      >
        {text.label}
      </span>
    </span>
  );
}
