// `desarrollo` discipline: ring of terminal-window cards (adapted from 21st "Halo Ring Hero").
// three.js engine (one context) in haloGl.ts; this file is the React shell: gate, front link,
// keyboard, a11y list, ambient layer. No WebGL2 / shader failure / context loss -> ProjectGrid.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { detectQuality } from '@/lib/quality';
import { useActive } from '@/lib/useActive';
import type { Quality } from '@/lib/shared';
import { DITHER_LIT, ditherCell } from '@/lib/dither/constants';
import type { DisciplineItem } from './items';
import { GridFallbackBoundary, hasWebGL, loadFront, revealGrid, saveFront } from './shared';
import { haloSlots } from './halo';
import { createHalo, haloStats, type HaloEngine } from './haloGl';

export interface HaloRingProps {
  items: DisciplineItem[];
  discipline: string;
  /** Background image (darkened retro props). */
  ambient?: string;
  label?: string;
  /** Terminal text / title-bar colour. */
  accent?: string;
  /** Dither cell in device px; defaults to ditherCell(quality). */
  cell?: number;
}

const css = `
.halo{position:relative;overflow:hidden;height:min(78vh,820px);min-height:420px;isolation:isolate;
  background:#160a1a;outline:none;user-select:none}
.halo:focus-visible{box-shadow:inset 0 0 0 2px #78c0e0}
.halo-ambient{position:absolute;inset:0;pointer-events:none;z-index:0;background:center/cover no-repeat;
  opacity:.55;
  -webkit-mask-image:linear-gradient(to bottom,transparent 0,#000 22%,#000 78%,transparent 100%);
  mask-image:linear-gradient(to bottom,transparent 0,#000 22%,#000 78%,transparent 100%)}
.halo-canvas{position:absolute;inset:0;z-index:1;width:100%;height:100%;display:block;cursor:grab;touch-action:pan-y}
.halo-canvas:active{cursor:grabbing}
.halo-front{position:absolute;left:5%;bottom:7%;z-index:3;max-width:min(70vw,30rem);color:#78c0e0;
  text-decoration:none;font-family:ui-monospace,'Courier New',monospace;padding:.4rem .6rem;border-radius:.3rem;
  background:rgba(22,10,26,.7)}
.halo-front:focus-visible{outline:2px solid #78c0e0;outline-offset:3px}
.halo-front strong{display:block;font-size:clamp(1.1rem,2.4vw,1.7rem);font-weight:600;line-height:1.1}
.halo-front strong::before{content:'> ';opacity:.6}
.halo-front span{display:block;font-size:.8rem;opacity:.8;margin-top:.35rem}
.halo-count{position:absolute;right:5%;top:22%;z-index:3;color:#78c0e0;font-variant-numeric:tabular-nums;
  font-family:ui-monospace,'Courier New',monospace;font-size:.85rem;pointer-events:none}
.halo-count i{font-style:normal;opacity:.5}
.halo-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (max-width:767px){.halo{height:min(70vh,640px)}}
`;

export default function HaloRing(props: HaloRingProps) {
  return (
    <GridFallbackBoundary>
      <Gate {...props} />
    </GridFallbackBoundary>
  );
}

function Gate(props: HaloRingProps) {
  const [ok, setOk] = useState(() => props.items.length > 0 && hasWebGL());
  useEffect(() => {
    if (!ok) revealGrid();
  }, [ok]);
  return ok ? <Ring {...props} onFail={() => setOk(false)} /> : null;
}

function readQuality(): Quality {
  return detectQuality({
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
    width: window.innerWidth,
    deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
  });
}

function debugEnabled(): boolean {
  return import.meta.env.DEV || new URLSearchParams(window.location.search).has('haloDebug');
}

