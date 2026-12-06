// `motion` discipline: endless corridor of project covers (adapted from 21st "Endless").
// DOM + CSS 3D + one gsap clock tween. No WebGL; dither edges on a 2D canvas.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import { gsap } from 'gsap';
import { cn } from '@/lib/utils';
import { detectQuality } from '@/lib/quality';
import { useActive } from '@/lib/useActive';
import type { Quality } from '@/lib/shared';
import { paintDitherEdges } from '@/lib/dither/ditherEdge';
import { DITHER_PAGE, ditherCell } from '@/lib/dither/constants';
import type { DisciplineItem } from './items';
import { GridFallbackBoundary, hasWebGL, loadFront, revealGrid, saveFront } from './shared';
import { corridorSlots, frontSlot, loopDuration, opacityForProgress, slotProgress, timeForFront } from './corridor';

export interface EndlessCorridorProps {
  items: DisciplineItem[];
  discipline: string;
  /** Background image (darkened retro props). */
  ambient?: string;
  label?: string;
}

const Z_FAR = -2400;
const Z_NEAR = 780;
const RANGE = Z_NEAR - Z_FAR;
const ANGLE = 24;

const css = `
.corridor{position:relative;overflow:hidden;height:min(78vh,820px);min-height:420px;isolation:isolate;
  background:#160a1a center/cover no-repeat;outline:none}
.corridor:focus-visible{box-shadow:inset 0 0 0 2px #78c0e0}
.corridor-scene{position:absolute;inset:0;perspective:1100px;perspective-origin:50% 50%;transform-style:preserve-3d}
.corridor-world{position:absolute;inset:0;transform-style:preserve-3d}
.corridor-plane{position:absolute;top:50%;left:50%;display:block;overflow:hidden;border-radius:14px/10px;
  background:radial-gradient(ellipse at 50% 45%,#1b2a31 0%,#0b1115 70%,#05080a 100%);color:#78c0e0;
  backface-visibility:hidden;will-change:transform,opacity;text-decoration:none;
  box-shadow:inset 2px 0 0 rgba(255,40,90,.28),inset -2px 0 0 rgba(60,200,255,.28),0 0 30px rgba(120,192,224,.18)}
.corridor-plane img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}
.corridor[data-quality="high"] .corridor-plane img{filter:url(#stv-crt-ab)}
.corridor-plane .crt-name{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;
  padding:1rem;text-align:center;font-size:1rem;letter-spacing:.08em;text-transform:uppercase}
.corridor-plane .crt-fx{position:absolute;inset:0;pointer-events:none;border-radius:inherit;
  background:repeating-linear-gradient(to bottom,rgba(0,0,0,.32) 0 1px,transparent 1px 3px);
  box-shadow:inset 0 0 40px rgba(0,0,0,.75),inset 0 0 6px rgba(120,192,224,.35)}
.corridor-plane .crt-fx::after{content:'';position:absolute;inset:0;border-radius:inherit;
  background:radial-gradient(ellipse at 50% 40%,rgba(255,255,255,.10),transparent 55%,rgba(0,0,0,.45) 100%)}
.corridor-edge{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:40}
.corridor-front{position:absolute;left:50%;top:50%;z-index:50;transform:translate(-50%,-50%);max-width:min(80vw,28rem);
  text-align:center;color:#78c0e0;text-decoration:none;padding:.6rem 1rem;border:1px solid rgba(120,192,224,.4);
  background:rgba(22,10,26,.72);border-radius:.4rem}
.corridor-front:focus-visible{outline:2px solid #78c0e0;outline-offset:3px}
.corridor-front strong{display:block;font-size:1.1rem;letter-spacing:.06em;text-transform:uppercase}
.corridor-front span{display:block;font-size:.8rem;opacity:.8;margin-top:.2rem}
@media (max-width:767px){.corridor{height:min(70vh,640px)}.corridor-front strong{font-size:.95rem}}
`;

