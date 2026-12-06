import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { DisciplineItem } from '@/components/disciplines/items';
import type { HaloOptions } from '@/components/disciplines/haloGl';

// The three.js engine is exercised in the browser (tests/e2e/discipline-desarrollo.spec.ts:
// memcheck, real render). Here: the React shell around a fake engine.
let created: HaloOptions[] = [];
let disposed = 0;
let failCreate = false;
const steps: number[] = [];
vi.mock('@/components/disciplines/haloGl', () => ({
  haloStats: { contexts: 0, geometries: 0, textures: 0, programs: 0 },
  createHalo: (o: HaloOptions) => {
    if (failCreate) throw new Error('shader compile failed');
    created.push(o);
    return {
      step: (by: number) => {
        steps.push(by);
        const n = o.slots.length;
        o.onFront?.((((steps.reduce((a, b) => a + b, o.initialSlot)) % n) + n) % n);
      },
      setRunning: () => {},
      dispose: () => disposed++,
      sources: () => o.covers.map(() => 'title'),
      goal: () => 0,
    };
  },
}));

import HaloRing from '@/components/disciplines/HaloRing';
import { haloSlots } from '@/components/disciplines/halo';

const items = (n: number): DisciplineItem[] =>
  Array.from({ length: n }, (_, i) => ({
    slug: `p-${i + 1}`,
    image: `https://cdn.example/p-${i + 1}.jpg`,
    fallback: `/placeholders/projects/desarrollo-p-${i + 1}.webp`,
    title: `Proyecto ${i + 1}`,
    legend: `Legend ${i + 1}`,
    href: `/es/desarrollo/p-${i + 1}/`,
  }));

let webgl = true;
let reduced = false;
let container: HTMLDivElement;
let root: Root;
const ring = () => container.querySelector<HTMLElement>('[data-halo]');
const grid = () => document.querySelector<HTMLElement>('[data-discipline-grid]')!;
const front = () => container.querySelector<HTMLAnchorElement>('[data-halo-front]')!;

beforeEach(() => {
  created = [];
  disposed = 0;
  failCreate = false;
  steps.length = 0;
  webgl = true;
  reduced = false;
  sessionStorage.clear();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () {
    return webgl ? ({ getExtension: () => ({ loseContext() {} }) } as unknown as WebGLRenderingContext) : null;
  } as never);
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('reduce') ? reduced : false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private cb: IntersectionObserverCallback) {}
      observe() {
        this.cb([{ isIntersecting: true } as IntersectionObserverEntry], this as never);
      }
      disconnect() {}
    },
  );
  document.body.innerHTML = '<div data-discipline-grid hidden></div>';
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function mount(list: DisciplineItem[]) {
  act(() => root.render(<HaloRing items={list} discipline="desarrollo" ambient="/a.webp" />));
}

describe('HaloRing', () => {
  it.each([1, 4, 12])('renders %i items: full ring, front link, a11y list, dither cell passed', (n) => {
    mount(items(n));
    expect(ring()!.dataset.ready).toBe('true');
    expect(ring()!.dataset.slots).toBe(String(haloSlots(n).length));
    expect(created).toHaveLength(1);
    expect(created[0].covers).toHaveLength(n);
    expect(created[0].cell).toBeGreaterThan(0);
    expect(front().getAttribute('href')).toBe('/es/desarrollo/p-1/');
    expect(container.querySelector('[data-halo-count]')!.textContent).toContain(`/ ${String(n).padStart(2, '0')}`);
    expect(container.querySelectorAll('[role="option"]')).toHaveLength(n);
    expect(container.querySelector('.halo-ambient')).not.toBeNull();
    expect(grid().hidden).toBe(true);
  });

  it('without WebGL it renders nothing and reveals ProjectGrid', () => {
    webgl = false;
    mount(items(4));
    expect(ring()).toBeNull();
    expect(created).toHaveLength(0);
    expect(grid().hidden).toBe(false);
  });

  it('an engine init failure falls back to ProjectGrid', () => {
    failCreate = true;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mount(items(4));
    expect(ring()).toBeNull();
    expect(grid().hidden).toBe(false);
    expect(warn).toHaveBeenCalled();
  });

  it('context loss (onLost) falls back to ProjectGrid and disposes the engine', () => {
    mount(items(4));
    act(() => created[0].onLost!());
    expect(ring()).toBeNull();
    expect(grid().hidden).toBe(false);
    expect(disposed).toBe(1);
  });

  it('with no items it reveals ProjectGrid', () => {
    mount([]);
    expect(ring()).toBeNull();
    expect(grid().hidden).toBe(false);
  });

  it('keeps the saved front project', () => {
    sessionStorage.setItem('stv:front:desarrollo', 'p-3');
    mount(items(6));
    expect(created[0].initialSlot).toBe(2);
    expect(front().getAttribute('href')).toBe('/es/desarrollo/p-3/');
  });

  it('arrow keys step the ring; clicking the front remembers it; Enter opens it', () => {
    mount(items(4));
    act(() => ring()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })));
    expect(steps).toEqual([1]);
    expect(front().dataset.slug).toBe('p-2');
    act(() => ring()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })));
    expect(steps).toEqual([1, -1]);
    const clicks = vi.fn((e: Event) => e.preventDefault());
    front().addEventListener('click', clicks);
    act(() => ring()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    expect(clicks).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('stv:front:desarrollo')).toBe('p-1');
  });

  it('reduced motion is static', () => {
    reduced = true;
    mount(items(4));
    expect(ring()!.dataset.static).toBe('true');
    expect(created[0].reduced).toBe(true);
  });

  it('disposes the engine and the debug hook on unmount', () => {
    mount(items(4));
    expect((window as unknown as { __halo?: unknown }).__halo).toBeDefined();
    act(() => root.unmount());
    root = createRoot(container);
    expect(disposed).toBe(1);
    expect((window as unknown as { __halo?: unknown }).__halo).toBeUndefined();
  });
});
