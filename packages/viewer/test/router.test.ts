import { describe, expect, it } from 'vitest';
import {
  FILTER_PARAMS,
  GLOBAL_PARAMS,
  parseHash,
  RENDERER_PARAMS,
  routeHash,
  routeSegments,
  SCOPE_PARAMS,
} from '../src/app/router.ts';
import { readRendererState, rendererChanges } from '../src/renderers/state.ts';

describe('address parameters', () => {
  it('keep the dataset, the filters, the scope of the map and the renderer choices across views', () => {
    expect(GLOBAL_PARAMS).toEqual([
      'dataset',
      ...FILTER_PARAMS,
      ...SCOPE_PARAMS,
      ...RENDERER_PARAMS,
    ]);
  });

  it('do not count the scope of the map as a filter of every page', () => {
    for (const name of SCOPE_PARAMS) expect(FILTER_PARAMS).not.toContain(name);
  });

  it('do not count renderer choices as filters', () => {
    for (const name of RENDERER_PARAMS) expect(FILTER_PARAMS).not.toContain(name);
  });
});

describe('routeSegments', () => {
  it('rebuilds the path of every view', () => {
    for (const hash of [
      '#/',
      '#/home',
      '#/component/ledger-service',
      '#/pair/web-wallet/api-gateway',
      '#/flows',
      '#/flow/top-up',
      '#/flow/top-up/step/book-entry.write-entry',
      '#/contract/provider-api',
      '#/data',
      '#/data/wallet-store',
      '#/data/wallet-store/wallets',
      '#/deployment',
      '#/coverage',
      '#/glossary',
      '#/diagnostics',
    ]) {
      const segments = routeSegments(parseHash(hash));
      expect(`#/${segments.join('/')}`, hash).toBe(hash);
    }
  });
});

describe('routeHash', () => {
  it('keeps every parameter of the view and changes only the given ones', () => {
    const route = parseHash('#/component/ledger-service?dataset=demo&depth=2&graph=c4');
    expect(routeHash(route, { graph: 'map', depth: undefined })).toBe(
      '#/component/ledger-service?dataset=demo&graph=map',
    );
  });
});

describe('renderer state', () => {
  const params = new URLSearchParams('graph=c4&c4.level=landscape&c4.other=x&map.zoom=2&depth=2');

  it('reads only the declared parameters of one renderer', () => {
    expect(readRendererState(params, 'c4', ['level'])).toEqual({ level: 'landscape' });
    expect(readRendererState(params, 'radial', ['trail'])).toEqual({});
  });

  it('replaces the parameters of one renderer and leaves the rest alone', () => {
    expect(rendererChanges(params, 'c4', { level: undefined, domain: 'payments' })).toEqual({
      'c4.level': undefined,
      'c4.other': undefined,
      'c4.domain': 'payments',
    });
  });

  it('drops the parameters of every renderer when switching', () => {
    expect(rendererChanges(params, 'list', {}, { others: true })).toEqual({
      'c4.level': undefined,
      'c4.other': undefined,
      'map.zoom': undefined,
    });
  });
});
