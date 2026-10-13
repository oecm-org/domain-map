import type { ReactNode } from 'react';
import { model, slotOf } from './data.ts';
import './contracts.css';
import {
  badgeOf,
  componentName,
  contracts,
  documentOf,
  placeOf,
  providerHeading,
  usersHeading,
  type ContractDocument,
  type Field,
  type Operation,
  type StepRef,
  type Use,
} from './contracts-alt.ts';
import { Details } from './Details.tsx';
import './details.css';
import './flows.css';

export type ContractSelection =
  | { type: 'operation'; key: string }
  | { type: 'document'; id: string }
  /** An interaction that no document describes. */
  | { type: 'gap'; id: string }
  | { type: 'component'; id: string };

export interface PanelAction {
  label: string;
  run(): void;
}

/** The kind of an operation as a colored badge: the HTTP method, RPC, SEND, RECEIVE or FILE. */
export function OperationBadge({ operation }: { operation: Operation }) {
  const badge = badgeOf(operation);
  return <span className={`op-badge op-${badge.toLowerCase()}`}>{badge}</span>;
}

export function FormatBadge({ document }: { document: ContractDocument }) {
  const label =
    document.format === 'openapi'
      ? 'OpenAPI'
      : document.format === 'asyncapi'
        ? 'AsyncAPI'
        : document.format === 'protobuf'
          ? 'protobuf'
          : document.format === 'markdown'
            ? 'Markdown'
            : document.format;
  return <span className={`format-badge format-${document.format}`}>{label}</span>;
}

/** A component name with its domain color. */
export function Party({ id, onSelect }: { id: string; onSelect?: (id: string) => void }) {
  const dot = <span className={`party-dot s${slotOf(id)}`} aria-hidden="true" />;
  if (!onSelect)
    return (
      <span className="party">
        {dot}
        {componentName(id)}
      </span>
    );
  return (
    <button type="button" className="party details-link" onClick={() => onSelect(id)}>
      {dot}
      {componentName(id)}
    </button>
  );
}

/**
 * The same facts in every contract prototype: what an operation is, who offers it, who uses
 * it and in which flows, and what goes in and comes out. Components get the details panel of
 * the earlier rounds.
 */
