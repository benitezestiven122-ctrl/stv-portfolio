import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Project } from '@/lib/types';
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { coverScale, easeInOutQuint, morphDirection, swipeStep, toSlides, wrapIndex, type Slide } from '@/components/projects/morph';

// The WebGL pass is exercised in the browser (tests/e2e/routes.spec.ts: real morph,
// leak counters). Here: pure helpers and the React shell around a fake runner.
let runs: { from: string; to: string; direction: number }[] = [];
let failRun = false;
let finishers: ((ok: boolean) => void)[] = [];
vi.mock('@/components/projects/morphGl', () => ({
  morphStats: { contexts: 0, textures: 0, programs: 0, buffers: 0 },
  loadImage: (src: string) => Promise.resolve({ src, naturalWidth: 16, naturalHeight: 9 }),
  runMorph: (_c: HTMLCanvasElement, from: { src: string }, to: { src: string }, o: { direction: number }) => {
    if (failRun) throw new Error('shader compile failed');
    runs.push({ from: from.src, to: to.src, direction: o.direction });
    let finish!: (ok: boolean) => void;
    const done = new Promise<boolean>((r) => (finish = r));
    finishers.push(finish);
    return { done, dispose: () => finish(false) };
  },
}));

import MorphGallery from '@/components/projects/MorphGallery';

describe('morph helpers', () => {
  it('wrapIndex wraps both ways', () => {
    expect(wrapIndex(3, 3)).toBe(0);
    expect(wrapIndex(-1, 3)).toBe(2);
    expect(wrapIndex(1, 3)).toBe(1);
    expect(wrapIndex(5, 0)).toBe(0);
  });
  it('easeInOutQuint is clamped and symmetric', () => {
    expect(easeInOutQuint(-1)).toBe(0);
    expect(easeInOutQuint(2)).toBe(1);
    expect(easeInOutQuint(0.5)).toBeCloseTo(0.5);
  });
  it('coverScale crops, never stretches', () => {
    expect(coverScale(2, 1)).toEqual([1, 0.5]);
    expect(coverScale(1, 2)).toEqual([0.5, 1]);
  });
  it('morphDirection follows the shortest way round', () => {
    expect(morphDirection(0, 1, 3)).toBe(1);
    expect(morphDirection(2, 0, 3)).toBe(1);
    expect(morphDirection(0, 2, 3)).toBe(-1);
  });
  it('swipeStep needs 48px', () => {
    expect(swipeStep(100, 40)).toBe(1);
    expect(swipeStep(40, 100)).toBe(-1);
    expect(swipeStep(100, 70)).toBe(0);
  });
  it('toSlides keeps images and model posters, drops video, falls back per slot', () => {
    const project = {
      slug: 'proyecto-1',
      discipline: 'motion',
      title: 'P',
      legend: '',
      cover: { kind: 'image', src: '/c.webp', alt: '' },
      gallery: [
        { kind: 'image', src: 'https://cdn.example/a.jpg', alt: 'A' },
        { kind: 'video', src: '/v.mp4', poster: '/v.webp' },
        { kind: 'image', src: '', alt: '' },
        { kind: 'model', src: '' },
      ],
      links: [],
    } as unknown as Project;
    const s = toSlides(project);
    expect(s.map((x) => x.src)).toEqual([
      'https://cdn.example/a.jpg',
      '/placeholders/gallery/motion-proyecto-1-3.webp',
      '/placeholders/models/motion.webp',
    ]);
    expect(s[0].fallback).toBe('/placeholders/gallery/motion-proyecto-1-1.webp');
    expect(s[0].alt).toBe('P 1');
  });
});

const slides = (n: number): Slide[] =>
  Array.from({ length: n }, (_, i) => ({ src: `/g/${i + 1}.webp`, fallback: `/f/${i + 1}.webp`, alt: `P ${i + 1}` }));

let webgl = true;
let reduced = false;
let container: HTMLDivElement;
let root: Root;
const q = <T extends Element = HTMLElement>(s: string) => container.querySelector<T>(s);
const gallery = () => q('[data-morph-gallery]')!;
const counter = () => q('[data-morph-index]')?.textContent;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

beforeEach(() => {
  runs = [];
  finishers = [];
  failRun = false;
  webgl = true;
  reduced = false;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () {
    return (webgl ? { getExtension: () => null } : null) as never;
  });
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce') ? reduced : false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const mount = async (n: number) => {
  await act(async () => root.render(<MorphGallery slides={slides(n)} labels={{ gallery: 'Galería', prev: 'Anterior', next: 'Siguiente' }} />));
  await flush();
};
const key = (k: string) => act(() => { gallery().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); });

describe('MorphGallery', () => {
  it('one image: no controls, no counter', async () => {
    await mount(1);
    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(q('[data-morph-next]')).toBeNull();
    expect(q('[data-morph-prev]')).toBeNull();
    expect(counter()).toBeUndefined();
  });

  it('next arrow morphs and advances the index; canvas only while morphing', async () => {
    await mount(3);
    expect(gallery().dataset.morphMode).toBe('morph');
    expect(counter()).toBe('1 / 3');
    act(() => q<HTMLButtonElement>('[data-morph-next]')!.click());
    await flush();
    expect(counter()).toBe('2 / 3');
    expect(runs).toEqual([{ from: '/g/1.webp', to: '/g/2.webp', direction: 1 }]);
    expect(q('canvas[data-morph-canvas]')).not.toBeNull();
    expect(gallery().dataset.morphShown).toBe('0');
    await act(async () => { finishers[0](true); });
    await flush();
    expect(gallery().dataset.morphShown).toBe('1');
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(q('canvas[data-morph-canvas]')).toBeNull();
  });

  it('keyboard arrows and wrap', async () => {
    await mount(3);
    key('ArrowLeft');
    await flush();
    expect(counter()).toBe('3 / 3');
    expect(runs[0].direction).toBe(-1);
    key('ArrowRight');
    await flush();
    expect(counter()).toBe('1 / 3');
  });

  it('swipe left goes next, short drag does nothing', async () => {
    await mount(3);
    const stage = q('[data-morph-stage]')!;
    const ptr = (type: string, x: number) =>
      act(() => { stage.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: x }), { pointerId: 1 })); });
    ptr('pointerdown', 200); ptr('pointerup', 190);
    await flush();
    expect(counter()).toBe('1 / 3');
    ptr('pointerdown', 200); ptr('pointerup', 100);
    await flush();
    expect(counter()).toBe('2 / 3');
  });

  it('without WebGL: simple fade, no canvas', async () => {
    webgl = false;
    await mount(3);
    expect(gallery().dataset.morphMode).toBe('fade');
    act(() => q<HTMLButtonElement>('[data-morph-next]')!.click());
    await flush();
    expect(counter()).toBe('2 / 3');
    expect(gallery().dataset.morphShown).toBe('1');
    expect(runs).toHaveLength(0);
    expect(q('canvas')).toBeNull();
  });

  it('a failing morph falls back to fade and still shows the slide', async () => {
    failRun = true;
    await mount(2);
    act(() => q<HTMLButtonElement>('[data-morph-next]')!.click());
    await flush();
    expect(gallery().dataset.morphMode).toBe('fade');
    expect(gallery().dataset.morphShown).toBe('1');
    expect(q('canvas')).toBeNull();
  });

  it('reduced motion: fade mode', async () => {
    reduced = true;
    await mount(2);
    expect(gallery().dataset.morphMode).toBe('reduced');
  });
});
