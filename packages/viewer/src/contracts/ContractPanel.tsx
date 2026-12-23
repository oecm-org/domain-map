import {
  componentLabel,
  type ContractDocumentFacts,
  type ContractField,
  type ContractGap,
  type ContractOperation,
  type ContractStepRef,
  type ContractUse,
} from '@domain-map/core';
import type { ReactNode } from 'react';
import { useHref } from '../components/links.tsx';
import { KindIcon } from '../diagram/kinds.tsx';
import './contracts.css';
import { answersHeading, badgeOf, placeOf, providerHeading, usersHeading } from './present.ts';
import type { ContractRendererProps, ContractSelection } from './renderer.ts';
import { useContracts } from './scope.ts';
import { Hint, NothingSelected } from '../components/Hint.tsx';

type SelectionHref = ContractRendererProps['selectionHref'];

export interface PanelAction {
  label: string;
  run(): void;
}

/** The kind of an operation as a colored badge: the HTTP method, RPC, QUERY, SEND, RECEIVE or FILE. */
export function OperationBadge({ operation }: { operation: ContractOperation }) {
  const badge = badgeOf(operation);
  return <span className={`op-badge op-${badge.toLowerCase()}`}>{badge}</span>;
}

export function FormatBadge({ document }: { document: ContractDocumentFacts }) {
  const label =
    document.format === 'openapi'
      ? 'OpenAPI'
      : document.format === 'asyncapi'
        ? 'AsyncAPI'
        : document.format === 'graphql'
          ? 'GraphQL'
          : document.format === 'protobuf'
            ? 'protobuf'
            : document.format === 'markdown'
              ? 'Markdown'
              : document.format;
  return <span className={`format-badge format-${document.format}`}>{label}</span>;
}

/** A component name with its domain color, linking to it on the page when a link is given. */
export function Party({ id, href }: { id: string; href?: string | undefined }) {
  const scope = useContracts();
  const dot = <span className={`party-dot s${scope.slotOf(id)}`} aria-hidden="true" />;
  if (!href)
    return (
      <span className="party">
        {dot}
        {scope.componentName(id)}
      </span>
    );
  return (
    <a className="party details-link" href={href}>
      {dot}
      {scope.componentName(id)}
    </a>
  );
}

/** Links to steps of flows. */
export function useStepHref(): (step: ContractStepRef) => string {
  const href = useHref();
  return (step) => href(['flow', step.flowId, 'step', step.stepId]);
}

/**
 * The same facts in every contract view: what an operation is, who offers it, who uses it and
 * in which flows, and what goes in and comes out; a document with its operations; an
 * interaction without a contract and why; or a component with what it offers and uses.
 */
export function ContractPanel({
  selection,
  selectionHref,
  actions,
  children,
  empty,
}: {
  selection: ContractSelection | undefined;
  selectionHref: SelectionHref;
  actions?: PanelAction[] | undefined;
  children?: ReactNode;
  empty?: ReactNode;
}) {
  const scope = useContracts();
  const operation =
    selection?.type === 'operation' ? scope.operations.get(selection.key) : undefined;
  const document = selection?.type === 'document' ? scope.document(selection.id) : undefined;
  const gap =
    selection?.type === 'gap'
      ? scope.gaps.find((item) => item.interactionId === selection.id)
      : undefined;
  return (
    <aside className="details contract-panel" aria-label="Details">
      {operation ? (
        <OperationDetails operation={operation} selectionHref={selectionHref} actions={actions}>
          {children}
        </OperationDetails>
      ) : document ? (
        <DocumentDetails document={document} selectionHref={selectionHref} actions={actions}>
          {children}
        </DocumentDetails>
      ) : gap ? (
        <GapDetails gap={gap} selectionHref={selectionHref} actions={actions}>
          {children}
        </GapDetails>
      ) : selection?.type === 'component' ? (
        <ComponentDetails id={selection.id} selectionHref={selectionHref} actions={actions}>
          {children}
        </ComponentDetails>
      ) : (
        <div className="details-body">
          <p className="details-empty-inline">
            <NothingSelected>
              {empty ??
                'Select an operation to see who offers it, who uses it, in which flows, and what goes in and out.'}
            </NothingSelected>
          </p>
          {children}
        </div>
      )}
    </aside>
  );
}

