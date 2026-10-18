import { describe, expect, it } from 'vitest';
import {
  CONTRACT_RENDERERS_UNDER_TEST,
  DATA_RENDERERS_UNDER_TEST,
  DEPLOYMENT_RENDERERS_UNDER_TEST,
  FLOW_RENDERERS_UNDER_TEST,
  GRAPH_RENDERERS_UNDER_TEST,
} from '../../../e2e/renderers.ts';
import { GLOBAL_PARAMS } from '../src/app/router.ts';
import { CONTRACT_RENDERERS } from '../src/contracts/active.ts';
import { CONTRACT_RENDERER_API_VERSION } from '../src/contracts/renderer.ts';
import { DATA_RENDERERS } from '../src/data/active.ts';
import { DATA_RENDERER_API_VERSION, type DataTarget } from '../src/data/renderer.ts';
import { DEPLOYMENT_RENDERERS } from '../src/deployment/active.ts';
import { DEPLOYMENT_RENDERER_API_VERSION } from '../src/deployment/renderer.ts';
import { FLOW_RENDERERS } from '../src/flows/active.ts';
import { FLOW_RENDERER_API_VERSION } from '../src/flows/renderer.ts';
import { GRAPH_RENDERERS, graphRendererFor } from '../src/graph/active.ts';
import { GRAPH_RENDERER_API_VERSION } from '../src/graph/renderer.ts';

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

describe('the graph renderers', () => {
  it('are all run by the journeys, with the pages they draw', () => {
    expect(
      GRAPH_RENDERERS.map((renderer) => ({
        id: renderer.id,
        pages: (['overview', 'component'] as const).filter(
          (page) => renderer.draws?.({ page, perspective: 'logical' }) ?? true,
        ),
      })),
    ).toEqual(GRAPH_RENDERERS_UNDER_TEST.map(({ id, pages }) => ({ id, pages })));
  });

  it('have distinct IDs that fit into addresses, on the current interface version', () => {
    expect(new Set(GRAPH_RENDERERS.map((renderer) => renderer.id)).size).toBe(
      GRAPH_RENDERERS.length,
    );
    for (const renderer of GRAPH_RENDERERS) {
      expect(renderer.id).toMatch(ID);
      expect(renderer.apiVersion, renderer.id).toBe(GRAPH_RENDERER_API_VERSION);
      for (const name of renderer.params ?? []) expect(name).toMatch(ID);
    }
  });

  it('draw every page: the default the logical ones, another the deployment perspective', () => {
    for (const page of ['overview', 'component'] as const) {
      expect(GRAPH_RENDERERS[0]?.draws?.({ page, perspective: 'logical' }) ?? true, page).toBe(
        true,
      );
      for (const perspective of ['logical', 'deployment'] as const) {
        const target = { page, perspective };
        expect(graphRendererFor(null, target).renderer.draws?.(target) ?? true).toBe(true);
      }
    }
  });
});

describe('the flow renderers', () => {
  it('are all run by the journeys', () => {
    expect(FLOW_RENDERERS.map((renderer) => renderer.id)).toEqual(FLOW_RENDERERS_UNDER_TEST);
  });

  it('have distinct IDs that fit into addresses, on the current interface version', () => {
    expect(new Set(FLOW_RENDERERS.map((renderer) => renderer.id)).size).toBe(FLOW_RENDERERS.length);
    for (const renderer of FLOW_RENDERERS) {
      expect(renderer.id).toMatch(ID);
      expect(renderer.apiVersion, renderer.id).toBe(FLOW_RENDERER_API_VERSION);
      for (const name of renderer.params ?? []) expect(name).toMatch(ID);
    }
  });
});

describe('the data renderers', () => {
  const pages: Record<string, DataTarget> = {
    home: {},
    store: { storeId: 'wallet-store', selection: { type: 'store', id: 'wallet-store' } },
    entity: {
      storeId: 'wallet-store',
      entityId: 'transfers-table',
      selection: { type: 'entity', id: 'transfers-table' },
    },
    component: { selection: { type: 'component', id: 'transfer-service' } },
  };

  it('are all run by the journeys, with the pages they draw', () => {
    expect(
      DATA_RENDERERS.map((renderer) => ({
        id: renderer.id,
        pages: Object.entries(pages)
          .filter(([, target]) => renderer.draws?.(target) ?? true)
          .map(([page]) => page),
      })),
    ).toEqual(DATA_RENDERERS_UNDER_TEST);
  });

  it('have distinct IDs that fit into addresses, on the current interface version', () => {
    expect(new Set(DATA_RENDERERS.map((renderer) => renderer.id)).size).toBe(DATA_RENDERERS.length);
    for (const renderer of DATA_RENDERERS) {
      expect(renderer.id).toMatch(ID);
      expect(renderer.apiVersion, renderer.id).toBe(DATA_RENDERER_API_VERSION);
      for (const name of renderer.params ?? []) expect(name).toMatch(ID);
    }
  });

  it('let the default draw every page', () => {
    const fallback = DATA_RENDERERS[0];
    for (const [page, target] of Object.entries(pages)) {
      expect(fallback?.draws?.(target) ?? true, page).toBe(true);
    }
  });
});

describe('the contract renderers', () => {
  it('are all run by the journeys, with the pages they draw', () => {
    expect(
      CONTRACT_RENDERERS.map((renderer) => ({
        id: renderer.id,
        pages: (['home', 'document'] as const).filter(
          (page) => renderer.draws?.(page === 'home' ? {} : { documentId: 'any' }) ?? true,
        ),
      })),
    ).toEqual(CONTRACT_RENDERERS_UNDER_TEST.map(({ id, pages }) => ({ id, pages })));
  });

  it('have distinct IDs that fit into addresses, on the current interface version', () => {
    expect(new Set(CONTRACT_RENDERERS.map((renderer) => renderer.id)).size).toBe(
      CONTRACT_RENDERERS.length,
    );
    for (const renderer of CONTRACT_RENDERERS) {
      expect(renderer.id).toMatch(ID);
      expect(renderer.apiVersion, renderer.id).toBe(CONTRACT_RENDERER_API_VERSION);
      for (const name of renderer.params ?? []) expect(name).toMatch(ID);
    }
  });

  it('let the default draw every page', () => {
    const fallback = CONTRACT_RENDERERS[0];
    expect(fallback?.draws?.({}) ?? true).toBe(true);
    expect(fallback?.draws?.({ documentId: 'any' }) ?? true).toBe(true);
  });
});

describe('address parameters', () => {
  it('keep the dot for renderer parameters', () => {
    for (const name of GLOBAL_PARAMS) expect(name).not.toContain('.');
  });
});

describe('the deployment renderers', () => {
  it('are all run by the journeys', () => {
    expect(DEPLOYMENT_RENDERERS.map((renderer) => renderer.id)).toEqual(
      DEPLOYMENT_RENDERERS_UNDER_TEST.map((item) => item.id),
    );
  });

  it('have distinct IDs that fit into addresses, on the current interface version', () => {
    expect(new Set(DEPLOYMENT_RENDERERS.map((renderer) => renderer.id)).size).toBe(
      DEPLOYMENT_RENDERERS.length,
    );
    for (const renderer of DEPLOYMENT_RENDERERS) {
      expect(renderer.id).toMatch(ID);
      expect(renderer.apiVersion, renderer.id).toBe(DEPLOYMENT_RENDERER_API_VERSION);
      for (const name of renderer.params ?? []) expect(name).toMatch(ID);
    }
  });
});