export function ContractPanel({
  selection,
  onSelect,
  onOpenStep,
  actions,
  children,
  empty,
}: {
  selection: ContractSelection | undefined;
  onSelect(selection: ContractSelection): void;
  /** Opens a flow at a step, in prototypes that can show flows. */
  onOpenStep?: ((step: StepRef) => void) | undefined;
  actions?: PanelAction[] | undefined;
  children?: ReactNode;
  empty?: ReactNode;
}) {
  if (selection?.type === 'component') {
    return (
      <Details
        selection={{ type: 'component', id: selection.id }}
        onSelect={(next) => next.type === 'component' && onSelect(next)}
        actions={actions}
      />
    );
  }
  const operation =
    selection?.type === 'operation' ? contracts.operations.get(selection.key) : undefined;
  const document = selection?.type === 'document' ? documentOf(selection.id) : undefined;
  const gap =
    selection?.type === 'gap'
      ? contracts.gaps.find((item) => item.interactionId === selection.id)
      : undefined;
  return (
    <aside className="details contract-panel" aria-label="Details">
      {operation ? (
        <OperationDetails
          operation={operation}
          onSelect={onSelect}
          onOpenStep={onOpenStep}
          actions={actions}
        >
          {children}
        </OperationDetails>
      ) : document ? (
        <DocumentDetails document={document} onSelect={onSelect} actions={actions}>
          {children}
        </DocumentDetails>
      ) : gap ? (
        <GapDetails gap={gap} onSelect={onSelect} onOpenStep={onOpenStep} actions={actions}>
          {children}
        </GapDetails>
      ) : (
        <div className="details-body">
          <p className="details-empty-inline">
            {empty ??
              'Select an operation to see who offers it, who uses it, in which flows, and what goes in and out.'}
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
  onSelect,
  onOpenStep,
  actions,
  children,
}: {
  operation: Operation;
  onSelect(selection: ContractSelection): void;
  onOpenStep: ((step: StepRef) => void) | undefined;
  actions: PanelAction[] | undefined;
  children: ReactNode;
}) {
  const document = documentOf(operation);
  const component = (id: string) => onSelect({ type: 'component', id });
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
            <button
              type="button"
              className="details-link inline"
              onClick={() => onSelect({ type: 'document', id: document.id })}
            >
              {document.name}
            </button>
            {document.version && ` ${document.version}`}
          </p>
        )}
      </header>
      {(operation.uses.length === 0 || operation.deprecated) && (
        <p className="details-chips">
          {operation.uses.length === 0 && (
            <span className="chip warn">No interaction in the dataset uses it</span>
          )}
          {operation.deprecated && <span className="chip warn">deprecated</span>}
        </p>
      )}
      {operation.description && <p className="details-purpose">{operation.description}</p>}
      <Actions actions={actions} />
      <section>
        <h3>{providerHeading(operation)}</h3>
        <ul className="details-plain">
          {operation.providers.map((id) => (
            <li key={id}>
              <Party id={id} onSelect={component} />
              <EnvironmentNote
                uses={operation.uses.filter((use) => use.provider === id)}
                all={operation.uses}
              />
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>
          {usersHeading(operation)} <span className="muted">({operation.uses.length})</span>
        </h3>
        {operation.uses.length === 0 ? (
          <p className="muted">
            Nothing in the dataset; it may be used from outside, or by nobody any more.
          </p>
        ) : (
          <UseList uses={operation.uses} onSelect={component} />
        )}
      </section>
      <StepList steps={operation.uses.flatMap((use) => use.steps)} onOpenStep={onOpenStep} />
      <PayloadSummary operation={operation} />
      {children}
    </div>
  );
}

function EnvironmentNote({ uses, all }: { uses: Use[]; all: Use[] }) {
  const names = [...new Set(uses.flatMap((use) => use.environments))];
  const differs = all.some((use) => use.environments.join() !== uses[0]?.environments.join());
  if (names.length === 0 || !differs) return null;
  return <span className="details-sub">in {names.join(', ')}</span>;
}

function UseList({ uses, onSelect }: { uses: Use[]; onSelect(id: string): void }) {
  return (
    <ul className="details-links">
      {uses.map((use) => (
        <li key={use.interactionId}>
          <Party id={use.user} onSelect={onSelect} />{' '}
          {use.environments.map((name) => (
            <span key={name} className="chip">
              {name}
            </span>
          ))}
          <span className="details-sub">
            “{use.name}” · {use.protocol} {use.pattern.replace('-', ' ')}
          </span>
          {use.description && <span className="details-sub">{use.description}</span>}
        </li>
      ))}
    </ul>
  );
}

function StepList({
  steps,
  onOpenStep,
}: {
  steps: StepRef[];
  onOpenStep: ((step: StepRef) => void) | undefined;
}) {
  if (steps.length === 0) return null;
  return (
    <section>
      <h3>In flows</h3>
      <ul className="details-plain step-refs">
        {steps.map((step) => (
          <li key={`${step.flowId}/${step.stepId}`}>
            {onOpenStep ? (
              <button type="button" className="details-link" onClick={() => onOpenStep(step)}>
                {step.flowName}
              </button>
            ) : (
              <strong>{step.flowName}</strong>
            )}{' '}
            <span className="muted">step {step.number}</span>
            {step.description && <span className="details-sub">{step.description}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function FieldList({ fields }: { fields: readonly Field[] }) {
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
function PayloadSummary({ operation }: { operation: Operation }) {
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
          <h3>{operation.kind === 'rpc' ? 'Returns' : 'Responses'}</h3>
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
  onSelect,
  actions,
  children,
}: {
  document: ContractDocument;
  onSelect(selection: ContractSelection): void;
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
          {unused > 0 && ` · ${unused} not used`}
        </p>
      </header>
      {document.description && <p className="details-purpose">{document.description}</p>}
      <Actions actions={actions} />
      <section>
        <h3>Offered by</h3>
        <ul className="details-plain">
          {document.providers.map((id) => (
            <li key={id}>
              <Party id={id} onSelect={(next) => onSelect({ type: 'component', id: next })} />
            </li>
          ))}
        </ul>
      </section>
      {document.documentedOn.some((id) => !document.providers.includes(id)) && (
        <section>
          <h3>Linked from</h3>
          <ul className="details-plain">
            {document.documentedOn.map((id) => (
              <li key={id}>
                <Party id={id} onSelect={(next) => onSelect({ type: 'component', id: next })} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h3>Operations</h3>
        <ul className="details-links">
          {document.operations.map((operation) => (
            <li key={operation.key}>
              <button
                type="button"
                className="op-row"
                onClick={() => onSelect({ type: 'operation', key: operation.key })}
              >
                <OperationBadge operation={operation} />
                <span className="op-row-text">
                  <span>{operation.title}</span>
                  <code>{operation.name}</code>
                </span>
                {operation.uses.length === 0 && <span className="chip warn">not used</span>}
              </button>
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
  onSelect,
  onOpenStep,
  actions,
  children,
}: {
  gap: Use;
  onSelect(selection: ContractSelection): void;
  onOpenStep: ((step: StepRef) => void) | undefined;
  actions: PanelAction[] | undefined;
  children: ReactNode;
}) {
  const component = (id: string) => onSelect({ type: 'component', id });
  const documented = contracts.documents.filter((document) =>
    document.documentedOn.includes(gap.to),
  );
  const target = model.components.get(gap.to);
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
          <Party id={gap.from} onSelect={component} />
          <span aria-hidden="true"> → </span>
          <span className="visually-hidden"> to </span>
          <Party id={gap.to} onSelect={component} />
        </p>
      </header>
      {gap.description && <p className="details-purpose">{gap.description}</p>}
      <p className="gap-note">
        No document in the dataset describes this interaction.
        {documented.length > 0
          ? ` ${target?.name ?? gap.to} links ${documented.map((item) => item.name).join(', ')}, but no operation in it is named for this interaction.`
          : ` ${target?.name ?? gap.to} links no contract at all.`}
      </p>
      <Actions actions={actions} />
      <StepList steps={gap.steps} onOpenStep={onOpenStep} />
      {gap.steps.length === 0 && (
        <p className="muted">It is not part of any flow in the dataset either.</p>
      )}
      {children}
    </div>
  );
}
