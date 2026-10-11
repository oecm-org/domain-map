import { useMemo } from 'react';
import {
  findType,
  isScalar,
  parseProto,
  type ProtoEnum,
  type ProtoFile,
  type ProtoMessage,
  type ProtoRpc,
  type ProtoService,
} from './proto.ts';

const OPEN_DEPTH = 2;

/**
 * The procedures of a protobuf file with the messages they exchange. A target label naming
 * a procedure focuses on it.
 */
export function ProtobufView({ source, focus }: { source: string; focus?: string }) {
  const file = useMemo(() => parseProto(source), [source]);
  const procedures = file.services.flatMap((service) =>
    service.rpcs.map((rpc) => ({ service, rpc })),
  );
  const focused = focus ? procedures.filter(({ rpc }) => rpc.name === focus) : [];
  const shown = focused.length > 0 ? focused : procedures;
  const others = focused.length > 0 ? procedures.filter((item) => !focused.includes(item)) : [];

  if (procedures.length === 0) return null;
  return (
    <>
      {focus && focused.length === 0 && (
        <p className="notice">There is no procedure named {focus}; all procedures are shown.</p>
      )}
      {shown.map(({ service, rpc }) => (
        <Procedure key={`${service.name}.${rpc.name}`} file={file} service={service} rpc={rpc} />
      ))}
      {others.length > 0 && (
        <details className="card">
          <summary>Other procedures of this file ({others.length})</summary>
          {others.map(({ service, rpc }) => (
            <Procedure
              key={`${service.name}.${rpc.name}`}
              file={file}
              service={service}
              rpc={rpc}
            />
          ))}
        </details>
      )}
    </>
  );
}

function Procedure({
  file,
  service,
  rpc,
}: {
  file: ProtoFile;
  service: ProtoService;
  rpc: ProtoRpc;
}) {
  const id = `ct-rpc-${service.name}-${rpc.name}`;
  return (
    <section className="card" aria-labelledby={id}>
      <h2 id={id}>
        {service.name}.{rpc.name}
      </h2>
      <p className="ct-endpoint">
        <code>
          rpc {rpc.name}({rpc.requestStream ? 'stream ' : ''}
          {rpc.request}) returns ({rpc.responseStream ? 'stream ' : ''}
          {rpc.response})
        </code>
      </p>
      {rpc.comment && <p className="lead">{rpc.comment}</p>}
      <h3>Request: {rpc.request}</h3>
      <TypeView file={file} name={rpc.request} depth={0} trail={[]} />
      <h3>Response: {rpc.response}</h3>
      <TypeView file={file} name={rpc.response} depth={0} trail={[]} />
    </section>
  );
}

function TypeView({
  file,
  name,
  within,
  depth,
  trail,
}: {
  file: ProtoFile;
  name: string;
  within?: string;
  depth: number;
  trail: readonly string[];
}) {
  const type = findType(file, name, within);
  if (!type) return <p className="muted">{name} is defined elsewhere.</p>;
  if (trail.includes(type.name)) return <p className="muted">Contains {type.name} again.</p>;
  if (isEnum(type)) {
    return (
      <p className="ct-allowed">
        Allowed values:{' '}
        {type.values.map((value) => (
          <code key={value.name} className="ct-value" title={value.comment}>
            {value.name}
          </code>
        ))}
      </p>
    );
  }
  return <MessageFields file={file} message={type} depth={depth} trail={[...trail, type.name]} />;
}

function MessageFields({
  file,
  message,
  depth,
  trail,
}: {
  file: ProtoFile;
  message: ProtoMessage;
  depth: number;
  trail: readonly string[];
}) {
  if (message.fields.length === 0) return <p className="muted">No fields.</p>;
  return (
    <>
      {message.comment && <p className="ct-description">{message.comment}</p>}
      <ul className="ct-fields" aria-label={`Fields of ${message.name}`}>
        {message.fields.map((field) => {
          const head = (
            <span className="ct-field-head">
              <code className="ct-name">{field.name}</code>
              <span className="ct-type">
                {field.label === 'repeated' ? `list of ${field.type}` : field.type}
              </span>
              {field.label && field.label !== 'repeated' && (
                <span className="ct-limit">{field.label}</span>
              )}
              <span className="ct-limit">field {field.number}</span>
            </span>
          );
          const nested =
            !isScalar(field.type) &&
            !field.type.startsWith('map<') &&
            findType(file, field.type, message.name);
          return (
            <li key={field.name} className="ct-field">
              {nested ? (
                <details open={depth < OPEN_DEPTH}>
                  <summary>{head}</summary>
                  {field.comment && <p className="ct-description">{field.comment}</p>}
                  <TypeView
                    file={file}
                    name={field.type}
                    within={message.name}
                    depth={depth + 1}
                    trail={trail}
                  />
                </details>
              ) : (
                <>
                  {head}
                  {field.comment && <p className="ct-description">{field.comment}</p>}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function isEnum(type: ProtoMessage | ProtoEnum): type is ProtoEnum {
  return 'values' in type;
}
