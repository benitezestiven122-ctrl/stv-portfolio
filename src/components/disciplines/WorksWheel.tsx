// `ilustracion` discipline: a wheel of project cards (adapted from 21st "WorksWheel").
// At rest the work sits in a ring round the label; the first notch of input blows it
// open into a vertical drum with the front card flat and centred. DOM + CSS 3D, one
// RAF loop that only runs while the wheel is moving and on screen. No WebGL; dither
// edges on a 2D canvas. Cards get a phosphor tint + film grain.
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { cn } from '@/lib/utils';
import { detectQuality } from '@/lib/quality';
import { useActive } from '@/lib/useActive';
import type { Quality } from '@/lib/shared';
import { paintDitherEdges } from '@/lib/dither/ditherEdge';
import { DITHER_LIT, DITHER_PAGE, ditherCell } from '@/lib/dither/constants';
import type { DisciplineItem } from './items';
import { GridFallbackBoundary, hasWebGL, loadFront, onImgError, revealGrid, saveFront } from './shared';
import { cardPose, drumMix, frontIndex, maxTurn, settleTurn, turnForFront, wheelMetrics, type WheelMetrics } from './wheel';

export interface WorksWheelProps {
  items: DisciplineItem[];
  discipline: string;
  /** Background image (darkened retro props). */
  ambient?: string;
  /** Shown in the middle of the ring. */
  label?: string;
}

/** A wheel notch / dragged pixel worth one item. */
const WHEEL_UNITS = 900;
const DRAG_UNITS = 420;
/** Pointer travel (px) before a press becomes a drag (below it, it is a click). */
const DRAG_SLOP = 6;
/** Quiet time after the last wheel event before settling on an item. */
const SETTLE_MS = 140;
/** Fraction of the remaining distance closed per frame. */
const EASE = 0.12;

// Static grain tile (fractal noise), shared by every card; never animated.
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23g)'/%3E%3C/svg%3E\")";

const css = `
.wheel{position:relative;overflow:hidden;height:min(78vh,820px);min-height:420px;isolation:isolate;
  background:${DITHER_PAGE} center/cover no-repeat;outline:none;user-select:none;-webkit-user-select:none;color:${DITHER_LIT}}
.wheel:focus-visible{box-shadow:inset 0 0 0 2px ${DITHER_LIT}}
.wheel-stage{position:absolute;inset:0;cursor:grab;touch-action:pan-x}
.wheel-stage:active{cursor:grabbing}
.wheel-drum{position:absolute;top:50%;left:50%;transform-style:preserve-3d}
.wheel-card{position:absolute;display:block;backface-visibility:hidden;text-decoration:none;color:inherit;will-change:transform,opacity}
.wheel-face{position:relative;display:block;width:100%;height:100%;overflow:hidden;border-radius:10px;
  background:radial-gradient(ellipse at 50% 45%,#1b2a31 0%,#0b1115 70%,#05080a 100%);
  box-shadow:0 0 0 1px rgba(120,192,224,.35),0 0 28px rgba(120,192,224,.2),0 18px 40px -18px #000}
.wheel-face img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}
.wheel[data-quality="high"] .wheel-face img{filter:url(#stv-phosphor)}
.wheel:not([data-quality="high"]) .wheel-face img{filter:grayscale(1) contrast(1.1) brightness(.9)}
.wheel-tint{position:absolute;inset:0;pointer-events:none;background:${DITHER_LIT};mix-blend-mode:multiply}
.wheel[data-quality="high"] .wheel-tint{display:none}
.wheel-name{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:1rem;
  text-align:center;font-size:.95rem;letter-spacing:.08em;text-transform:uppercase}
.wheel-fx{position:absolute;inset:0;pointer-events:none;border-radius:inherit;
  background:repeating-linear-gradient(to bottom,rgba(0,0,0,.28) 0 1px,transparent 1px 3px),${GRAIN};
  box-shadow:inset 0 0 40px rgba(0,0,0,.7),inset 0 0 6px rgba(120,192,224,.35);opacity:.4;mix-blend-mode:overlay}
.wheel-edge{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:40}
.wheel-label{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;z-index:45;
  letter-spacing:.1em;text-transform:uppercase;text-shadow:0 0 14px rgba(120,192,224,.6)}
.wheel-front{position:absolute;left:4%;top:50%;z-index:50;transform:translateY(-50%);max-width:26%;
  color:${DITHER_LIT};text-decoration:none;padding:.6rem 1rem;border:1px solid rgba(120,192,224,.4);
  background:rgba(22,10,26,.72);border-radius:.4rem}
.wheel-front:focus-visible{outline:2px solid ${DITHER_LIT};outline-offset:3px}
.wheel-front strong{display:block;font-size:1.1rem;letter-spacing:.06em;text-transform:uppercase}
.wheel-front span{display:block;font-size:.8rem;opacity:.8;margin-top:.2rem}
.wheel-index{position:absolute;top:7.5%;right:2.5%;z-index:50;margin:0;padding:0;list-style:none;text-align:right;line-height:1.75}
.wheel-index button{background:none;border:0;padding:0;font:inherit;color:rgba(120,192,224,.5);cursor:pointer;letter-spacing:.06em;text-transform:uppercase}
.wheel-index button[aria-current="true"]{color:${DITHER_LIT};text-shadow:0 0 8px rgba(120,192,224,.7)}
.wheel-index button:focus-visible{outline:1px solid ${DITHER_LIT};outline-offset:2px}
@media (max-width:767px){.wheel{height:min(70vh,640px)}.wheel-index{display:none}
  .wheel-front{left:50%;top:auto;bottom:7%;transform:translateX(-50%);max-width:86%;text-align:center}
  .wheel-front strong{font-size:.95rem}}
`;

