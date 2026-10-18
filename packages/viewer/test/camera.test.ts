import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cameraKey, keepCamera, keptCamera } from '../src/graph/map/camera.ts';

describe('the camera a map page was left with', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is kept by the address without the selection', () => {
    expect(cameraKey('#/home?dataset=demo&select=domain:payments')).toBe(
      cameraKey('#/home?dataset=demo'),
    );
    expect(cameraKey('#/?domain=payments&dataset=demo')).toBe(
      cameraKey('#/?dataset=demo&domain=payments'),
    );
    expect(cameraKey('#/?dataset=demo&domain=payments')).not.toBe(cameraKey('#/?dataset=demo'));
  });

  it('comes back for a pane of about the same size only', () => {
    const key = cameraKey('#/home?dataset=demo');
    keepCamera(key, { x: -120, y: 40, zoom: 0.9 }, { width: 800, height: 600 });
    expect(keptCamera(key, { width: 820, height: 590 })).toEqual({ x: -120, y: 40, zoom: 0.9 });
    expect(keptCamera(key, { width: 1200, height: 600 })).toBeUndefined();
    expect(keptCamera(cameraKey('#/flows?dataset=demo'), { width: 800, height: 600 })).toBe(
      undefined,
    );
  });

  it('is left out when the browser keeps nothing', () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    const key = cameraKey('#/home');
    expect(() => keepCamera(key, { x: 0, y: 0, zoom: 1 }, { width: 1, height: 1 })).not.toThrow();
    expect(keptCamera(key, { width: 1, height: 1 })).toBeUndefined();
  });
});
