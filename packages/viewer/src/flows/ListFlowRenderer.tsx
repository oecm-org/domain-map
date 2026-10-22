import { findStep, flowPhases, type Step } from '@domain-map/core';
import { useEffect } from 'react';
import { useModel } from '../app/dataset.tsx';
import { ComponentLink, PairLink, useHref } from '../components/links.tsx';
import { PresenceNote } from '../components/Presence.tsx';
import { ContractLink } from '../contracts/links.tsx';
import {
  FLOW_RENDERER_API_VERSION,
  type FlowRenderer,
  type FlowRendererProps,
} from './renderer.ts';

/**
 * Draws a flow as nested lists, branches and failure paths included. It is the accessible
 * equivalent of every flow view.
 */
function ListFlow({ flow, selected: key, stepHref }: FlowRendererProps) {
  const { model } = useModel();
  const href = useHref();
  // A step inside an inlined subflow is shown on its subflow step.
  const selected =
    key === undefined || !key.includes('.') || findStep(model, flow, key)?.flow === flow
      ? key
      : key.slice(0, key.indexOf('.'));

  useEffect(() => {
    if (selected) document.getElementById(`step-${selected}`)?.scrollIntoView({ block: 'center' });
  }, [selected]);
  // With phases, each phase is named over the step it starts with.
  const starts = new Map(
    flowPhases(flow)?.phases.map((phase, index) => [phase.startStepId, { phase, index }]),
  );

  return <StepList steps={flow.steps} />;

  function StepList({ steps }: { steps: readonly Step[] }) {
    return (
      <ol className="steps">
        {steps.map((step) => (
          <li
            key={step.id}
            id={`step-${step.id}`}
            className={step.id === selected ? 'step selected' : 'step'}
            aria-current={step.id === selected ? 'step' : undefined}
            data-step-key={step.id}
          >
            {starts.has(step.id) && (
              <p className="step-phase">
                Phase {(starts.get(step.id)?.index ?? 0) + 1}: {starts.get(step.id)?.phase.name}
              </p>
            )}
            <StepBody step={step} />
          </li>
        ))}
      </ol>
    );
  }

  function StepBody({ step }: { step: Step }) {
    const self = stepHref(step.id);
    const anchor = (
      <a
        className="step-anchor"
        href={self}
        aria-label={`Link to step ${step.id}`}
        data-step-target
      >
        #
      </a>
    );
    switch (step.type) {
      case 'interaction': {
        const interaction = model.interactions.get(step.interactionId);
        if (!interaction) return <p>Unknown interaction {step.interactionId}</p>;
        const from = step.leg === 'response' ? interaction.targetId : interaction.sourceId;
        const to = step.leg === 'response' ? interaction.sourceId : interaction.targetId;
        return (
          <div>
            <p className="step-title" data-step-label>
              {anchor} <ComponentLink id={from} /> {'→'} <ComponentLink id={to} />:{' '}
              <strong>{interaction.name ?? interaction.id}</strong>
              {step.leg === 'response' ? <span className="muted"> (response)</span> : null}{' '}
              <span className="protocol">
                {interaction.protocol}, {interaction.pattern}
              </span>
              <PresenceNote element={step} />
            </p>
            {step.description && <p>{step.description}</p>}
            <StepMarks step={step} />
            <p className="step-links">
              {interaction.targets?.map((target, index) => (
                <span key={index}>
                  Operation: <ContractLink target={target} from={self.replace(/^#/, '')} />{' '}
                </span>
              ))}
              <PairLink first={interaction.sourceId} second={interaction.targetId}>
                all between these two
              </PairLink>
            </p>
            {step.onFailure && (
              <Failure steps={step.onFailure.steps} description={step.onFailure.description} />
            )}
          </div>
        );
      }
      case 'action':
        return (
          <div>
            <p className="step-title" data-step-label>
              {anchor} <ComponentLink id={step.componentId} /> does:
              <PresenceNote element={step} />
            </p>
            <p>{step.description}</p>
            <StepMarks step={step} />
            {step.onFailure && (
              <Failure steps={step.onFailure.steps} description={step.onFailure.description} />
            )}
          </div>
        );
      case 'choice':
        return (
          <div>
            <p className="step-title" data-step-label>
              {anchor} Decision{step.description ? `: ${step.description}` : ''}
              <PresenceNote element={step} />
            </p>
            {step.branches.map((branch) => (
              <div key={branch.condition} className="branch">
                <p className="branch-label">If {branch.condition}:</p>
                <StepList steps={branch.steps} />
              </div>
            ))}
          </div>
        );
      case 'parallel':
        return (
          <div>
            <p className="step-title" data-step-label>
              {anchor} At the same time{step.description ? `: ${step.description}` : ''}
              <PresenceNote element={step} />
            </p>
            {step.branches.map((branch, index) => (
              <div key={index} className="branch">
                <p className="branch-label">{branch.name ?? `Branch ${index + 1}`}:</p>
                <StepList steps={branch.steps} />
              </div>
            ))}
          </div>
        );
      case 'wait':
        return (
          <div>
            <p className="step-title" data-step-label>
              {anchor} Waits{step.timeout ? ` (at most ${step.timeout})` : ''}:
              <PresenceNote element={step} />
            </p>
            <p>{step.description}</p>
            {step.onFailure && (
              <Failure
                steps={step.onFailure.steps}
                description={step.onFailure.description ?? 'If the wait times out'}
              />
            )}
          </div>
        );
      case 'subflow': {
        const target = model.flows.get(step.flowId);
        return (
          <p className="step-title" data-step-label>
            {anchor} Continues with the flow{' '}
            <a href={href(['flow', step.flowId])}>{target?.name ?? step.flowId}</a>
            {step.description ? `: ${step.description}` : ''}
            <PresenceNote element={step} />
          </p>
        );
      }
      case 'end':
        return (
          <p className={`step-title end end-${step.outcome}`} data-step-label>
            {anchor} Ends: {step.outcome}
            {step.description ? `. ${step.description}` : ''}
            <PresenceNote element={step} />
          </p>
        );
    }
  }

  function Failure({ steps, description }: { steps: readonly Step[]; description?: string }) {
    return (
      <div className="branch failure">
        <p className="branch-label">If it fails{description ? ` (${description})` : ''}:</p>
        <StepList steps={steps} />
      </div>
    );
  }
}

function StepMarks({ step }: { step: Step }) {
  const marks: string[] = [];
  if ('asyncBoundary' in step && step.asyncBoundary)
    marks.push('continues asynchronously after this step');
  if ('retry' in step && step.retry) {
    const parts = [
      step.retry.maxAttempts ? `up to ${step.retry.maxAttempts} attempts` : undefined,
      step.retry.backoff,
    ].filter(Boolean);
    marks.push(`retried${parts.length ? `: ${parts.join(', ')}` : ''}`);
  }
  if (marks.length === 0) return null;
  return (
    <p className="badges">
      {marks.map((mark) => (
        <span key={mark} className="badge badge-muted">
          {mark}
        </span>
      ))}
    </p>
  );
}

export const listFlowRenderer: FlowRenderer = {
  id: 'list',
  label: 'List',
  apiVersion: FLOW_RENDERER_API_VERSION,
  Component: ListFlow,
};
