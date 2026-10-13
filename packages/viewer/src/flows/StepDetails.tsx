import type { Flow, StepFacts } from '@domain-map/core';
import { useModel } from '../app/dataset.tsx';
import { ComponentLink, PairLink, useHref } from '../components/links.tsx';
import { ContractLink } from '../contracts/links.tsx';
import './flows.css';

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

/**
 * The selected step of a flow, with the same facts in every flow view: who talks to whom, how,
 * what can go wrong, and links to the documented operations, to everything between the two
 * components and to a subflow. Without a selection it says where the flow starts.
 */
export function StepDetails({
  flow,
  facts,
  number,
  from,
}: {
  flow: Flow;
  /** The selected step, if any. */
  facts: StepFacts | undefined;
  /** Its place in the walkthrough. */
  number?: number;
  /** The address of the selected step without "#", where an operation page links back to. */
  from: string;
}) {
  const { model } = useModel();
  const href = useHref();

  if (!facts) {
    return (
      <section className="flow-details" aria-label="Step">
        <p className="flow-details-hint">
          Select a step, or go through the flow with Start walkthrough. The arrow keys move between
          steps.
        </p>
        {flow.trigger && (
          <p>
            <span className="flow-details-label">Starts when</span> {flow.trigger}
          </p>
        )}
      </section>
    );
  }

  const subflow = facts.subflowId === undefined ? undefined : model.flows.get(facts.subflowId);
  const notes = [
    facts.type === 'interaction' && !facts.response
      ? facts.synchronous
        ? 'Waits for the answer.'
        : 'Does not wait for an answer.'
      : undefined,
    facts.retry ? `Retried: ${facts.retry}.` : undefined,
    facts.timeout ? `Gives up after ${facts.timeout}.` : undefined,
    facts.failure ? `If it fails: ${facts.failure}.` : undefined,
    facts.async ? 'The rest continues in the background.' : undefined,
  ].filter((note): note is string => note !== undefined);

  return (
    <section className="flow-details" aria-label="Step" aria-live="polite">
      <h2 className="flow-details-number">
        {number === undefined ? 'This step' : `Step ${number}`}
      </h2>
      <p className="flow-details-kind">
        <span
          className={`flow-kind flow-kind-${facts.type}${facts.outcome ? ` flow-outcome-${facts.outcome}` : ''}`}
        >
          {stepKind(facts)}
        </span>
        {facts.protocol && <span className="flow-protocol">{facts.protocol}</span>}
      </p>
      <p className="flow-details-title">{facts.title}</p>
      {(facts.from || facts.actor) && (
        <p className="flow-details-parties">
          <ComponentLink id={facts.from ?? facts.actor ?? ''} />
          {facts.to && (
            <>
              {' → '}
              <ComponentLink id={facts.to} />
            </>
          )}
        </p>
      )}
      {facts.description && facts.description !== `${facts.title}.` && <p>{facts.description}</p>}
      {facts.branches && (
        <>
          <h3>{facts.type === 'choice' ? 'Ways it can go' : 'Branches'}</h3>
          <ul className="flow-details-list">
            {facts.branches.map((branch) => (
              <li key={branch}>{branch}</li>
            ))}
          </ul>
        </>
      )}
      {notes.length > 0 && (
        <ul className="flow-details-notes">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      {facts.targets.length > 0 && (
        <>
          <h3>Operation</h3>
          <ul className="flow-details-list">
            {facts.targets.map((target, index) => (
              <li key={index}>
                <ContractLink target={target} from={from} />
              </li>
            ))}
          </ul>
        </>
      )}
      {facts.from && facts.to && (
        <p>
          <PairLink
            first={facts.response ? facts.to : facts.from}
            second={facts.response ? facts.from : facts.to}
          >
            all between these two
          </PairLink>
        </p>
      )}
      {facts.subflowId !== undefined && (
        <p>
          Continues with the flow{' '}
          <a href={href(['flow', facts.subflowId])}>{subflow?.name ?? facts.subflowId}</a>
        </p>
      )}
    </section>
  );
}
