import type { ContractField, ContractOperation, ContractPayload } from '@domain-map/core';

// How the contract views name and show operations: badges, places, headings and examples.

/** A short badge for an operation: the HTTP method, RPC, QUERY, SEND, RECEIVE or FILE. */
export function badgeOf(operation: ContractOperation): string {
  switch (operation.kind) {
    case 'http':
      return (operation.method ?? 'http').toUpperCase();
    case 'rpc':
      return 'RPC';
    case 'graphql':
      return (operation.method ?? 'query').toUpperCase();
    case 'send':
      return 'SEND';
    case 'receive':
      return 'RECEIVE';
    case 'file':
      return 'FILE';
  }
}

/** Where the operation is: a path, a procedure, a channel address or a file name. */
export function placeOf(operation: ContractOperation): string {
  switch (operation.kind) {
    case 'http':
      return operation.path ?? '';
    case 'rpc':
      return operation.service ? `${operation.service}/${operation.name}` : operation.name;
    case 'graphql':
      return operation.path ?? operation.name;
    case 'send':
    case 'receive':
      return operation.address ?? operation.channel ?? '';
    case 'file':
      return operation.path ?? operation.name;
  }
}

/** What the users of an operation do with it, as a heading. */
export function usersHeading(operation: ContractOperation): string {
  switch (operation.kind) {
    case 'send':
      return 'Sent by';
    case 'receive':
      return 'Received by';
    case 'file':
      return 'Read by';
    default:
      return 'Called by';
  }
}

/** What comes back: one result, or a response for each status. */
export function answersHeading(operation: ContractOperation): string {
  return operation.kind === 'rpc' || operation.kind === 'graphql' ? 'Returns' : 'Responses';
}

export function providerHeading(operation: ContractOperation): string {
  return operation.kind === 'send' || operation.kind === 'receive' ? 'Carried by' : 'Offered by';
}

/** A made-up but plausible value for a field, for examples. */
export function exampleValue(type: string, name: string): unknown {
  const lower = name.toLowerCase();
  if (type.startsWith('integer')) return 1;
  if (type.startsWith('number')) return 1.5;
  if (type.startsWith('boolean')) return false;
  if (type.includes('date-time') || /(_at|At)$/.test(name)) return '2026-10-11T09:00:00Z';
  if (type.includes('(email)')) return 'customer@example.com';
  if (type.includes('(password)')) return '********';
  if (lower.includes('currency')) return lower.startsWith('buy') ? 'USD' : 'EUR';
  if (/amount|delta|available|reserved/.test(lower)) return '50.00';
  if (lower === 'rate') return '1.0850';
  if (/(id|reference|key|token)$/.test(lower)) {
    const words = name
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .replace(/_/g, '-')
      .toLowerCase()
      .replace(/-(id)$/, '');
    return `${words}-1001`;
  }
  return `example ${name}`.trim();
}

function exampleFields(fields: readonly ContractField[], depth: number): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const field of fields) result[field.name] = exampleField(field, depth);
  return result;
}

function exampleField(field: ContractField, depth: number): unknown {
  const value =
    field.children.length > 0 && !field.circular && depth < 6
      ? exampleFields(field.children, depth + 1)
      : (field.values?.[0] ?? exampleValue(field.type, field.name));
  return field.repeated ? [value] : value;
}

/** An example of a payload: the document's own first example, or one made from its fields. */
export function exampleOf(payload: ContractPayload): { value: unknown; written: boolean } {
  const written = payload.examples[0];
  if (written) return { value: written.value, written: true };
  if (payload.fields.length === 0) return { value: exampleValue(payload.type, ''), written: false };
  const object = exampleFields(payload.fields, 0);
  return { value: payload.list ? [object] : object, written: false };
}
