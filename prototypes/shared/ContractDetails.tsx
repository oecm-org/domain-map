import type { ReactNode } from 'react';
import { model, slotOf } from './data.ts';
import './details.css';
import './contract-details.css';
import {
  catalog,
  componentName,
  contractDocument,
  flowName,
  operation as findOperation,
  operations,
  roleText,
  verbClass,
  type Operation,
  type Payload,
} from './contracts.ts';
import { KindIcon, kindInfo } from './kinds.tsx';

export type ContractSelection =
  | { type: 'operation'; key: string }
  | { type: 'document'; id: string }
  /** An interaction without a contract. */
  | { type: 'call'; id: string }
  | { type: 'component'; id: string };

export interface PanelAction {
  label: string;
  run(): void;
}

/**
 * The same facts in every contract prototype: what an operation does, who serves it, who
 * uses it and in which flows, and what goes over the wire; the same for documents, for
 * components and for calls without a contract.
 */
export function ContractDetails({
  selection,
  onSelect,
  actions,
}: {
  selection: ContractSelection | undefined;
  onSelect(selection: ContractSelection): void;
  /** Extra buttons a prototype offers for the selection, such as "Show in the graph". */
  actions?: PanelAction[];
}) {
  let body: ReactNode;
  if (selection === undefined) {
    body = (
      <p className="details-empty">
        Select an operation, a document or a component to see who serves it, who uses it and what
        goes over the wire.
      </p>
    );
  } else if (selection.type === 'operation') {
    const item = findOperation(selection.key);
    body = item ? (
      <OperationFacts operation={item} onSelect={onSelect} actions={actions} />
    ) : (
      <p className="details-empty">Unknown operation.</p>
    );
  } else if (selection.type === 'document') {
    body = <DocumentFacts id={selection.id} onSelect={onSelect} actions={actions} />;
  } else if (selection.type === 'call') {
    body = <CallFacts id={selection.id} onSelect={onSelect} actions={actions} />;
  } else {
    body = <ComponentFacts id={selection.id} onSelect={onSelect} actions={actions} />;
  }
  return (
    <aside className="details contract-details" aria-label="Details">
      {body}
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

/** A component name that selects the component. */
export function ComponentLink({
  id,
  onSelect,
}: {
  id: string;
  onSelect(selection: ContractSelection): void;
}) {
  return (
    <button
      type="button"
      className="details-link ct-party"
      onClick={() => onSelect({ type: 'component', id })}
    >
      <span className={`ct-dot ct-dot-${slotOf(id)}`} aria-hidden="true" />
      {componentName(id)}
    </button>
  );
}

/** An operation's badge and name, selecting it. */
export function OperationLink({
  operation,
  onSelect,
}: {
  operation: Operation;
  onSelect(selection: ContractSelection): void;
}) {
  return (
    <button
      type="button"
      className="details-link operation-link"
      onClick={() => onSelect({ type: 'operation', key: operation.key })}
    >
      <span className={verbClass(operation)}>{operation.verb}</span>
      <span className="operation-link-name">{operation.name}</span>
    </button>
  );
}

function OperationFacts({
  operation,
  onSelect,
  actions,
}: {
  operation: Operation;
  onSelect(selection: ContractSelection): void;
  actions: PanelAction[] | undefined;
}) {
  const document = contractDocument(operation.documentId);
  const documentedOn = document?.documentedOn.filter((id) => !operation.providers.includes(id));
  return (
    <div className="details-body">
      <header className="details-head">
        <span className={`${verbClass(operation)} verb-large`}>{operation.verb}</span>
        <div>
          <h2 className="operation-title">{operation.name}</h2>
          <p className="details-meta">
            {document?.name}
            {document?.version && ` · ${document.version}`}
          </p>
        </div>
      </header>
      <p className="operation-address">
        <code>{operation.address}</code>
      </p>
      <p className="details-chips">
        {operation.uses.length === 0 && <span className="chip warn">Nobody uses it</span>}
        {document && <span className="chip">{document.formatLabel}</span>}
      </p>
      {operation.summary && <p className="details-purpose">{operation.summary}</p>}
      {operation.description && <p className="details-note">{operation.description}</p>}
      <Actions actions={actions} />
      <section>
        <h3>
          {operation.kind === 'send' || operation.kind === 'receive' ? 'Channel' : 'Served by'}
        </h3>
        <ul className="details-links">
          {operation.providers.map((id) => (
            <li key={id}>
              <ComponentLink id={id} onSelect={onSelect} />
            </li>
          ))}
        </ul>
        {documentedOn && documentedOn.length > 0 && (
          <p className="details-sub">
            Documented on {documentedOn.map((id) => componentName(id)).join(', ')}
          </p>
        )}
      </section>
      <section>
        <h3>
          Used by <span className="muted">({operation.uses.length})</span>
        </h3>
        {operation.uses.length === 0 ? (
          <p className="details-note">
            No interaction in the dataset points at this operation. It may be unused, or a caller is
            missing from the dataset.
          </p>
        ) : (
          <ul className="details-links">
            {operation.uses.map((use) => (
              <li key={use.interactionId}>
                <ComponentLink id={use.user} onSelect={onSelect} />{' '}
                <span className="muted">{roleText(use)}</span>{' '}
                <span className="chip">{use.protocol}</span>
                <span className="details-sub">
                  “{use.name}”
                  {use.flows.length > 0 && ` · in ${use.flows.map(flowName).join(', ')}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {operation.payloads.length > 0 && (
        <section>
          <h3>What goes over the wire</h3>
          <ul className="wire-list">
            {operation.payloads.map((payload, index) => (
              <PayloadSummary key={index} payload={payload} />
            ))}
          </ul>
        </section>
      )}
      {document && (
        <section>
          <h3>Document</h3>
          <button
            type="button"
            className="details-link"
            onClick={() => onSelect({ type: 'document', id: document.id })}
          >
            {document.name}
          </button>
          {document.source && <span className="details-sub">From {document.source}</span>}
        </section>
      )}
    </div>
  );
}

/** A payload in one line, with its top-level fields. */
export function PayloadSummary({ payload }: { payload: Payload }) {
  const shown = payload.fields.slice(0, 8);
  return (
    <li className="wire">
      <span className="wire-head">
        {payload.status ? (
          <span className={`status status-${payload.status.charAt(0)}`}>{payload.status}</span>
        ) : (
          <span className="wire-label">{payload.label}</span>
        )}
        {payload.type && <code className="wire-type">{payload.type}</code>}
        {payload.status && payload.description && (
          <span className="muted"> {payload.description}</span>
        )}
      </span>
      {shown.length > 0 && (
        <span className="wire-fields">
          {shown.map((field) => (
            <code key={field.name} className={field.required ? 'is-required' : undefined}>
              {field.name}
              {field.required ? '*' : ''}
            </code>
          ))}
          {payload.fields.length > shown.length && (
            <span className="muted">+{payload.fields.length - shown.length}</span>
          )}
        </span>
      )}
    </li>
  );
}

function DocumentFacts({
  id,
  onSelect,
  actions,
}: {
  id: string;
  onSelect(selection: ContractSelection): void;
  actions: PanelAction[] | undefined;
}) {
  const document = contractDocument(id);
  if (!document) return <p className="details-empty">Unknown document.</p>;
  const items = document.operations.flatMap((key) => findOperation(key) ?? []);
  const idle = items.filter((item) => item.uses.length === 0).length;
  return (
    <div className="details-body">
      <header className="details-head">
        <span className="details-icon document-icon" aria-hidden="true">
          <DocumentIcon />
        </span>
        <div>
          <h2>{document.name}</h2>
          <p className="details-meta">
            {document.formatLabel}
            {document.version && ` · version ${document.version}`}
          </p>
        </div>
      </header>
      {idle > 0 && (
        <p className="details-chips">
          <span className="chip warn">
            {idle} of {items.length} nobody uses
          </span>
        </p>
      )}
      {document.description && <p className="details-purpose">{document.description}</p>}
      <Actions actions={actions} />
      <section>
        <h3>{document.format === 'asyncapi' ? 'Channel' : 'Served by'}</h3>
        <ul className="details-links">
          {document.providers.map((provider) => (
            <li key={provider}>
              <ComponentLink id={provider} onSelect={onSelect} />
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>
          Operations <span className="muted">({items.length})</span>
        </h3>
        <ul className="details-links">
          {items.map((item) => (
            <li key={item.key}>
              <OperationLink operation={item} onSelect={onSelect} />
              <span className="details-sub">
                {item.uses.length === 0
                  ? 'Nobody uses it'
                  : `Used by ${[...new Set(item.uses.map((use) => componentName(use.user)))].join(', ')}`}
              </span>
            </li>
          ))}
        </ul>
      </section>
      {document.definitions.length > 0 && (
        <section>
          <h3>
            Definitions <span className="muted">({document.definitions.length})</span>
          </h3>
          <p className="definition-names">
            {document.definitions.map((definition) => (
              <code key={definition.name}>{definition.name}</code>
            ))}
          </p>
        </section>
      )}
      {document.source && <p className="details-names">From {document.source}</p>}
    </div>
  );
}

function CallFacts({
  id,
  onSelect,
  actions,
}: {
  id: string;
  onSelect(selection: ContractSelection): void;
  actions: PanelAction[] | undefined;
}) {
  const call = catalog.uncovered.find((item) => item.interactionId === id);
  if (!call) return <p className="details-empty">Unknown call.</p>;
  return (
    <div className="details-body">
      <header className="details-head">
        <span className="details-icon uncovered-icon" aria-hidden="true">
          ?
        </span>
        <div>
          <h2>{call.name}</h2>
          <p className="details-meta">A call without a contract</p>
        </div>
      </header>
      <p className="details-chips">
        <span className="chip danger">No contract</span>
        <span className="chip">{call.protocol}</span>
      </p>
      <p className="ct-parties">
        <ComponentLink id={call.from} onSelect={onSelect} />
        <span aria-hidden="true"> → </span>
        <ComponentLink id={call.to} onSelect={onSelect} />
      </p>
      <p className="details-purpose">{call.reason}</p>
      <Actions actions={actions} />
      {call.flows.length > 0 && (
        <section>
          <h3>Takes part in</h3>
          <ul className="details-plain">
            {call.flows.map((flow) => (
              <li key={flow}>{flowName(flow)}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function ComponentFacts({
  id,
  onSelect,
  actions,
}: {
  id: string;
  onSelect(selection: ContractSelection): void;
  actions: PanelAction[] | undefined;
}) {
  const component = model.components.get(id);
  if (!component) return <p className="details-empty">Unknown component.</p>;
  const kind = kindInfo(component.kind);
  const domain = component.domainId ? model.domains.get(component.domainId) : undefined;
  const offers = operations.filter((item) => item.providers.includes(id));
  const uses = operations.filter((item) => item.uses.some((use) => use.user === id));
  const callsOut = catalog.uncovered.filter((call) => call.from === id);
  const callsIn = catalog.uncovered.filter((call) => call.to === id);
  const byDocument = new Map<string, Operation[]>();
  for (const item of offers)
    byDocument.set(item.documentId, [...(byDocument.get(item.documentId) ?? []), item]);
  return (
    <div className="details-body">
      <header className="details-head">
        <span className="details-icon">
          <KindIcon kind={component.kind} size={22} />
        </span>
        <div>
          <h2>{component.name}</h2>
          <p className="details-meta">{kind.label}</p>
        </div>
      </header>
      {domain && (
        <p className="details-chips">
          <span className="chip">{domain.name}</span>
        </p>
      )}
      {component.purpose && <p className="details-purpose">{component.purpose}</p>}
      <Actions actions={actions} />
      {byDocument.size > 0 && (
        <section>
          <h3>
            Offers <span className="muted">({offers.length})</span>
          </h3>
          {[...byDocument].map(([documentId, items]) => (
            <div key={documentId} className="offer-group">
              <button
                type="button"
                className="details-link offer-document"
                onClick={() => onSelect({ type: 'document', id: documentId })}
              >
                {contractDocument(documentId)?.name}
              </button>
              <ul className="details-links">
                {items.map((item) => (
                  <li key={item.key}>
                    <OperationLink operation={item} onSelect={onSelect} />
                    {item.uses.length === 0 && <span className="chip warn">unused</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
      {uses.length > 0 && (
        <section>
          <h3>
            Uses <span className="muted">({uses.length})</span>
          </h3>
          <ul className="details-links">
            {uses.map((item) => (
              <li key={item.key}>
                <OperationLink operation={item} onSelect={onSelect} />
                <span className="details-sub">
                  {item.providers.map(componentName).join(', ')} ·{' '}
                  {contractDocument(item.documentId)?.name}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(callsOut.length > 0 || callsIn.length > 0) && (
        <section>
          <h3>Without a contract</h3>
          <ul className="details-links">
            {[...callsOut, ...callsIn].map((call) => (
              <li key={call.interactionId}>
                <button
                  type="button"
                  className="details-link uncovered-link"
                  onClick={() => onSelect({ type: 'call', id: call.interactionId })}
                >
                  {call.name}
                </button>
                <span className="details-sub">
                  {call.from === id
                    ? `to ${componentName(call.to)}`
                    : `from ${componentName(call.from)}`}{' '}
                  · {call.protocol}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {offers.length === 0 && uses.length === 0 && callsOut.length + callsIn.length === 0 && (
        <p className="details-note">No contract in the dataset involves this component.</p>
      )}
    </div>
  );
}

export function DocumentIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4" />
      <path d="M9 12h6M9 15.5h6M9 19h3.5" />
    </svg>
  );
}