export default function WorksWheel(props: WorksWheelProps) {
  return (
    <GridFallbackBoundary>
      <Gate {...props} />
    </GridFallbackBoundary>
  );
}

function Gate(props: WorksWheelProps) {
  // Same rule as the other disciplines: no WebGL (weak/no GPU) or no items -> ProjectGrid.
  const [ok] = useState(() => props.items.length > 0 && hasWebGL());
  useEffect(() => {
    if (!ok) revealGrid();
  }, [ok]);
  return ok ? <Wheel {...props} /> : null;
}

function Wheel({ items, discipline, ambient, label }: WorksWheelProps) {
  const n = items.length;
  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const drumRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const frontRef = useRef<HTMLAnchorElement>(null);
  const indexRef = useRef<HTMLOListElement>(null);
  const edgeRef = useRef<HTMLCanvasElement>(null);
  const cardRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const active = useActive(rootRef, '100px');
  const activeRef = useRef(false);

  const [quality] = useState<Quality>(() =>
    detectQuality({
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      coarsePointer: window.matchMedia('(pointer: coarse)').matches,
      width: window.innerWidth,
      deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    }),
  );
  const isStatic = quality === 'reduced';

  // `turn` is where the wheel is, `target` where it is heading (see wheel.ts).
  // A saved front (back navigation) re-opens the drum on that project.
  const turn = useRef(0);
  const target = useRef(0);
  const [initial] = useState(() => {
    const saved = loadFront(discipline);
    const idx = saved ? items.findIndex((it) => it.slug === saved) : -1;
    const t = idx >= 0 ? turnForFront(idx, n) : 0;
    turn.current = t;
    target.current = t;
    return frontIndex(t, n);
  });
  const [front, setFront] = useState(initial);
  const frontItem = items[front] ?? items[0];

  const kickRef = useRef<() => void>(() => {});
  const settleTimer = useRef(0);
  const drag = useRef<{ y: number; moved: boolean; id: number } | null>(null);
  const dragged = useRef(false);

  const to = (next: number) => {
    target.current = Math.min(maxTurn(n), Math.max(0, next));
    kickRef.current();
  };

  useEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    if (!root || !stage) return;
    let geo: WheelMetrics = wheelMetrics(1, 1, n);
    let shown = initial;
    let frame = 0;

    const draw = () => {
      const t = turn.current;
      const mix = drumMix(t);
      if (drumRef.current) drumRef.current.style.transform = `translateZ(${-mix * geo.drumR}px)`;
      for (let i = 0; i < n; i++) {
        const card = cardRefs.current[i];
        if (!card) continue;
        const pose = cardPose(i, t, n, geo);
        card.style.transform = pose.transform;
        card.style.opacity = String(pose.opacity);
        card.style.zIndex = String(pose.z);
        const face = card.firstElementChild as HTMLElement | null;
        if (face) face.style.transform = `scale(${pose.scale})`;
      }
      const drum = mix > 0.5;
      root.dataset.mode = drum ? 'drum' : 'ring';
      if (labelRef.current) labelRef.current.style.opacity = String(1 - mix);
      if (frontRef.current) {
        frontRef.current.style.opacity = String(mix);
        frontRef.current.style.visibility = drum ? 'visible' : 'hidden';
      }
      const f = frontIndex(t, n);
      if (f !== shown) {
        shown = f;
        setFront(f);
      }
    };

    const tick = () => {
      frame = 0;
      const gap = target.current - turn.current;
      if (Math.abs(gap) < 0.0005) turn.current = target.current;
      else turn.current += gap * EASE;
      draw();
      if (turn.current !== target.current && activeRef.current) frame = requestAnimationFrame(tick);
    };

    kickRef.current = () => {
      if (isStatic) {
        turn.current = target.current;
        draw();
      } else if (!frame && activeRef.current && turn.current !== target.current) {
        frame = requestAnimationFrame(tick);
      }
    };

    const size = () => {
      const w = root.clientWidth || window.innerWidth;
      const h = root.clientHeight || Math.round(window.innerHeight * 0.78);
      geo = wheelMetrics(w, h, n);
      stage.style.perspective = `${geo.depth}px`;
      cardRefs.current.forEach((card) => {
        if (!card) return;
        card.style.width = `${geo.cardW}px`;
        card.style.height = `${geo.cardH}px`;
        card.style.marginLeft = `${-geo.cardW / 2}px`;
        card.style.marginTop = `${-geo.cardH / 2}px`;
      });
      if (labelRef.current) labelRef.current.style.fontSize = `${Math.max(16, geo.title)}px`;
      if (indexRef.current) indexRef.current.style.fontSize = `${Math.max(11, geo.index)}px`;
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

    // Native listener: the wheel must be cancellable, and only while it still has
    // somewhere to go, so the page scrolls on at either end instead of trapping.
    const onWheel = (e: WheelEvent) => {
      const next = target.current + e.deltaY / WHEEL_UNITS;
      if (next > 0 && next < maxTurn(n)) e.preventDefault();
      to(next);
      window.clearTimeout(settleTimer.current);
      settleTimer.current = window.setTimeout(() => to(settleTurn(target.current, n)), SETTLE_MS);
    };
    stage.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      stage.removeEventListener('wheel', onWheel);
      window.clearTimeout(settleTimer.current);
      ro.disconnect();
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      kickRef.current = () => {};
    };
    // `to` only reads refs; n/quality changes re-run the whole setup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, quality, isStatic, initial]);

  // Pause while off-screen; resume a pending turn when back.
  useEffect(() => {
    activeRef.current = active;
    if (active) kickRef.current();
  }, [active]);

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const step = (dir: 1 | -1) => to(Math.round(target.current) + dir);
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'Escape' || e.key === 'Home') to(0);
    else if (e.key === 'End') to(maxTurn(n));
    else if (e.key === 'Enter' && !(e.target instanceof HTMLAnchorElement || e.target instanceof HTMLButtonElement)) {
      // Ring: Enter opens it. Drum: Enter opens the front project.
      if (drumMix(target.current) > 0.5) frontRef.current?.click();
      else to(turnForFront(frontIndex(target.current, n), n));
    } else return;
    e.preventDefault();
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    drag.current = { y: e.clientY, moved: false, id: e.pointerId };
    dragged.current = false;
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dy = d.y - e.clientY;
    if (!d.moved) {
      if (Math.abs(dy) < DRAG_SLOP) return;
      d.moved = true;
      dragged.current = true;
      // Capture only once it is a drag, so a plain click still reaches the card link.
      e.currentTarget.setPointerCapture?.(d.id);
    }
    to(target.current + dy / DRAG_UNITS);
    d.y = e.clientY;
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved) to(settleTurn(target.current, n)); // land on an item, never between two
  };

  const onCardClick = (i: number) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (dragged.current) {
      e.preventDefault();
      dragged.current = false;
      return;
    }
    const onDrum = drumMix(target.current) > 0.5;
    if (onDrum && frontIndex(target.current, n) === i) {
      saveFront(discipline, items[i].slug);
      return; // the front card navigates
    }
    // Any other card (or the ring) turns that card to the front first.
    e.preventDefault();
    to(turnForFront(i, n));
  };

  return (
    <section
      ref={rootRef}
      data-wheel
      data-quality={quality}
      data-static={isStatic ? 'true' : undefined}
      data-front-slug={frontItem.slug}
      tabIndex={0}
      role="group"
      aria-roledescription="carousel"
      aria-label={label ?? discipline}
      className="wheel"
      style={ambient ? { backgroundImage: `url(${ambient})` } : undefined}
      onKeyDown={onKeyDown}
    >
      <style>{css}</style>
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
        {/* Phosphor: luminance -> lit cyan on a faint page-tinted floor. */}
        <filter id="stv-phosphor" colorInterpolationFilters="sRGB">
          <feColorMatrix
            type="matrix"
            values=".169 .331 .064 0 .03  .269 .528 .103 0 .02  .316 .62 .12 0 .05  0 0 0 1 0"
          />
        </filter>
      </svg>
      <div
        ref={stageRef}
        className="wheel-stage"
        data-wheel-stage
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div ref={drumRef} className="wheel-drum">
          {items.map((it, i) => (
            <a
              key={`${it.slug}-${i}`}
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
              href={it.href}
              tabIndex={-1}
              aria-hidden="true"
              draggable={false}
              data-wheel-card
              data-slug={it.slug}
              className="wheel-card"
              onClick={onCardClick(i)}
            >
              <span className="wheel-face">
                <span className="wheel-name">{it.title}</span>
                <img
                  src={it.image}
                  data-fallback={it.fallback}
                  alt=""
                  loading={i < 6 ? 'eager' : 'lazy'}
                  decoding="async"
                  draggable={false}
                  onError={onImgError}
                />
                <span className="wheel-tint" />
                <span className="wheel-fx" />
              </span>
            </a>
          ))}
        </div>
      </div>
      <canvas ref={edgeRef} className="wheel-edge" data-wheel-edge aria-hidden="true" />
      <div ref={labelRef} className="wheel-label" aria-hidden="true">
        {label ?? discipline}
      </div>
      <a
        ref={frontRef}
        className="wheel-front"
        href={frontItem.href}
        data-wheel-front
        data-slug={frontItem.slug}
        aria-live="polite"
        onClick={() => saveFront(discipline, frontItem.slug)}
      >
        <strong>{frontItem.title}</strong>
        <span>{frontItem.legend}</span>
      </a>
      <ol ref={indexRef} className="wheel-index" data-wheel-index>
        {items.map((it, i) => (
          <li key={`${it.slug}-${i}`}>
            <button
              type="button"
              aria-current={i === front ? 'true' : undefined}
              className={cn(i === front && 'is-front')}
              onClick={() => to(turnForFront(i, n))}
            >
              {it.title}
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
