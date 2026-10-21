import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildModel, validateText } from '@domain-map/core';
import { describe, expect, it } from 'vitest';
import {
  domainIds,
  hiddenDomains,
  hidingHash,
  neighbourDomains,
  NO_DOMAIN_ID,
} from '../src/app/hidden.ts';
import { parseHash } from '../src/app/router.ts';

const demo = validateText(
  readFileSync(
    join(import.meta.dirname, '..', '..', '..', 'examples', 'demo', 'wallet.dataset.yaml'),
    'utf8',
  ),
).dataset;
if (!demo) throw new Error('the demo dataset must be valid');
const model = buildModel(demo);

describe('hidden domains', () => {
  it('lists every domain the map draws, the components without one last', () => {
    expect(domainIds(model)).toEqual([
      'customer-experience',
      'payments',
      'accounting',
      NO_DOMAIN_ID,
    ]);
  });

  it('reads and writes them in the order of the dataset, keeping the rest of the address', () => {
    const route = parseHash('#/?dataset=demo&graph=map');
    const hash = hidingHash(model, route, [NO_DOMAIN_ID, 'payments', 'payments']);
    const params = parseHash(hash).params;
    expect(hiddenDomains(params)).toEqual(['payments', NO_DOMAIN_ID]);
    expect(params.get('graph')).toBe('map');
    expect(parseHash(hidingHash(model, parseHash(hash), [])).params.has('hide')).toBe(false);
  });

  it('clears a selection that it hides, and keeps one that stays drawn', () => {
    const selected = (hash: string, hidden: string[]) =>
      parseHash(hidingHash(model, parseHash(hash), hidden)).params.get('select');
    expect(selected('#/?select=component:transfer-service', ['payments'])).toBeNull();
    expect(selected('#/?select=domain:payments', ['payments'])).toBeNull();
    expect(selected('#/?select=component:transfer-service', ['accounting'])).toBe(
      'component:transfer-service',
    );
  });

  it('finds the domains that talk with a domain, either way', () => {
    const near = neighbourDomains(model, 'payments');
    expect(near.has('customer-experience')).toBe(true);
    expect(near.has('payments')).toBe(false);
    for (const interaction of model.interactions.values()) {
      const of = (id: string) => model.components.get(id)?.domainId ?? NO_DOMAIN_ID;
      const [source, target] = [of(interaction.sourceId), of(interaction.targetId)];
      if (source === 'payments' && target !== 'payments') expect(near.has(target)).toBe(true);
      if (target === 'payments' && source !== 'payments') expect(near.has(source)).toBe(true);
    }
  });
});
