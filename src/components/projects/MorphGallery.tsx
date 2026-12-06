import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { hasWebGL, onImgError } from '@/components/disciplines/shared';
import { morphDirection, swipeStep, wrapIndex, type Slide } from './morph';
import { loadImage, morphStats, runMorph, type MorphRun } from './morphGl';

// Project detail gallery: slides dissolve into each other through noise (morphGl).
// The DOM <img> stack is the source of truth; a canvas exists only while a morph
// plays, on top of it, and is removed once the next image is in place.
// Without WebGL (or when a morph fails, e.g. an image without CORS) it is a plain
// opacity fade; with prefers-reduced-motion the slide just changes.

type Mode = 'morph' | 'fade' | 'reduced';

export interface MorphGalleryProps {
  slides: Slide[];
  labels: { gallery: string; prev: string; next: string };
}

export default function MorphGallery({ slides, labels }: MorphGalleryProps) {
  const n = slides.length;
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(0);
  const [mode, setMode] = useState<Mode | null>(null); // null until hydrated
  const indexRef = useRef(0);
  const modeRef = useRef<Mode | null>(null);
  const seqRef = useRef(0);
  const runRef = useRef<MorphRun | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const layerRef = useRef<HTMLDivElement | null>(null);
  const swipeRef = useRef<number | null>(null);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const m: Mode = reduced ? 'reduced' : hasWebGL() ? 'morph' : 'fade';
    modeRef.current = m;
    setMode(m);
    (window as unknown as { __morphStats?: object }).__morphStats = morphStats;
    return () => {
      seqRef.current++;
      runRef.current?.dispose();
      runRef.current = null;
    };
  }, []);

  const clearCanvas = () => {
    layerRef.current?.replaceChildren();
  };

  const morph = useCallback(
    async (from: number, to: number, seq: number) => {
      const imgs = stageRef.current?.querySelectorAll<HTMLImageElement>('img[data-morph-slide]');
      // currentSrc: onImgError may have swapped a slide to its placeholder.
      const srcOf = (i: number) => imgs?.[i]?.currentSrc || imgs?.[i]?.getAttribute('src') || slides[i].src;
      try {
        const [a, b] = await Promise.all([loadImage(srcOf(from)), loadImage(srcOf(to))]);
        if (seq !== seqRef.current || !layerRef.current) return;
        const canvas = document.createElement('canvas');
        canvas.dataset.morphCanvas = '';
        canvas.setAttribute('aria-hidden', 'true');
        canvas.className = 'stv-morph__canvas';
        layerRef.current.replaceChildren(canvas);
        const run = runMorph(canvas, a, b, { direction: morphDirection(from, to, n) });
        runRef.current = run;
        await run.done;
        if (seq !== seqRef.current) return; // superseded: the newer go() disposed it
        setShown(to);
        // Remove the canvas only once the new <img> is painted underneath it.
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (runRef.current !== run) return;
            run.dispose();
            runRef.current = null;
            clearCanvas();
          }),
        );
      } catch {
        if (seq !== seqRef.current) return;
        runRef.current = null;
        clearCanvas();
        modeRef.current = 'fade';
        setMode('fade');
        setShown(to);
      }
    },
    [n, slides],
  );

  const go = useCallback(
    (delta: number) => {
      if (n < 2 || !modeRef.current) return;
      const from = indexRef.current;
      const to = wrapIndex(from + delta, n);
      indexRef.current = to;
      setIndex(to);
      const seq = ++seqRef.current;
      // A morph in flight is cut: its target is shown at once and the next one starts there.
      runRef.current?.dispose();
      runRef.current = null;
      clearCanvas();
      if (modeRef.current !== 'morph') {
        setShown(to);
        return;
      }
      setShown(from);
      void morph(from, to, seq);
    },
    [n, morph],
  );

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(-1);
    }
  };
  const onPointerDown = (e: PointerEvent) => {
    swipeRef.current = e.clientX;
  };
  const onPointerUp = (e: PointerEvent) => {
    const start = swipeRef.current;
    swipeRef.current = null;
    if (start !== null) {
      const step = swipeStep(start, e.clientX);
      if (step) go(step);
    }
  };

  if (n === 0) return null;
  const controls = n > 1 && mode !== null;

  return (
    <section
      className="stv-morph"
      data-morph-gallery
      data-morph-mode={mode ?? undefined}
      data-morph-shown={shown}
      role="region"
      aria-roledescription="carousel"
      aria-label={labels.gallery}
      tabIndex={controls ? 0 : undefined}
      onKeyDown={controls ? onKeyDown : undefined}
    >
      <div
        className="stv-morph__stage"
        data-morph-stage
        ref={stageRef}
        onPointerDown={controls ? onPointerDown : undefined}
        onPointerUp={controls ? onPointerUp : undefined}
        onPointerCancel={() => (swipeRef.current = null)}
      >
        {slides.map((s, i) => (
          <img
            key={i}
            data-morph-slide
            data-active={i === shown ? '' : undefined}
            className="stv-morph__img"
            src={s.src}
            data-fallback={s.fallback}
            alt={s.alt}
            aria-hidden={i === shown ? undefined : true}
            loading={i === 0 ? 'eager' : 'lazy'}
            draggable={false}
            onError={onImgError}
          />
        ))}
        <div className="stv-morph__layer" ref={layerRef} />
        {controls && (
          <>
            <button type="button" className="stv-morph__arrow stv-morph__arrow--prev" data-morph-prev aria-label={labels.prev} onClick={() => go(-1)}>
              ‹
            </button>
            <button type="button" className="stv-morph__arrow stv-morph__arrow--next" data-morph-next aria-label={labels.next} onClick={() => go(1)}>
              ›
            </button>
          </>
        )}
      </div>
      {controls && (
        <p className="stv-morph__count" data-morph-index aria-live="polite">
          {index + 1} / {n}
        </p>
      )}
    </section>
  );
}