function Actions({ actions }: { actions: PanelAction[] | undefined }) {
  if (!actions || actions.length === 0) return null;
  return (
    <p className="details-actions">
      {actions.map((action) => (
        <button key={action.label} type="button" className="details-button" onClick={action.run}>
          {action.label}
        </button>
      ))}
    </p>
  );
}

function OperationDetails({
  operation,
  selectionHref,
  actions,
  children,
}: {
  operation: ContractOperation;
  selectionHref: SelectionHref;
  actions: PanelAction[] | undefined;
  children: ReactNode;
}) {
  const scope = useContracts();
  const document = scope.documentOf(operation);
  const component = (id: string) => selectionHref({ type: 'component', id });
  return (
    <div className="details-body">
      <header>
        <p className="op-line">
          <OperationBadge operation={operation} />
          <code className="op-place">{placeOf(operation)}</code>
        </p>
        <h2 className="op-title">{operation.title}</h2>
        {document && (
          <p className="details-meta">
            <code>{operation.name}</code> in{' '}
            <a
              className="details-link inline"
              href={selectionHref({ type: 'document', id: document.id })}
            >
              {document.name}
            </a>
            {document.version && ` ${document.version}`}
          </p>
        )}
      </header>
      {(operation.uses.length === 0 || operation.deprecated) && (
        <p className="details-chips">
          {operation.uses.length === 0 && <span className="chip warn">unused</span>}
          {operation.deprecated && <span className="chip warn">deprecated</span>}
        </p>
      )}
      {operation.description && <p className="details-purpose">{operation.description}</p>}
      <Actions actions={actions} />
      <section aria-label={providerHeading(operation)}>
        <h3>{providerHeading(operation)}</h3>
        <ul className="details-plain">
          {operation.providers.map((id) => (
            <li key={id}>
              <Party id={id} href={component(id)} />
              <EnvironmentNote
                uses={operation.uses.filter((use) => use.provider === id)}
                all={operation.uses}
              />
            </li>
          ))}
        </ul>
      </section>
      <section aria-label={usersHeading(operation)}>
        <h3>
          {usersHeading(operation)} <span className="muted">({operation.uses.length})</span>
        </h3>
        {operation.uses.length === 0 ? (
          <p className="muted">
            Unused{' '}
            <Hint label="What unused means">
              No interaction in the dataset uses it. It may be used from outside the dataset.
            </Hint>
          </p>
        ) : (
          <UseList uses={operation.uses} selectionHref={selectionHref} />
        )}
      </section>
      <StepList steps={operation.uses.flatMap((use) => use.steps)} />
      <PayloadSummary operation={operation} />
      {children}
    </div>
  );
}

function EnvironmentNote({ uses, all }: { uses: ContractUse[]; all: ContractUse[] }) {
  const names = [...new Set(uses.flatMap((use) => use.environments))];
  const differs = all.some((use) => use.environments.join() !== uses[0]?.environments.join());
  if (names.length === 0 || !differs) return null;
  return <span className="details-sub">in {names.join(', ')}</span>;
}

function UseList({ uses, selectionHref }: { uses: ContractUse[]; selectionHref: SelectionHref }) {
  return (
    <ul className="details-links">
      {uses.map((use) => (
        <li key={use.interactionId}>
          <Party id={use.user} href={selectionHref({ type: 'component', id: use.user })} />{' '}
          {use.environments.map((name) => (
            <span key={name} className="chip">
              {name}
            </span>
          ))}
          <span className="details-sub">
            {'“'}
            {use.name}
            {'”'} · {use.protocol} {use.pattern.replace('-', ' ')}
          </span>
          {use.description && <span className="details-sub">{use.description}</span>}
        </li>
      ))}
    </ul>
  );
}

