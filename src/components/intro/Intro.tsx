import { useEffect, useRef, useState } from 'react';
import { detectQuality } from '../../lib/quality';
import { useActive } from '../../lib/useActive';
import type { Locale } from '../../lib/shared';
import { createIntro, type IntroHandle } from './createIntro';

/** True when a WebGL context can actually be created in this browser. */
function webglAvailable(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return false;
    (gl as WebGLRenderingContext).getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

type Props = { locale: Locale; word: string; logoSrc: string };

export default function Intro({ locale, word, logoSrc }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<IntroHandle | null>(null);
  const [live, setLive] = useState(false);
  const active = useActive(wrapRef);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let handle: IntroHandle | null = null;

    const quality = detectQuality({
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      coarsePointer: window.matchMedia('(pointer: coarse)').matches,
      width: window.innerWidth,
      deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    });

    // Opt-in FPS counter: separate chunk, only requested with ?fps.
    let stopFps: (() => void) | null = null;
    if (new URLSearchParams(window.location.search).has('fps')) {
      import('./fpsOverlay').then((m) => {
        if (cancelled) return;
        stopFps = m.mountFpsOverlay(quality);
      });
    }

    if (!webglAvailable()) {
      setLive(false);
      return () => {
        cancelled = true;
        stopFps?.();
      };
    }

    createIntro(canvas, {
      active: activeRef.current,
      quality,
      logoSrc,
      word,
      font: 'Sarpanch',
      locale,
      onReady: () => {
        if (!cancelled) setLive(true);
      },
      onLost: () => {
        if (!cancelled) setLive(false);
      },
    })
      .then((h) => {
        if (cancelled) {
          h.dispose();
          return;
        }
        handle = h;
        handleRef.current = h;
        h.setActive(activeRef.current);
      })
      .catch(() => {
        if (!cancelled) setLive(false);
      });

    return () => {
      cancelled = true;
      stopFps?.();
      handleRef.current = null;
      handle?.dispose();
    };
  }, [logoSrc, word, locale]);

  useEffect(() => {
    handleRef.current?.setActive(active);
  }, [active]);

  return (
    <div ref={wrapRef} data-locale={locale} style={{ position: 'relative', width: '100%', height: '100vh' }}>
      <canvas
        ref={canvasRef}
        data-scene="intro"
        aria-label={word}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', visibility: live ? 'visible' : 'hidden' }}
      />
      <img
        data-intro-poster
        src={logoSrc}
        alt={word}
        style={{
          position: 'absolute',
          inset: 0,
          margin: 'auto',
          maxWidth: '60%',
          maxHeight: '60%',
          display: live ? 'none' : 'block',
        }}
      />
    </div>
  );
}
