import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import DitherHelix from '@/components/disciplines/DitherHelix';
import { helixSlots } from '@/components/disciplines/helix';
import { helixStats } from '@/components/disciplines/helixGl';
import type { DisciplineItem } from '@/components/disciplines/items';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const items = (n: number): DisciplineItem[] =>
  Array.from({ length: n }, (_, i) => ({
    slug: `p-${i + 1}`,
    image: `https://cdn.example/p-${i + 1}.webp`,
    fallback: `/placeholders/projects/vj-p-${i + 1}.webp`,
    title: `Title ${i + 1}`,
    legend: `Legend ${i + 1}`,
    href: `/es/vj/p-${i + 1}/`,
  }));

// ---- fake WebGL2: every method is a no-op; create* return fresh objects ----
let webgl2 = true;
let compileOk = true;
let loseCalls = 0;
let badUniforms: string[] = [];
function fakeGl(): WebGL2RenderingContext {
  const fns: Record<string, unknown> = {
    getShaderParameter: () => compileOk,
    getProgramParameter: () => true,
    getShaderInfoLog: () => 'mock compile error',
    getProgramInfoLog: () => '',
    getError: () => 0,
    NO_ERROR: 0,
    getUniformLocation: (_p: unknown, name: string) => ({ name }),
    getExtension: () => ({ loseContext: () => loseCalls++ }),
    uniform1f: (loc: { name: string }, v: number) => {
      if (!Number.isFinite(v)) badUniforms.push(loc.name);
    },
    uniform2f: (loc: { name: string }, a: number, b: number) => {
      if (!Number.isFinite(a) || !Number.isFinite(b)) badUniforms.push(loc.name);
    },
  };
  return new Proxy({} as WebGL2RenderingContext, {
    get(_t, prop: string | symbol) {
      if (typeof prop !== 'string' || prop === 'then') return undefined;
      if (prop in fns) return fns[prop];
      if (/^[A-Z0-9_]+$/.test(prop)) return 1;
      if (prop.startsWith('create')) return () => ({ kind: prop });
      return () => undefined;
    },
  });
}

// ---- manual RAF + Image capture ----
let frames: FrameRequestCallback[] = [];
let images: HTMLImageElement[] = [];
const flush = (count = 3) => {
  for (let k = 0; k < count; k++) {
    const run = frames;
    frames = [];
    act(() => run.forEach((cb) => cb(performance.now())));
  }
};

let reduced = false;
let ioDisconnects = 0;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  webgl2 = true;
  compileOk = true;
  reduced = false;
  loseCalls = 0;
  ioDisconnects = 0;
  badUniforms = [];
  frames = [];
  images = [];
  sessionStorage.clear();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (type: string) {
    if (type === '2d') return null;
    if (type === 'webgl2') return webgl2 ? fakeGl() : null;
    return { getExtension: () => ({ loseContext() {} }) } as unknown as WebGLRenderingContext;
  } as never);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frames.push(cb);
    return frames.length;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    frames = [];
  });
  const RealImage = window.Image;
  vi.stubGlobal(
    'Image',
    class extends RealImage {
      constructor() {
        super();
        images.push(this);
      }
    },
  );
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
      disconnect() {
        ioDisconnects++;
      }
    },
  );
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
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
  act(() => root.render(<DitherHelix items={list} discipline="vj" ambient="/a.webp" />));
}

const grid = () => document.querySelector<HTMLElement>('[data-discipline-grid]')!;
const helix = () => container.querySelector<HTMLElement>('[data-helix]');
const debug = () => (window as unknown as { __helix?: { sources(): string[] } }).__helix!;