function StepList({ steps }: { steps: ContractStepRef[] }) {
  const stepHref = useStepHref();
  if (steps.length === 0) return null;
  return (
    <section aria-label="In flows">
      <h3>In flows</h3>
      <ul className="details-plain step-refs">
        {steps.map((step) => (
          <li key={`${step.flowId}/${step.stepId}`}>
            <a className="details-link" href={stepHref(step)}>
              {step.flowName}
            </a>{' '}
            <span className="muted">step {step.number}</span>
            {step.description && <span className="details-sub">{step.description}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function FieldList({ fields }: { fields: readonly ContractField[] }) {
  return (
    <ul className="field-list">
      {fields.map((field) => (
        <li key={`${field.location ?? ''}:${field.name}`}>
          <code>{field.name}</code>
          {field.required && (
            <span className="field-required" title="required">
              *
            </span>
          )}{' '}
          <span className="muted">{field.type}</span>
        </li>
      ))}
    </ul>
  );
}

/** What goes in and what comes out, one level deep. */
function PayloadSummary({ operation }: { operation: ContractOperation }) {
  const request = operation.request;
  return (
    <>
      {operation.parameters.length > 0 && (
        <section>
          <h3>{operation.kind === 'http' ? 'Parameters' : 'Headers'}</h3>
          <FieldList fields={operation.parameters} />
        </section>
      )}
      {request && (
        <section>
          <h3>{request.label}</h3>
          <p className="payload-type">
            {request.list && request.role !== 'record' ? 'A list of ' : ''}
            <strong>{request.definition ?? request.type}</strong>
          </p>
          <FieldList fields={request.fields} />
        </section>
      )}
      {operation.responses.length > 0 && (
        <section>
          <h3>{answersHeading(operation)}</h3>
          <ul className="details-plain">
            {operation.responses.map((outcome) => (
              <li key={outcome.status}>
                {operation.kind === 'http' && (
                  <span className={`status status-${outcome.status.charAt(0)}`}>
                    {outcome.status}
                  </span>
                )}{' '}
                {outcome.payload && (
                  <strong className="payload-name">{outcome.payload.type}</strong>
                )}
                {outcome.description && <span className="details-sub">{outcome.description}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function DocumentDetails({
  document,
  selectionHref,
  actions,
  children,
}: {
  document: ContractDocumentFacts;
  selectionHref: SelectionHref;
  actions: PanelAction[] | undefined;
  children: ReactNode;
}) {
  const unused = document.operations.filter((operation) => operation.uses.length === 0).length;
  return (
    <div className="details-body">
      <header>
        <p className="op-line">
          <FormatBadge document={document} />
          <span className="muted">
            {document.family}
            {document.formatVersion && ` · format ${document.formatVersion}`}
          </span>
        </p>
        <h2 className="op-title">{document.name}</h2>
        <p className="details-meta">
          {document.version ? `Version ${document.version} · ` : ''}
          {document.operations.length} operation{document.operations.length === 1 ? '' : 's'}
          {unused > 0 && ` · ${unused} unused`}
        </p>
      </header>
      {document.description && <p className="details-purpose">{document.description}</p>}
      {document.source && <p className="details-meta">From {document.source}</p>}
      <Actions actions={actions} />
      <section aria-label="Offered by">
        <h3>{document.family === 'Events' ? 'Carried by' : 'Offered by'}</h3>
        <ul className="details-plain">
          {document.providers.map((id) => (
            <li key={id}>
              <Party id={id} href={selectionHref({ type: 'component', id })} />
            </li>
          ))}
        </ul>
      </section>
      {document.documentedOn.some((id) => !document.providers.includes(id)) && (
        <section aria-label="Linked from">
          <h3>Linked from</h3>
          <ul className="details-plain">
            {document.documentedOn.map((id) => (
              <li key={id}>
                <Party id={id} href={selectionHref({ type: 'component', id })} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-label="Operations">
        <h3>Operations</h3>
        <ul className="details-links">
          {document.operations.map((operation) => (
            <li key={operation.key}>
              <a className="op-row" href={selectionHref({ type: 'operation', key: operation.key })}>
                <OperationBadge operation={operation} />
                <span className="op-row-text">
                  <span>{operation.title}</span>
                  <code>{operation.name}</code>
                </span>
                {operation.uses.length === 0 && <span className="chip warn">unused</span>}
              </a>
            </li>
          ))}
        </ul>
      </section>
      {children}
    </div>
  );
}

function GapDetails({
  gap,
  selectionHref,
  actions,
  children,
}: {
  gap: ContractGap;
  selectionHref: SelectionHref;
  actions: PanelAction[] | undefined;
  children: ReactNode;
}) {
  return (
    <div className="details-body">
      <header>
        <p className="op-line">
          <span className="op-badge op-none">NO CONTRACT</span>
          <span className="muted">
            {gap.protocol} {gap.pattern.replace('-', ' ')}
          </span>
        </p>
        <h2 className="op-title">{gap.name}</h2>
        <p className="flow-step-parties">
          <Party id={gap.from} href={selectionHref({ type: 'component', id: gap.from })} />
          <span aria-hidden="true"> {'→'} </span>
          <span className="visually-hidden"> to </span>
          <Party id={gap.to} href={selectionHref({ type: 'component', id: gap.to })} />
        </p>
      </header>
      {gap.description && <p className="details-purpose">{gap.description}</p>}
      <p className="gap-note">{gap.reason}</p>
      <Actions actions={actions} />
      <StepList steps={gap.steps} />
      {gap.steps.length === 0 && <p className="muted">In no flow</p>}
      {children}
    </div>
  );
}

/** A component with the contracts it offers and uses. */
function ComponentDetails({
  id,
  selectionHref,
  actions,
  children,
}: {
  id: string;
  selectionHref: SelectionHref;
  actions: PanelAction[] | undefined;
  children: ReactNode;
}) {
  const scope = useContracts();
  const href = useHref();
  const component = scope.model.components.get(id);
  if (!component) return <p className="details-empty-inline">Unknown component.</p>;
  const label = componentLabel(scope.model, id);
  const offered = [...scope.operations.values()].filter((operation) =>
    operation.providers.includes(id),
  );
  const used = [...scope.operations.values()].filter((operation) =>
    operation.uses.some((use) => use.user === id),
  );
  const gaps = scope.gaps.filter((gap) => gap.from === id || gap.to === id);
  const list = (operations: ContractOperation[]) => (
    <ul className="details-links">
      {operations.map((operation) => (
        <li key={operation.key}>
          <a className="op-row" href={selectionHref({ type: 'operation', key: operation.key })}>
            <OperationBadge operation={operation} />
            <span className="op-row-text">
              <span>{operation.title}</span>
              <code>{scope.documentOf(operation)?.name}</code>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="details-body">
      <header className="details-head">
        <span className="details-icon">
          <KindIcon kind={component.kind} size={22} />
        </span>
        <div>
          <h2>{component.name}</h2>
          <p className="details-meta">
            {component.kind}
            {label.technology ? ` · ${label.technology}` : ''}
          </p>
        </div>
      </header>
      {component.purpose && <p className="details-purpose">{component.purpose}</p>}
      <Actions actions={actions} />
      <section aria-label="Offers">
        <h3>
          Offers <span className="muted">({offered.length})</span>
        </h3>
        {offered.length === 0 ? <p className="muted">No documented operation.</p> : list(offered)}
      </section>
      <section aria-label="Uses">
        <h3>
          Uses <span className="muted">({used.length})</span>
        </h3>
        {used.length === 0 ? <p className="muted">No documented operation.</p> : list(used)}
      </section>
      {gaps.length > 0 && (
        <section aria-label="Without a contract">
          <h3>Without a contract</h3>
          <ul className="details-links">
            {gaps.map((gap) => (
              <li key={gap.interactionId}>
                <a href={selectionHref({ type: 'gap', id: gap.interactionId })}>{gap.name}</a>
                <span className="details-sub">
                  {scope.componentName(gap.from)} {'→'} {scope.componentName(gap.to)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p>
        <a href={href(['component', id])}>Open the component</a>
      </p>
      {children}
    </div>
  );
}