function Ring({
  items,
  discipline,
  ambient,
  label,
  accent = DITHER_LIT,
  cell,
  onFail,
}: HaloRingProps & { onFail: () => void }) {
  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frontRef = useRef<HTMLAnchorElement>(null);
  const engineRef = useRef<{ engine: HaloEngine | null }>({ engine: null });
  const active = useActive(rootRef, '100px');

  const slots = useMemo(() => haloSlots(items.length), [items.length]);
  const n = slots.length;
  const [quality] = useState<Quality>(readQuality);
  const isStatic = quality === 'reduced';

  // Back navigation from a project keeps it in front.
  const [initialSlot] = useState(() => {
    const saved = loadFront(discipline);
    return Math.max(0, saved ? items.findIndex((it) => it.slug === saved) : 0);
  });
  const [front, setFront] = useState(initialSlot);
  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const frontIndex = slots[front] ?? 0;
  const frontItem = items[frontIndex] ?? items[0];

  // `sources` stands in for `items`: textures rebuild only when pictures change.
  const sources = items.map((it) => `${it.image}|${it.fallback}|${it.title}`).join(' ');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let engine: HaloEngine;
    try {
      engine = createHalo({
        canvas,
        covers: items.map((it) => ({ image: it.image, fallback: it.fallback, title: it.title })),
        slots,
        initialSlot,
        reduced: isStatic,
        cell: cell ?? ditherCell(quality),
        maxDpr: quality === 'low' ? 1.5 : 2,
        accent,
        onFront: setFront,
        onOpenFront: () => frontRef.current?.click(),
        onLoaded: () => setLoaded(true),
        onLost: onFail,
      });
    } catch (err) {
      console.warn('[HaloRing] falling back to ProjectGrid:', err);
      onFail();
      return;
    }
    engineRef.current.engine = engine;
    setReady(true);
    let hook: object | null = null;
    if (debugEnabled()) {
      const w = window as unknown as { __halo?: object; __haloStats?: object };
      hook = { sources: () => engine.sources(), goal: () => engine.goal(), stats: () => ({ ...haloStats }) };
      w.__halo = hook;
      w.__haloStats = haloStats; // survives unmount: read it from the next page
    }
    return () => {
      engineRef.current.engine = null;
      engine.dispose();
      const w = window as unknown as { __halo?: object };
      if (hook && w.__halo === hook) delete w.__halo;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sources, n, quality, isStatic, accent, cell, initialSlot]);

  // Pause off-screen (reduced renders on demand only).
  useEffect(() => {
    engineRef.current.engine?.setRunning(active);
  }, [active, ready]);

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const engine = engineRef.current.engine;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      engine?.step(1);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      engine?.step(-1);
    } else if (e.key === 'Enter' && !(e.target instanceof HTMLAnchorElement)) {
      e.preventDefault();
      frontRef.current?.click();
    }
  };

  return (
    <section
      ref={rootRef}
      data-halo
      data-quality={quality}
      data-static={isStatic ? 'true' : undefined}
      data-ready={ready ? 'true' : undefined}
      data-loaded={loaded ? 'true' : undefined}
      data-slots={n}
      data-front-slug={frontItem.slug}
      tabIndex={0}
      role="group"
      aria-roledescription="carousel"
      aria-label={label ?? discipline}
      className="halo"
      onKeyDown={onKeyDown}
    >
      <style>{css}</style>
      {ambient && <div className="halo-ambient" style={{ backgroundImage: `url(${ambient})` }} aria-hidden="true" />}
      <canvas ref={canvasRef} className="halo-canvas" data-halo-canvas aria-hidden="true" />
      <ul className="halo-sr" role="listbox" aria-label={label ?? discipline}>
        {items.map((it, i) => (
          <li key={it.slug} role="option" aria-selected={i === frontIndex}>
            {it.title}
          </li>
        ))}
      </ul>
      <a
        ref={frontRef}
        className="halo-front"
        href={frontItem.href}
        data-halo-front
        data-slug={frontItem.slug}
        aria-live="polite"
        onClick={() => saveFront(discipline, frontItem.slug)}
      >
        <strong>{frontItem.title}</strong>
        <span>{frontItem.legend}</span>
      </a>
      <div className="halo-count" data-halo-count aria-hidden="true">
        {String(frontIndex + 1).padStart(2, '0')}
        <i> / {String(items.length).padStart(2, '0')}</i>
      </div>
    </section>
  );
}
