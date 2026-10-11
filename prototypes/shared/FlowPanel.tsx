import type { Flow } from '@domain-map/core';
import type { ReactNode } from 'react';
import { model, slotOf } from './data.ts';
import './details.css';
import './flows.css';
import { flows, type StepFacts } from './flows.ts';

/** What kind of step it is, in words a reader recognizes. */
export function stepKind(facts: StepFacts): string {
  switch (facts.type) {
    case 'interaction':
      return facts.response ? 'Answer' : facts.synchronous ? 'Request' : 'Message';
    case 'action':
      return 'Work inside one component';
    case 'choice':
      return 'Decision';
    case 'parallel':
      return 'At the same time';
    case 'wait':
      return 'Waits';
    case 'subflow':
      return 'Runs another flow';
    case 'end':
      return 'End';
  }
}

export function componentName(id: string | undefined): string {
  return id ? (model.components.get(id)?.name ?? id) : '';
}

/** The flow picker of every flow prototype. */
export function FlowPicker({ flowId, onChange }: { flowId: string; onChange(id: string): void }) {
  return (
    <label className="flow-picker">
      <span>Flow</span>
      <select id="flow-pick" value={flowId} onChange={(event) => onChange(event.target.value)}>
        {flows.map((flow) => (
          <option key={flow.id} value={flow.id}>
            {flow.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Previous and next step, with where you are. */
export function StepNav({
  index,
  count,
  onMove,
  children,
}: {
  index: number | undefined;
  count: number;
  onMove(index: number): void;
  children?: ReactNode;
}) {
  const at = index ?? -1;
  return (
    <div className="step-nav" role="group" aria-label="Steps">
      <button type="button" disabled={at <= 0} onClick={() => onMove(Math.max(0, at - 1))}>
        ‹ Previous
      </button>
      {children}
      <button
        type="button"
        disabled={at >= count - 1}
        onClick={() => onMove(Math.min(count - 1, at + 1))}
      >
        Next ›
      </button>
      <span className="step-count">
        {at >= 0 ? `Step ${at + 1} of ${count}` : `${count} steps`}
      </span>
    </div>
  );
}

/** The flow and the selected step: the same facts in every flow prototype. */
export function FlowPanel({
  flow,
  step,
  number,
  context,
  onOpenFlow,
  children,
}: {
  flow: Flow;
  step: StepFacts | undefined;
  number?: number;
  /** Where the step sits: the branches taken, a parallel branch, a subflow. */
  context?: string[];
  onOpenFlow?(id: string): void;
  children?: ReactNode;
}) {
  return (
    <aside className="details flow-panel" aria-label="Details">
      <div className="details-body">
        <header>
          <p className="details-meta">Flow</p>
          <h2 className="flow-title">{flow.name}</h2>
        </header>
        {flow.trigger && (
          <p className="flow-trigger">
            <span>Starts when</span> {flow.trigger}
          </p>
        )}
        {flow.description && <p className="details-purpose">{flow.description}</p>}
        {children}
        {step ? (
          <StepDetails step={step} number={number} context={context} onOpenFlow={onOpenFlow} />
        ) : (
          <p className="details-empty-inline">
            Select a step, or go through them with Next and the arrow keys.
          </p>
        )}
      </div>
    </aside>
  );
}

function StepDetails({
  step,
  number,
  context,
  onOpenFlow,
}: {
  step: StepFacts;
  number: number | undefined;
  context: string[] | undefined;
  onOpenFlow: ((id: string) => void) | undefined;
}) {
  return (
    <section className="flow-step" aria-live="polite">
      <h3>{number === undefined ? 'This step' : `Step ${number}`}</h3>
      <p className="flow-step-kind">
        <span
          className={`step-badge step-${step.type}${step.outcome ? ` outcome-${step.outcome}` : ''}`}
        >
          {stepKind(step)}
        </span>
        {step.protocol && <span className="chip">{step.protocol}</span>}
      </p>
      <p className="flow-step-title">{step.title}</p>
      {context && context.length > 0 && <p className="flow-step-context">{context.join(' › ')}</p>}
      {(step.from || step.actor) && (
        <p className="flow-step-parties">
          <Party id={step.from ?? step.actor} />
          {step.to && (
            <>
              <span aria-hidden="true"> → </span>
              <span className="visually-hidden"> to </span>
              <Party id={step.to} />
            </>
          )}
        </p>
      )}
      {step.description && step.description !== `${step.title}.` && (
        <p className="details-purpose">{step.description}</p>
      )}
      {step.operations.length > 0 && (
        <div>
          <h4>Operation</h4>
          <ul className="details-plain">
            {step.operations.map((operation) => (
              <li key={operation}>
                <code>{operation}</code>
              </li>
            ))}
          </ul>
        </div>
      )}
      {step.branches && (
        <div>
          <h4>{step.type === 'choice' ? 'Ways it can go' : 'Branches'}</h4>
          <ul className="details-plain">
            {step.branches.map((branch) => (
              <li key={branch}>{branch}</li>
            ))}
          </ul>
        </div>
      )}
      <ul className="flow-step-notes">
        {step.retry && <li>Retried: {step.retry}.</li>}
        {step.timeout && <li>Gives up after {step.timeout}.</li>}
        {step.failure && <li>If it fails: {step.failure}.</li>}
        {step.async && <li>The rest continues in the background.</li>}
      </ul>
      {step.subflowId && onOpenFlow && (
        <p className="details-actions">
          <button
            type="button"
            className="details-button"
            onClick={() => step.subflowId && onOpenFlow(step.subflowId)}
          >
            Open this flow
          </button>
        </p>
      )}
    </section>
  );
}

function Party({ id }: { id: string | undefined }) {
  if (!id) return null;
  return (
    <span className="party">
      <span className={`party-dot s${slotOf(id)}`} aria-hidden="true" />
      {componentName(id)}
    </span>
  );
}
