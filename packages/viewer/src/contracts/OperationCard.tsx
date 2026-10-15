import {
  contractOperationFor,
  contractTargetOf,
  type ContractField,
  type ContractOperation,
  type StepFacts,
} from '@domain-map/core';
import { useHref } from '../components/links.tsx';
import { OperationBadge, Party } from './ContractPanel.tsx';
import './operation-card.css';
import { placeOf } from './present.ts';
import { useContracts } from './scope.ts';

function shortFields(fields: readonly ContractField[], limit = 6) {
  const sorted = [...fields].sort((a, b) => Number(b.required) - Number(a.required));
  return { shown: sorted.slice(0, limit), more: Math.max(0, sorted.length - limit) };
}

function FieldLines({ fields }: { fields: readonly ContractField[] }) {
  const { shown, more } = shortFields(fields);
  return (
    <ul className="op-card-fields">
      {shown.map((field) => (
        <li key={`${field.location ?? ''}:${field.name}`}>
          <code>
            {field.name}
            {field.required && <span className="field-required">*</span>}
          </code>
          {field.location && field.location !== 'body' && (
            <span className="ft-location">{field.location}</span>
          )}
          <span className="op-card-type">
            {field.values ? field.values.join(' | ') : field.type}
          </span>
        </li>
      ))}
      {more > 0 && <li className="muted">and {more} more</li>}
    </ul>
  );
}

/**
 * What one step sends and gets back, from the contract its interaction points at: one card per
 * operation, with the request's main fields and the possible answers, and a link to the whole
 * operation. A step without a contract says so.
 */
export function StepOperationCards({
  facts,
  from,
}: {
  facts: StepFacts | undefined;
  from: string;
}) {
  const scope = useContracts();
  if (!facts || facts.type !== 'interaction' || !facts.from || !facts.to) return null;
  const interaction = facts.interactionId
    ? scope.model.interactions.get(facts.interactionId)
    : undefined;
  const operations = facts.targets.flatMap((target) => {
    const found = contractOperationFor(scope.model, target, interaction);
    return found ? [found] : [];
  });
  const gap = facts.interactionId
    ? scope.gaps.find((item) => item.interactionId === facts.interactionId)
    : undefined;
  if (operations.length === 0 && !gap) return null;
  return (
    <div className="ct-view oc-view" role="group" aria-label="What goes over the wire">
      {operations.map((operation) => (
        <OperationCard
          key={operation.key}
          operation={operation}
          response={facts.response}
          from={facts.from ?? ''}
          to={facts.to ?? ''}
          origin={from}
        />
      ))}
      {operations.length === 0 && gap && (
        <div className="op-card-body">
          <p className="op-card-line">
            <span className="op-badge op-none">NO CONTRACT</span>
            <span className="muted">{gap.protocol}</span>
          </p>
          <p>
            No document in the dataset describes this interaction, so there is no request or
            response to show. {gap.reason}
          </p>
        </div>
      )}
    </div>
  );
}

function OperationCard({
  operation,
  response,
  from,
  to,
  origin,
}: {
  operation: ContractOperation;
  response: boolean;
  from: string;
  to: string;
  origin: string;
}) {
  const scope = useContracts();
  const href = useHref();
  const document = scope.documentOf(operation);
  const target = contractTargetOf(scope.model, operation);
  const link = href(['contract', operation.documentId], {
    op: target.operationId,
    method: target.method,
    path: target.path,
    channel: target.channel,
    message: target.message,
    label: target.label,
    from: origin,
  });
  const request = operation.request;
  const outcomes = operation.responses;
  const requestPart = (request || operation.parameters.length > 0) && (
    <section className={response ? 'is-quiet' : undefined}>
      <h4>
        {request?.label ?? 'Parameters'}
        {request && (
          <span>
            {request.list && request.role !== 'record' ? 'list of ' : ''}
            {request.definition ?? request.type}
          </span>
        )}
      </h4>
      <FieldLines
        fields={[
          ...operation.parameters.filter(
            (field) => field.location === 'header' || field.location === 'path',
          ),
          ...(request?.fields ?? []),
        ]}
      />
    </section>
  );
  const responsePart = outcomes.length > 0 && (
    <section className={response ? 'is-now' : undefined}>
      <h4>{operation.kind === 'rpc' ? 'Returns' : 'Responses'}</h4>
      <ul className="op-card-outcomes">
        {outcomes.map((outcome) => (
          <li key={outcome.status}>
            {operation.kind === 'http' && (
              <span className={`status status-${outcome.status.charAt(0)}`}>{outcome.status}</span>
            )}
            <span>
              {outcome.payload ? (
                <code>
                  {outcome.payload.list && outcome.payload.definition
                    ? `list of ${outcome.payload.definition}`
                    : outcome.payload.type}
                </code>
              ) : (
                (outcome.description ?? 'no body')
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
  return (
    <div className="op-card-body">
      <p className="op-card-line">
        <OperationBadge operation={operation} />
        <code>{placeOf(operation)}</code>
      </p>
      <h3>
        <a href={link}>{operation.title}</a>
      </h3>
      <p className="op-card-doc">
        <code>{operation.name}</code> · {document?.name}
        {document?.version ? ` ${document.version}` : ''}
      </p>
      <p className="op-card-parties">
        <Party id={from} /> <span aria-hidden="true">{'→'}</span> <Party id={to} />
        {response && <span className="op-card-answer">the answer comes back</span>}
      </p>
      {response ? (
        <>
          {responsePart}
          {requestPart}
        </>
      ) : (
        <>
          {requestPart}
          {responsePart}
        </>
      )}
      {operation.uses.length > 1 && (
        <p className="op-card-more">
          Also used by{' '}
          {[...new Set(operation.uses.map((use) => use.user))]
            .filter((id) => id !== from)
            .map((id) => scope.componentName(id))
            .join(', ') || 'the same caller elsewhere'}
        </p>
      )}
    </div>
  );
}