function layout(width: number) {
  const mobile = width < 768;
  const planeW = mobile ? Math.min(width * 0.42, 240) : Math.min(width * 0.32, 520);
  return { planeW, planeH: planeW * (10 / 16), offsetX: width * (mobile ? 0.3 : 0.33) };
}

function onImgError(e: SyntheticEvent<HTMLImageElement>) {
  const img = e.currentTarget;
  const fallback = img.dataset.fallback ?? '';
  if (fallback && img.getAttribute('src') !== fallback) img.setAttribute('src', fallback);
  else img.hidden = true; // CRT card + title stays visible: never black
}

export default function EndlessCorridor(props: EndlessCorridorProps) {
  return (
    <GridFallbackBoundary>
      <Gate {...props} />
    </GridFallbackBoundary>
  );
}

function Gate(props: EndlessCorridorProps) {
  // Same rule as the WebGL disciplines: no WebGL (weak/no GPU) or no items -> ProjectGrid.
  const [ok] = useState(() => props.items.length > 0 && hasWebGL());
  useEffect(() => {
    if (!ok) revealGrid();
  }, [ok]);
  return ok ? <Corridor {...props} /> : null;
}

function Corridor({ items, discipline, ambient, label }: EndlessCorridorProps) {
  const rootRef = useRef<HTMLElement>(null);
  const edgeRef = useRef<HTMLCanvasElement>(null);
  const frontRef = useRef<HTMLAnchorElement>(null);
  const planeRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const active = useActive(rootRef, '100px');

  const slots = useMemo(() => corridorSlots(items.length), [items.length]);
  const n = slots.length;

  const [quality] = useState<Quality>(() =>
    detectQuality({
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      coarsePointer: window.matchMedia('(pointer: coarse)').matches,
      width: window.innerWidth,
      deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    }),
  );
  const isStatic = quality === 'reduced';

  // Master clock (t) + keyboard nudge (off); effective time = t + off.
  const clock = useRef({ t: 0, off: 0 });
  const [initial] = useState(() => {
    const saved = loadFront(discipline);
    const idx = saved ? items.findIndex((it) => it.slug === saved) : -1;
    const t = timeForFront(Math.max(0, idx), n);
    clock.current.t = t;
    return frontSlot(t, n);
  });
  const [front, setFront] = useState(initial);
  const frontItem = items[slots[front] ?? 0] ?? items[0];
  const tweenRef = useRef<gsap.core.Tween | null>(null);
  const drawRef = useRef<() => void>(() => {});

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let geo = layout(root.clientWidth || window.innerWidth);
    let shown = initial;

    const draw = () => {
      const time = clock.current.t + clock.current.off;
      for (let s = 0; s < n; s++) {
        const plane = planeRefs.current[s];
        if (!plane) continue;
        const p = slotProgress(time, s, n);
        const left = s % 2 === 0;
        const x = left ? -geo.offsetX : geo.offsetX;
        const z = Z_FAR + p * RANGE;
        plane.style.transform = `translate(-50%,-50%) translate3d(${x}px,0,${z}px) rotateY(${left ? ANGLE : -ANGLE}deg)`;
        plane.style.opacity = String(opacityForProgress(p));
        plane.style.zIndex = String(Math.round(p * 1000));
      }
      const f = frontSlot(time, n);
      if (f !== shown) {
        shown = f;
        setFront(f);
      }
    };
    drawRef.current = draw;

    const size = () => {
      geo = layout(root.clientWidth || window.innerWidth);
      planeRefs.current.forEach((plane) => {
        if (!plane) return;
        plane.style.width = `${geo.planeW}px`;
        plane.style.height = `${geo.planeH}px`;
      });
      const edge = edgeRef.current;
      if (edge) {
        const dpr = window.devicePixelRatio || 1;
        paintDitherEdges(edge, root.clientWidth * dpr, root.clientHeight * dpr, {
          cell: ditherCell(quality),
          color: DITHER_PAGE,
        });
      }
      draw();
    };
    size();
    root.dataset.ready = 'true';

    const ro = new ResizeObserver(size);
    ro.observe(root);

    if (!isStatic) {
      const state = clock.current;
      tweenRef.current = gsap.to(state, {
        t: state.t + 1,
        duration: loopDuration(n),
        ease: 'none',
        repeat: -1,
        onUpdate: draw,
      });
    }

    return () => {
      ro.disconnect();
      const tw = tweenRef.current;
      tweenRef.current = null;
      if (tw) {
        gsap.killTweensOf(tw);
        tw.kill();
      }
      gsap.killTweensOf(clock.current);
      drawRef.current = () => {};
    };
  }, [n, quality, isStatic, initial]);

  // Pause while off-screen.
  useEffect(() => {
    tweenRef.current?.paused(!active);
  }, [active]);

  const slow = (on: boolean) => {
    const tw = tweenRef.current;
    if (tw) gsap.to(tw, { timeScale: on ? 0.12 : 1, duration: 0.4, overwrite: true });
  };

  const step = (dir: 1 | -1) => {
    const state = clock.current;
    const target = state.off + dir / n;
    if (isStatic) {
      state.off = target;
      drawRef.current();
    } else {
      gsap.to(state, { off: target, duration: 0.5, ease: 'power2.out', overwrite: 'auto', onUpdate: () => drawRef.current() });
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      step(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      step(-1);
    } else if (e.key === 'Enter' && !(e.target instanceof HTMLAnchorElement)) {
      e.preventDefault();
      frontRef.current?.click();
    }
  };

  return (
    <section
      ref={rootRef}
      data-corridor
      data-quality={quality}
      data-static={isStatic ? 'true' : undefined}
      data-front-slug={frontItem.slug}
      tabIndex={0}
      aria-label={label ?? discipline}
      className="corridor"
      style={ambient ? { backgroundImage: `url(${ambient})` } : undefined}
      onKeyDown={onKeyDown}
    >
      <style>{css}</style>
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
        <filter id="stv-crt-ab" colorInterpolationFilters="sRGB">
          <feColorMatrix in="SourceGraphic" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="r" />
          <feOffset in="r" dx="2" result="r2" />
          <feColorMatrix in="SourceGraphic" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="g" />
          <feColorMatrix in="SourceGraphic" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="b" />
          <feOffset in="b" dx="-2" result="b2" />
          <feBlend in="r2" in2="g" mode="screen" result="rg" />
          <feBlend in="rg" in2="b2" mode="screen" />
        </filter>
      </svg>
      <div className="corridor-scene">
        <div className="corridor-world" onPointerOver={(e) => slow(!!(e.target as Element).closest('[data-corridor-plane]'))}
          onPointerLeave={() => slow(false)}>
          {slots.map((itemIndex, s) => {
            const it = items[itemIndex];
            return (
              <a
                key={`${it.slug}-${s}`}
                ref={(el) => {
                  planeRefs.current[s] = el;
                }}
                href={it.href}
                tabIndex={-1}
                aria-hidden="true"
                data-corridor-plane
                data-slug={it.slug}
                className={cn('corridor-plane', s === front && 'is-front')}
                onClick={() => saveFront(discipline, it.slug)}
              >
                <span className="crt-name">{it.title}</span>
                <img
                  src={it.image}
                  data-fallback={it.fallback}
                  alt=""
                  loading={s < 8 ? 'eager' : 'lazy'}
                  decoding="async"
                  draggable={false}
                  onError={onImgError}
                />
                <span className="crt-fx" />
              </a>
            );
          })}
        </div>
      </div>
      <canvas ref={edgeRef} className="corridor-edge" data-corridor-edge aria-hidden="true" />
      <a
        ref={frontRef}
        className="corridor-front"
        href={frontItem.href}
        data-corridor-front
        data-slug={frontItem.slug}
        onClick={() => saveFront(discipline, frontItem.slug)}
      >
        <strong>{frontItem.title}</strong>
        <span>{frontItem.legend}</span>
      </a>
    </section>
  );
}
