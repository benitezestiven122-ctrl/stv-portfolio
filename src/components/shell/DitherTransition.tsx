import { useEffect, useRef } from 'react';
import { bayer8 } from '../../lib/dither/bayer.glsl';
import { ditherGrid } from '../../lib/dither/ditherEdge';
import { DITHER_CELL, DITHER_CELL_LOW, DITHER_PAGE } from '../../lib/dither/constants';

const SAFETY_MS = 3000;
const COVER_MS = 350;
const REVEAL_MS = 450;

/**
 * Fixed full-screen dither overlay (Canvas2D at cell resolution, no WebGL
 * context). Persisted across ClientRouter swaps. pointer-events: none always;
 * hidden while idle and never shown with reduced motion.
 */
export default function DitherTransition() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const rgb = parseInt(DITHER_PAGE.slice(1), 16);
    let raf = 0;
    let token = 0;

    const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cell = () =>
      window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768
        ? DITHER_CELL_LOW
        : DITHER_CELL;

    const size = () => {
      // cell is in device px: grid over the device-pixel viewport, CSS-scaled up.
      const { cols, rows } = ditherGrid(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1, cell());
      if (canvas.width !== cols || canvas.height !== rows) {
        canvas.width = cols;
        canvas.height = rows;
      }
    };

    const draw = (p: number) => {
      const { width: w, height: h } = canvas;
      const img = ctx.createImageData(w, h);
      const r = (rgb >> 16) & 255, g = (rgb >> 8) & 255, b = rgb & 255;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (p > bayer8(x, y)) {
            const k = (y * w + x) * 4;
            img.data[k] = r; img.data[k + 1] = g; img.data[k + 2] = b; img.data[k + 3] = 255;
          }
        }
      }
      ctx.putImageData(img, 0, 0);
    };

    const run = (from: number, to: number, ms: number): Promise<void> => {
      const my = ++token;
      cancelAnimationFrame(raf);
      return new Promise((resolve) => {
        const t0 = performance.now();
        const tick = (now: number) => {
          if (my !== token) return resolve();
          const k = Math.min(1, (now - t0) / ms);
          draw(from + (to - from) * k);
          if (k < 1) raf = requestAnimationFrame(tick);
          else resolve();
        };
        raf = requestAnimationFrame(tick);
        // rAF is throttled in background tabs; never stall navigation on it.
        window.setTimeout(() => { if (my === token) { draw(to); resolve(); } }, ms + 120);
      });
    };

    let safety = 0;
    const reset = () => {
      window.clearTimeout(safety);
      token++;
      cancelAnimationFrame(raf);
      delete canvas.dataset.active;
    };

    const onBefore = (e: Event) => {
      if (reduced()) return;
      const ev = e as Event & { loader: () => Promise<void> };
      size();
      canvas.dataset.active = 'true';
      const covered = run(0, 1, COVER_MS);
      window.clearTimeout(safety);
      // If after-swap never fires (aborted nav, error), dissolve and hide anyway.
      safety = window.setTimeout(() => {
        if (canvas.dataset.active !== 'true') return;
        draw(1);
        const my = token + 1;
        void run(1, 0, REVEAL_MS).then(() => {
          if (my === token) delete canvas.dataset.active;
        });
      }, SAFETY_MS);
      const original = ev.loader;
      ev.loader = async () => {
        await Promise.all([original(), covered]);
      };
    };

    const onAfterSwap = () => {
      window.clearTimeout(safety);
      if (canvas.dataset.active !== 'true') return;
      size();
      draw(1);
      const done = run(1, 0, REVEAL_MS);
      const my = token;
      void done.then(() => {
        if (my === token) delete canvas.dataset.active;
      });
    };

    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) reset();
    };
    window.addEventListener('pageshow', onPageShow);
    document.addEventListener('astro:before-preparation', onBefore);
    document.addEventListener('astro:after-swap', onAfterSwap);
    return () => {
      document.removeEventListener('astro:before-preparation', onBefore);
      document.removeEventListener('astro:after-swap', onAfterSwap);
      window.removeEventListener('pageshow', onPageShow);
      window.clearTimeout(safety);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      data-dither-transition
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        zIndex: 9999,
        pointerEvents: 'none',
        imageRendering: 'pixelated',
      }}
    />
  );
}
