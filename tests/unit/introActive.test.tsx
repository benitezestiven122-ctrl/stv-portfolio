import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import * as ReactNS from 'react';
(globalThis as any).React = ReactNS;
const h = vi.hoisted(() => ({
  active: false,
  handle: null as any,
  createArgs: [] as any[],
}));

vi.mock('../../src/lib/useActive', () => ({ useActive: () => h.active }));
vi.mock('../../src/components/intro/createIntro', () => ({
  createIntro: (_canvas: unknown, opts: unknown) => {
    h.createArgs.push(opts);
    h.handle = { setActive: vi.fn(), dispose: vi.fn() };
    return Promise.resolve(h.handle);
  },
}));

import Intro from '../../src/components/intro/Intro';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;

const mount = async () => {
  await act(async () => {
    root.render(<Intro locale="es" word="MO" logoSrc="/logo.png" />);
  });
  await act(async () => {
    await Promise.resolve();
  });
};

beforeEach(() => {
  h.active = false;
  h.handle = null;
  h.createArgs.length = 0;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  const gl = { getExtension: () => null };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => gl) as any);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Intro activity gating', () => {
  test('passes active:false to createIntro and never forces setActive(true)', async () => {
    h.active = false;
    await mount();
    expect(h.createArgs[0].active).toBe(false);
    expect(h.handle.setActive).toHaveBeenCalledWith(false);
    expect(h.handle.setActive).not.toHaveBeenCalledWith(true);
  });

  test('passes active:true when visible', async () => {
    h.active = true;
    await mount();
    expect(h.createArgs[0].active).toBe(true);
    expect(h.handle.setActive).toHaveBeenCalledWith(true);
  });

  test('forwards later active changes to the handle', async () => {
    h.active = false;
    await mount();
    h.active = true;
    await act(async () => {
      root.render(<Intro locale="es" word="MO" logoSrc="/logo.png" />);
    });
    expect(h.handle.setActive).toHaveBeenLastCalledWith(true);
    h.active = false;
    await act(async () => {
      root.render(<Intro locale="es" word="MO" logoSrc="/logo.png" />);
    });
    expect(h.handle.setActive).toHaveBeenLastCalledWith(false);
  });
});
