import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import WorksWheel from '@/components/disciplines/WorksWheel';
import type { DisciplineItem } from '@/components/disciplines/items';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const items = (n: number): DisciplineItem[] =>
  Array.from({ length: n }, (_, i) => ({
    slug: `p-${i + 1}`,
    image: `https://cdn.example/p-${i + 1}.webp`,
    fallback: `/placeholders/projects/ilustracion-p-${i + 1}.webp`,
    title: `Title ${i + 1}`,
    legend: `Legend ${i + 1}`,
    href: `/es/ilustracion/p-${i + 1}/`,
  }));

let webgl = true;
let reduced = false;
let visible = true;
let ioDisconnects = 0;
let roDisconnects = 0;
let frames = new Map<number, FrameRequestCallback>();
let nextFrame = 1;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  webgl = true;
  reduced = false;
  visible = true;
  ioDisconnects = 0;
  roDisconnects = 0;
  frames = new Map();
  nextFrame = 1;
  sessionStorage.clear();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (type: string) {
    if (type === '2d') return null;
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
        this.cb([{ isIntersecting: visible } as IntersectionObserverEntry], this as never);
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
      disconnect() {
        roDisconnects++;
      }
    },
  );
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    const id = nextFrame++;
    frames.set(id, cb);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    frames.delete(id);
  });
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
  act(() => root.render(<WorksWheel items={list} discipline="ilustracion" ambient="/a.webp" label="Ilustración" />));
}

/** Runs queued animation frames until the wheel settles. */
function flush(limit = 400) {
  act(() => {
    for (let k = 0; k < limit && frames.size; k++) {
      const batch = [...frames.values()];
      frames.clear();
      batch.forEach((cb) => cb(performance.now()));
    }
  });
}

const grid = () => document.querySelector<HTMLElement>('[data-discipline-grid]')!;
const wheel = () => container.querySelector<HTMLElement>('[data-wheel]')!;
const front = () => container.querySelector<HTMLAnchorElement>('[data-wheel-front]')!;
const cards = () => container.querySelectorAll<HTMLAnchorElement>('[data-wheel-card]');
const key = (k: string, target: Element = wheel()) =>
  act(() => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  });

