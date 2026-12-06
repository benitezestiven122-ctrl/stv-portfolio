import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { gsap } from 'gsap';
import EndlessCorridor from '@/components/disciplines/EndlessCorridor';
import { corridorSlots } from '@/components/disciplines/corridor';
import type { DisciplineItem } from '@/components/disciplines/items';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const items = (n: number): DisciplineItem[] =>
  Array.from({ length: n }, (_, i) => ({
    slug: `p-${i + 1}`,
    image: `https://cdn.example/p-${i + 1}.webp`,
    fallback: `/placeholders/projects/motion-p-${i + 1}.webp`,
    title: `Title ${i + 1}`,
    legend: `Legend ${i + 1}`,
    href: `/es/motion/p-${i + 1}/`,
  }));

let webgl = true;
let reduced = false;
let ioDisconnects = 0;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  webgl = true;
  reduced = false;
  ioDisconnects = 0;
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
  act(() => root.render(<EndlessCorridor items={list} discipline="motion" ambient="/a.webp" />));
}

const grid = () => document.querySelector<HTMLElement>('[data-discipline-grid]')!;

describe('EndlessCorridor', () => {
  it.each([1, 4, 12])('renders %i items with no gaps and a front link', (n) => {
    mount(items(n));
    const planes = container.querySelectorAll('[data-corridor-plane]');
    expect(planes).toHaveLength(corridorSlots(n).length);
    const front = container.querySelector<HTMLAnchorElement>('[data-corridor-front]')!;
    expect(front.getAttribute('href')).toMatch(/^\/es\/motion\/p-\d+\/$/);
    expect(grid().hidden).toBe(true);
  });

  it('a failing image swaps to its placeholder, then to the CRT card (never black)', () => {
    mount(items(1));
    const img = container.querySelector<HTMLImageElement>('[data-corridor-plane] img')!;
    act(() => img.dispatchEvent(new Event('error')));
    expect(img.getAttribute('src')).toBe('/placeholders/projects/motion-p-1.webp');
    act(() => img.dispatchEvent(new Event('error')));
    expect(img.hidden).toBe(true);
    expect(img.closest('[data-corridor-plane]')!.textContent).toContain('Title 1');
  });

  it('without WebGL it renders nothing and reveals ProjectGrid', () => {
    webgl = false;
    mount(items(4));
    expect(container.querySelector('[data-corridor]')).toBeNull();
    expect(grid().hidden).toBe(false);
  });

  it('with no items it reveals ProjectGrid', () => {
    mount([]);
    expect(container.querySelector('[data-corridor]')).toBeNull();
    expect(grid().hidden).toBe(false);
  });

  it('keeps the saved front project', () => {
    sessionStorage.setItem('stv:front:motion', 'p-3');
    mount(items(6));
    expect(container.querySelector('[data-corridor-front]')!.getAttribute('href')).toBe('/es/motion/p-3/');
  });

  it('clicking a plane remembers it as front', () => {
    mount(items(4));
    const plane = container.querySelectorAll<HTMLAnchorElement>('[data-corridor-plane]')[1];
    plane.addEventListener('click', (e) => e.preventDefault());
    act(() => plane.click());
    expect(sessionStorage.getItem('stv:front:motion')).toBe(plane.dataset.slug);
  });

  it('reduced motion is static: no tweens', () => {
    reduced = true;
    mount(items(4));
    expect(container.querySelector('[data-corridor]')!.getAttribute('data-static')).toBe('true');
    expect(gsap.globalTimeline.getChildren().length).toBe(0);
  });

  it('frees tweens, listeners and observers on unmount', () => {
    const before = gsap.globalTimeline.getChildren().length;
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    mount(items(12));
    expect(gsap.globalTimeline.getChildren().length).toBeGreaterThan(before);
    act(() => root.unmount());
    root = createRoot(container);
    expect(gsap.globalTimeline.getChildren().length).toBe(before);
    const added = add.mock.calls.map((c) => c[0]);
    const removed = remove.mock.calls.map((c) => c[0]);
    for (const type of added) expect(removed).toContain(type);
    expect(ioDisconnects).toBeGreaterThan(0);
  });
});