describe('DitherHelix', () => {
  it.each([1, 4, 12])('renders %i items: slots without gaps, finite uniforms, front link', (n) => {
    mount(items(n));
    flush();
    expect(helix()!.dataset.slots).toBe(String(helixSlots(n).length));
    expect(helix()!.dataset.ready).toBe('true');
    expect(badUniforms).toEqual([]);
    const front = container.querySelector<HTMLAnchorElement>('[data-helix-front]')!;
    expect(front.getAttribute('href')).toMatch(/^\/es\/vj\/p-\d+\/$/);
    expect(container.querySelector('[data-helix-count]')!.textContent).toContain(`/ ${String(n).padStart(2, '0')}`);
    expect(container.querySelectorAll('[role="option"]')).toHaveLength(n);
    expect(grid().hidden).toBe(true);
  });

  it('a failing cover tries its placeholder, then keeps the title card (never black)', () => {
    mount(items(1));
    flush(1);
    expect(debug().sources()).toEqual(['title']);
    const first = images.find((i) => i.src.includes('cdn.example'))!;
    act(() => first.onerror!(new Event('error')));
    const fb = images.find((i) => i.src.includes('/placeholders/projects/vj-p-1.webp'))!;
    expect(fb).toBeTruthy();
    act(() => fb.onerror!(new Event('error')));
    expect(debug().sources()).toEqual(['title']);
    expect(helix()!.dataset.loaded).toBe('true');
  });

  it('a loaded cover replaces the title card', () => {
    mount(items(1));
    const first = images.find((i) => i.src.includes('cdn.example'))!;
    act(() => first.onload!(new Event('load')));
    expect(debug().sources()).toEqual(['image']);
  });

  it('without WebGL2 it renders nothing and reveals ProjectGrid', () => {
    webgl2 = false;
    mount(items(4));
    expect(helix()).toBeNull();
    expect(grid().hidden).toBe(false);
  });

  it('a shader compile failure falls back to ProjectGrid and frees what it made', () => {
    compileOk = false;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mount(items(4));
    expect(helix()).toBeNull();
    expect(grid().hidden).toBe(false);
    expect(Object.values(helixStats).every((v) => v === 0)).toBe(true);
    expect(warn).toHaveBeenCalled();
  });

  it('with no items it reveals ProjectGrid', () => {
    mount([]);
    expect(helix()).toBeNull();
    expect(grid().hidden).toBe(false);
  });

  it('keeps the saved front project', () => {
    sessionStorage.setItem('stv:front:vj', 'p-3');
    mount(items(6));
    flush();
    expect(container.querySelector('[data-helix-front]')!.getAttribute('href')).toBe('/es/vj/p-3/');
  });

  it('clicking the front remembers it; arrow keys move the front', () => {
    reduced = true;
    mount(items(4));
    flush();
    const front = container.querySelector<HTMLAnchorElement>('[data-helix-front]')!;
    const before = front.dataset.slug;
    act(() => helix()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })));
    flush();
    expect(front.dataset.slug).not.toBe(before);
    front.addEventListener('click', (e) => e.preventDefault());
    act(() => front.click());
    expect(sessionStorage.getItem('stv:front:vj')).toBe(front.dataset.slug);
  });

  it('reduced motion is static: no running loop', () => {
    reduced = true;
    mount(items(4));
    flush(2);
    expect(helix()!.dataset.static).toBe('true');
    expect(frames).toHaveLength(0);
  });

  it('frees every GL object, the context, RAF, listeners and observers on unmount', () => {
    const add = vi.spyOn(HTMLCanvasElement.prototype, 'addEventListener');
    const remove = vi.spyOn(HTMLCanvasElement.prototype, 'removeEventListener');
    mount(items(12));
    flush();
    expect(helixStats.textures).toBeGreaterThan(12);
    expect(helixStats.contexts).toBe(1);
    act(() => root.unmount());
    root = createRoot(container);
    expect(Object.values(helixStats).every((v) => v === 0)).toBe(true);
    expect(loseCalls).toBeGreaterThan(0);
    expect(frames).toHaveLength(0);
    const added = add.mock.calls.map((c) => c[0]);
    const removed = remove.mock.calls.map((c) => c[0]);
    for (const type of added) expect(removed).toContain(type);
    expect(ioDisconnects).toBeGreaterThan(0);
    expect((window as unknown as { __helix?: unknown }).__helix).toBeUndefined();
  });

  it('three mount/unmount cycles return to the same baseline', () => {
    const snaps: string[] = [];
    for (let k = 0; k < 3; k++) {
      mount(items(6));
      flush();
      snaps.push(JSON.stringify(helixStats));
      act(() => root.unmount());
      root = createRoot(container);
      expect(Object.values(helixStats).every((v) => v === 0)).toBe(true);
    }
    expect(new Set(snaps).size).toBe(1);
  });
});
