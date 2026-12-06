// `vj` discipline: dither helix of project covers (adapted from 21st "DitherHelixCarousel").
// Raw WebGL2 (one context) in helixGl.ts; this file is the React shell: gate, front link,
// keyboard, a11y list, ambient layer. No WebGL2 / shader failure / context loss -> ProjectGrid.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { detectQuality } from '@/lib/quality';
import { useActive } from '@/lib/useActive';
import type { Quality } from '@/lib/shared';
import { DITHER_LIT, ditherCell } from '@/lib/dither/constants';
import type { DisciplineItem } from './items';
import { GridFallbackBoundary, hasWebGL, loadFront, revealGrid, saveFront } from './shared';
import { goalForSlot, helixSlots } from './helix';
import { createHelix, helixStats, type HelixEngine } from './helixGl';

export interface DitherHelixProps {
  items: DisciplineItem[];
  discipline: string;
  /** Background image (darkened retro props). */
  ambient?: string;
  label?: string;
  /** Lit colour of the dither tone scale. */
  accent?: string;
  /** Dither cell in device px; defaults to ditherCell(quality). */
  cell?: number;
}

const css = `
.helix{position:relative;overflow:hidden;height:min(78vh,820px);min-height:420px;isolation:isolate;
  background:#160a1a;outline:none;user-select:none}
.helix:focus-visible{box-shadow:inset 0 0 0 2px #78c0e0}
.helix-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:grab;touch-action:pan-y}
.helix-canvas:active{cursor:grabbing}
.helix-ambient{position:absolute;inset:0;pointer-events:none;z-index:1;background:center/cover no-repeat;
  opacity:.3;mix-blend-mode:lighten;
  -webkit-mask-image:linear-gradient(to bottom,transparent 0,#000 22%,#000 78%,transparent 100%);
  mask-image:linear-gradient(to bottom,transparent 0,#000 22%,#000 78%,transparent 100%)}
.helix-front{position:absolute;left:5%;bottom:7%;z-index:3;max-width:min(70vw,30rem);color:#78c0e0;
  text-decoration:none;font-family:'Sarpanch',system-ui,sans-serif;padding:.4rem .6rem;border-radius:.3rem;
  background:rgba(22,10,26,.6)}
.helix-front:focus-visible{outline:2px solid #78c0e0;outline-offset:3px}
.helix-front strong{display:block;font-size:clamp(1.2rem,2.6vw,1.9rem);font-weight:500;line-height:1;letter-spacing:.04em;text-transform:uppercase}
.helix-front span{display:block;font-size:.8rem;opacity:.8;margin-top:.35rem}
.helix-count{position:absolute;right:5%;top:22%;z-index:3;color:#78c0e0;font-variant-numeric:tabular-nums;
  font-size:.85rem;pointer-events:none}
.helix-count i{font-style:normal;opacity:.5}
.helix-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (max-width:767px){.helix{height:min(70vh,640px)}}
`;

export default function DitherHelix(props: DitherHelixProps) {
  return (
    <GridFallbackBoundary>
      <Gate {...props} />
    </GridFallbackBoundary>
  );
}

function Gate(props: DitherHelixProps) {
  const [ok, setOk] = useState(() => props.items.length > 0 && hasWebGL());
  useEffect(() => {
    if (!ok) revealGrid();
  }, [ok]);
  return ok ? <Helix {...props} onFail={() => setOk(false)} /> : null;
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
  return import.meta.env.DEV || new URLSearchParams(window.location.search).has('helixDebug');
}

function Helix({
  items,
  discipline,
  ambient,
  label,
  accent = DITHER_LIT,
  cell,
  onFail,
}: DitherHelixProps & { onFail: () => void }) {
  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frontRef = useRef<HTMLAnchorElement>(null);
  const engineRef = useRef<HTMLHelixRef>({ engine: null });
  const active = useActive(rootRef, '100px');

  const slots = useMemo(() => helixSlots(items.length), [items.length]);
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
    let engine: HelixEngine;
    try {
      engine = createHelix({
        canvas,
        covers: items.map((it) => ({ image: it.image, fallback: it.fallback, title: it.title })),
        slots,
        initialGoal: goalForSlot(initialSlot, n),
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
      console.warn('[DitherHelix] falling back to ProjectGrid:', err);
      onFail();
      return;
    }
    engineRef.current.engine = engine;
    setReady(true);
    let hook: object | null = null;
    if (debugEnabled()) {
      const w = window as unknown as { __helix?: object; __helixStats?: object };
      hook = { sources: () => engine.sources(), goal: () => engine.goal(), stats: () => ({ ...helixStats }) };
      w.__helix = hook;
      w.__helixStats = helixStats; // survives unmount: read it from the next page
    }
    return () => {
      engineRef.current.engine = null;
      engine.dispose();
      const w = window as unknown as { __helix?: object };
      if (hook && w.__helix === hook) delete w.__helix;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sources, n, quality, isStatic, accent, cell, initialSlot]);

  // Pause off-screen (reduced is never running: renders on demand).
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
      data-helix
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
      className="helix"
      onKeyDown={onKeyDown}
    >
      <style>{css}</style>
      <canvas ref={canvasRef} className="helix-canvas" data-helix-canvas aria-hidden="true" />
      {ambient && <div className="helix-ambient" style={{ backgroundImage: `url(${ambient})` }} aria-hidden="true" />}
      <ul className="helix-sr" role="listbox" aria-label={label ?? discipline}>
        {items.map((it, i) => (
          <li key={it.slug} role="option" aria-selected={i === frontIndex}>
            {it.title}
          </li>
        ))}
      </ul>
      <a
        ref={frontRef}
        className="helix-front"
        href={frontItem.href}
        data-helix-front
        data-slug={frontItem.slug}
        aria-live="polite"
        onClick={() => saveFront(discipline, frontItem.slug)}
      >
        <strong>{frontItem.title}</strong>
        <span>{frontItem.legend}</span>
      </a>
      <div className="helix-count" data-helix-count aria-hidden="true">
        {String(frontIndex + 1).padStart(2, '0')}
        <i> / {String(items.length).padStart(2, '0')}</i>
      </div>
    </section>
  );
}

interface HTMLHelixRef {
  engine: HelixEngine | null;
}
