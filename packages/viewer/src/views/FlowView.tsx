import { flattenSteps, type Step } from '@domain-map/core';
import { useEffect } from 'react';
import { useModel } from '../app/dataset.tsx';
import { navigate } from '../app/router.ts';
import { ComponentLink, PairLink, useHref } from '../components/links.tsx';
import { ContractLink } from '../contracts/links.tsx';
import { NotFound } from './NotFound.tsx';

/** A step-by-step walkthrough of one flow. */
export function FlowView({ id, stepId }: { id: string; stepId?: string }) {
  const { model } = useModel();
  const href = useHref();
  const flow = model.flows.get(id);

  useEffect(() => {
    if (stepId) document.getElementById(`step-${stepId}`)?.scrollIntoView({ block: 'center' });
  }, [stepId]);

  if (!flow) return <NotFound what={`flow '${id}'`} />;

  const entries = flattenSteps(flow.steps);
  const position = stepId ? entries.findIndex((entry) => entry.step.id === stepId) : -1;
  const previous = position > 0 ? entries[position - 1] : undefined;
  const next = position >= 0 ? entries[position + 1] : entries[0];
  const stepHref = (target: string) => href(['flow', flow.id, 'step', target]);

  return (
    <article aria-labelledby="flow-title">
      <nav className="breadcrumbs" aria-label="Breadcrumbs">
        <a href={href(['flows'])}>Flows</a>
      </nav>
      <header className="view-header">
        <h1 id="flow-title">{flow.name}</h1>
        {flow.description && <p className="lead">{flow.description}</p>}
        {flow.trigger && <p>Starts when: {flow.trigger}</p>}
        <p className="muted">
          A supported scenario derived from the dataset; it does not show a recorded execution.
        </p>
        <nav className="walkthrough" aria-label="Walkthrough">
          <button
            type="button"
            className="secondary"
            disabled={!previous}
            onClick={() => previous && navigate(stepHref(previous.step.id))}
          >
            Previous step
          </button>
          <span className="muted">
            {position >= 0
              ? `Step ${position + 1} of ${entries.length}`
              : `${entries.length} steps`}
          </span>
          <button
            type="button"
            className="secondary"
            disabled={!next}
            onClick={() => next && navigate(stepHref(next.step.id))}
          >
            {position >= 0 ? 'Next step' : 'Start walkthrough'}
          </button>
        </nav>
      </header>
      <StepList steps={flow.steps} flowId={flow.id} selected={stepId} />
    </article>
  );

  function StepList({
    steps,
    flowId,
    selected,
  }: {
    steps: readonly Step[];
    flowId: string;
    selected?: string;
  }) {
    return (
      <ol className="steps">
        {steps.map((step) => (
          <li
            key={step.id}
            id={`step-${step.id}`}
            className={step.id === selected ? 'step selected' : 'step'}
            aria-current={step.id === selected ? 'step' : undefined}
          >
            <StepBody step={step} flowId={flowId} selected={selected} />
          </li>
        ))}
      </ol>
    );
  }

  function StepBody({ step, flowId, selected }: { step: Step; flowId: string; selected?: string }) {
    const self = href(['flow', flowId, 'step', step.id]);
    const anchor = (
      <a className="step-anchor" href={self} aria-label={`Link to step ${step.id}`}>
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
            <p className="step-title">
              {anchor} <ComponentLink id={from} /> {'→'} <ComponentLink id={to} />:{' '}
              <strong>{interaction.name ?? interaction.id}</strong>
              {step.leg === 'response' ? <span className="muted"> (response)</span> : null}{' '}
              <span className="protocol">
                {interaction.protocol}, {interaction.pattern}
              </span>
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
              <Failure
                steps={step.onFailure.steps}
                description={step.onFailure.description}
                flowId={flowId}
                selected={selected}
              />
            )}
          </div>
        );
      }
      case 'action':
        return (
          <div>
            <p className="step-title">
              {anchor} <ComponentLink id={step.componentId} /> does:
            </p>
            <p>{step.description}</p>
            <StepMarks step={step} />
            {step.onFailure && (
              <Failure
                steps={step.onFailure.steps}
                description={step.onFailure.description}
                flowId={flowId}
                selected={selected}
              />
            )}
          </div>
        );
      case 'choice':
        return (
          <div>
            <p className="step-title">
              {anchor} Decision{step.description ? `: ${step.description}` : ''}
            </p>
            {step.branches.map((branch) => (
              <div key={branch.condition} className="branch">
                <p className="branch-label">If {branch.condition}:</p>
                <StepList steps={branch.steps} flowId={flowId} selected={selected} />
              </div>
            ))}
          </div>
        );
      case 'parallel':
        return (
          <div>
            <p className="step-title">
              {anchor} At the same time{step.description ? `: ${step.description}` : ''}
            </p>
            {step.branches.map((branch, index) => (
              <div key={index} className="branch">
                <p className="branch-label">{branch.name ?? `Branch ${index + 1}`}:</p>
                <StepList steps={branch.steps} flowId={flowId} selected={selected} />
              </div>
            ))}
          </div>
        );
      case 'wait':
        return (
          <div>
            <p className="step-title">
              {anchor} Waits{step.timeout ? ` (at most ${step.timeout})` : ''}:
            </p>
            <p>{step.description}</p>
            {step.onFailure && (
              <Failure
                steps={step.onFailure.steps}
                description={step.onFailure.description ?? 'If the wait times out'}
                flowId={flowId}
                selected={selected}
              />
            )}
          </div>
        );
      case 'subflow': {
        const target = model.flows.get(step.flowId);
        return (
          <p className="step-title">
            {anchor} Continues with the flow{' '}
            <a href={href(['flow', step.flowId])}>{target?.name ?? step.flowId}</a>
            {step.description ? `: ${step.description}` : ''}
          </p>
        );
      }
      case 'end':
        return (
          <p className={`step-title end end-${step.outcome}`}>
            {anchor} Ends: {step.outcome}
            {step.description ? `. ${step.description}` : ''}
          </p>
        );
    }
  }

  function Failure({
    steps,
    description,
    flowId,
    selected,
  }: {
    steps: readonly Step[];
    description?: string;
    flowId: string;
    selected?: string;
  }) {
    return (
      <div className="branch failure">
        <p className="branch-label">If it fails{description ? ` (${description})` : ''}:</p>
        <StepList steps={steps} flowId={flowId} selected={selected} />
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
