import type { FlowPhases, StepKey } from '@domain-map/core';

/**
 * The main stages of a flow's story, from the trial extension x-phases, above the drawing. Each
 * leads to the phase's first step in the walkthrough; a phase the shown way does not reach leads
 * to its first step, and so to a way that reaches it.
 */
export function PhaseStrip({
  phases,
  keys,
  current,
  stepHref,
}: {
  phases: FlowPhases;
  /** The walkthrough's steps, in its order. */
  keys: readonly StepKey[];
  /** The phase of the selected step. */
  current: number | undefined;
  stepHref(key: StepKey): string;
}) {
  const firstKey = new Map<number, StepKey>();
  for (const key of keys) {
    const index = phases.phaseOf(key);
    if (index !== undefined && !firstKey.has(index)) firstKey.set(index, key);
  }
  const shown = current === undefined ? undefined : phases.phases[current];

  return (
    <nav className="phases" aria-label="Phases">
      <ol className="phase-list">
        {phases.phases.map((phase, index) => {
          const reached = firstKey.get(index);
          const state =
            index === current
              ? 'current'
              : reached === undefined
                ? 'elsewhere'
                : current !== undefined && index < current
                  ? 'past'
                  : 'ahead';
          return (
            <li key={phase.id} className={`phase phase-${state}`}>
              <a
                href={stepHref(reached ?? phase.startStepId)}
                aria-current={index === current ? 'step' : undefined}
                title={
                  reached === undefined
                    ? 'Not on the way shown; this leads to a way that reaches it.'
                    : phase.description
                }
              >
                <span className="phase-number">{index + 1}</span>
                <span className="phase-name">{phase.name}</span>
              </a>
            </li>
          );
        })}
      </ol>
      <p className="phase-note" aria-live="polite">
        {shown
          ? shown.description
            ? `${shown.name}: ${shown.description}`
            : shown.name
          : 'The main stages of this flow. Choose one to start there.'}
      </p>
    </nav>
  );
}