describe('WorksWheel', () => {
  it.each([1, 4, 12])('renders %i cards (no gaps), finite transforms and a front link', (n) => {
    mount(items(n));
    flush();
    expect(cards()).toHaveLength(n);
    for (const c of cards()) expect(c.style.transform).not.toMatch(/NaN|Infinity/);
    expect(front().getAttribute('href')).toBe('/es/ilustracion/p-1/');
    expect(wheel().dataset.mode).toBe('ring');
    expect(grid().hidden).toBe(true);
  });

  it.each([1, 4, 12])('arrows turn the drum through every one of %i items and clamp at the ends', (n) => {
    mount(items(n));
    key('ArrowDown');
    flush();
    expect(wheel().dataset.mode).toBe('drum');
    expect(front().getAttribute('href')).toBe('/es/ilustracion/p-1/');
    for (let i = 0; i < n + 2; i++) key('ArrowDown');
    flush();
    expect(front().getAttribute('href')).toBe(`/es/ilustracion/p-${n}/`);
    expect(wheel().dataset.frontSlug).toBe(`p-${n}`);
  });

  it('Enter on the wheel opens the ring, then opens the front project', () => {
    mount(items(4));
    key('Enter');
    flush();
    expect(wheel().dataset.mode).toBe('drum');
    const clicked = vi.fn((e: Event) => e.preventDefault());
    front().addEventListener('click', clicked);
    key('Enter');
    expect(clicked).toHaveBeenCalled();
    expect(sessionStorage.getItem('stv:front:ilustracion')).toBe('p-1');
  });

  it('clicking a ring card turns it to the front instead of navigating', () => {
    mount(items(6));
    const card = cards()[3];
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
    act(() => {
      card.dispatchEvent(ev);
    });
    expect(ev.defaultPrevented).toBe(true);
    flush();
    expect(front().getAttribute('href')).toBe('/es/ilustracion/p-4/');
  });

  it('clicking the front card on the drum navigates and remembers it', () => {
    sessionStorage.setItem('stv:front:ilustracion', 'p-2');
    mount(items(4));
    flush();
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
    act(() => {
      cards()[1].dispatchEvent(ev);
    });
    expect(ev.defaultPrevented).toBe(false);
    expect(sessionStorage.getItem('stv:front:ilustracion')).toBe('p-2');
  });

  it('index buttons bring their item to the front', () => {
    mount(items(5));
    const btn = container.querySelectorAll<HTMLButtonElement>('[data-wheel-index] button')[2];
    act(() => btn.click());
    flush();
    expect(front().getAttribute('href')).toBe('/es/ilustracion/p-3/');
  });

  it('keeps the saved front project (back navigation re-mounts on the drum)', () => {
    sessionStorage.setItem('stv:front:ilustracion', 'p-3');
    mount(items(6));
    expect(wheel().dataset.mode).toBe('drum');
    expect(front().getAttribute('href')).toBe('/es/ilustracion/p-3/');
  });

  it('an unknown saved slug falls back to the ring', () => {
    sessionStorage.setItem('stv:front:ilustracion', 'gone');
    mount(items(3));
    expect(wheel().dataset.mode).toBe('ring');
  });

  it('a failing image swaps to its placeholder, then hides (card + title stay, never black)', () => {
    mount(items(2));
    const img = container.querySelector<HTMLImageElement>('[data-wheel-card] img')!;
    act(() => img.dispatchEvent(new Event('error')));
    expect(img.getAttribute('src')).toBe('/placeholders/projects/ilustracion-p-1.webp');
    act(() => img.dispatchEvent(new Event('error')));
    expect(img.hidden).toBe(true);
    expect(img.closest('[data-wheel-card]')!.textContent).toContain('Title 1');
  });

  it('without WebGL it renders nothing and reveals ProjectGrid', () => {
    webgl = false;
    mount(items(4));
    expect(wheel()).toBeNull();
    expect(grid().hidden).toBe(false);
  });

  it('with no items it reveals ProjectGrid', () => {
    mount([]);
    expect(wheel()).toBeNull();
    expect(grid().hidden).toBe(false);
  });

  it('reduced motion is static: input jumps, no animation frames', () => {
    reduced = true;
    mount(items(4));
    expect(wheel().dataset.static).toBe('true');
    key('ArrowDown');
    key('ArrowDown');
    expect(frames.size).toBe(0);
    expect(front().getAttribute('href')).toBe('/es/ilustracion/p-2/');
  });

  it('pauses off-screen: no frames while not intersecting', () => {
    visible = false;
    mount(items(4));
    key('ArrowDown');
    expect(frames.size).toBe(0);
  });

  it('wheel input past the end lets the page scroll; inside the range it is captured', () => {
    mount(items(3));
    const stage = container.querySelector<HTMLElement>('[data-wheel-stage]')!;
    const inside = new WheelEvent('wheel', { deltaY: 300, cancelable: true, bubbles: true });
    act(() => {
      stage.dispatchEvent(inside);
    });
    expect(inside.defaultPrevented).toBe(true);
    const up = new WheelEvent('wheel', { deltaY: -5000, cancelable: true, bubbles: true });
    act(() => {
      stage.dispatchEvent(up);
    });
    expect(up.defaultPrevented).toBe(false);
  });

  it('frees frames, listeners, timers and observers on unmount', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const add = vi.spyOn(EventTarget.prototype, 'addEventListener');
    const remove = vi.spyOn(EventTarget.prototype, 'removeEventListener');
    mount(items(12));
    const stage = container.querySelector<HTMLElement>('[data-wheel-stage]')!;
    act(() => {
      stage.dispatchEvent(new WheelEvent('wheel', { deltaY: 200, cancelable: true }));
    });
    expect(frames.size).toBeGreaterThan(0);
    act(() => root.unmount());
    root = createRoot(container);
    expect(frames.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    const added = add.mock.calls.filter((c) => c[0] === 'wheel').length;
    const removed = remove.mock.calls.filter((c) => c[0] === 'wheel').length;
    expect(added).toBeGreaterThan(0);
    expect(removed).toBe(added);
    expect(ioDisconnects).toBeGreaterThan(0);
    expect(roDisconnects).toBeGreaterThan(0);
    vi.useRealTimers();
  });
});
