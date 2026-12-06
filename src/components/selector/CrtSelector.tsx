import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { detectQuality } from '../../lib/quality';
import { useActive } from '../../lib/useActive';
import type { Locale } from '../../lib/shared';
import type { Discipline } from '../../lib/types';
import { t } from '../../i18n/ui';
import { createAsciiObject, type AsciiObjectHandle } from './asciiObject';
import { primitiveFor } from './primitives';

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

const BOOT_MS = 1200;
const COLOR = '#78c0e0';

const css = `
.crt{position:relative;max-width:1100px;margin:0 auto;padding:2.2rem;border-radius:2.2rem;background:#05080a;
  border:2px solid #1b2a31;box-shadow:0 0 0 6px #0b1115,0 0 60px rgba(120,192,224,.25),inset 0 0 90px rgba(0,0,0,.9);
  font-family:'Sarpanch',monospace;color:${COLOR};outline:none;overflow:hidden}
.crt:focus-visible{box-shadow:0 0 0 6px #0b1115,0 0 0 8px ${COLOR},0 0 60px rgba(120,192,224,.35),inset 0 0 90px rgba(0,0,0,.9)}
.crt::before{content:'';position:absolute;inset:0;pointer-events:none;z-index:3;
  background:repeating-linear-gradient(to bottom,rgba(0,0,0,.28) 0,rgba(0,0,0,.28) 1px,transparent 1px,transparent 3px)}
.crt::after{content:'';position:absolute;inset:0;pointer-events:none;z-index:3;border-radius:2.2rem;
  background:radial-gradient(ellipse at center,transparent 55%,rgba(0,0,0,.65) 100%);box-shadow:inset 0 0 40px rgba(120,192,224,.15)}
.crt-body{position:relative;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:1.5rem;min-height:420px;text-shadow:0 0 6px rgba(120,192,224,.6)}
.crt-menu{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:.35rem}
.crt-opt{display:block;padding:.55rem .8rem;color:${COLOR};text-decoration:none;font-size:1.25rem;letter-spacing:.08em;border:1px solid transparent}
.crt-opt[aria-current="true"]{background:rgba(120,192,224,.14);border-color:${COLOR}}
.crt-opt[aria-current="true"]::before{content:'> '}
.crt-stage{position:relative;width:100%;aspect-ratio:1/1;max-height:320px;margin:0 auto;display:flex;align-items:center;justify-content:center}
.crt-stage pre{margin:0;line-height:1;font-size:6px}
.crt-poster{position:absolute;inset:0;margin:auto;max-width:80%;max-height:80%;opacity:.8}
.crt-detail h3{margin:.2rem 0;font-size:1.5rem}
.crt-detail p{margin:.2rem 0 .6rem;opacity:.85}
.crt-list{list-style:none;margin:0 0 .6rem;padding:0;display:flex;flex-wrap:wrap;gap:.4rem .9rem;font-size:.95rem}
.crt-boot{position:relative;min-height:240px;font-size:1.05rem;line-height:1.7;white-space:pre-wrap}
.crt-hint{margin:1rem 0 0;font-size:.85rem;opacity:.6}
@media (max-width:720px){.crt{padding:1.1rem;border-radius:1.2rem}.crt-body{grid-template-columns:1fr}.crt-opt{padding:.8rem}}
`;

type Props = { locale: Locale; disciplines: Discipline[] };

export default function CrtSelector({ locale, disciplines }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<AsciiObjectHandle | null>(null);
  const [booted, setBooted] = useState(false);
  const [index, setIndex] = useState(0);
  const [live, setLive] = useState(false);
  const active = useActive(rootRef);
  const current = disciplines[index] ?? disciplines[0];
  const currentRef = useRef(current);
  currentRef.current = current;

  const modelFor = (d: Discipline): string => {
    const override = new URLSearchParams(window.location.search).get('selectorModel');
    if (override) return override;
    return d.model.kind === 'model' ? d.model.src : '';
  };

  useEffect(() => {
    const id = window.setTimeout(() => setBooted(true), BOOT_MS);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    const first = currentRef.current;
    // Renderer lives only while the selector is on screen; leaving the viewport disposes it.
    if (!booted || !active || !stage || !first || !webglAvailable()) return;
    let cancelled = false;
    const quality = detectQuality({
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      coarsePointer: window.matchMedia('(pointer: coarse)').matches,
      width: window.innerWidth,
      deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    });
    let handle: AsciiObjectHandle | null = null;
    try {
      handle = createAsciiObject(stage, {
        fallback: primitiveFor(first.slug),
        modelSrc: modelFor(first),
        quality,
        active: true,
        onReady: () => {
          if (!cancelled) setLive(true);
        },
        onLost: () => {
          if (!cancelled) setLive(false);
        },
      });
    } catch {
      setLive(false);
      return;
    }
    handleRef.current = handle;
    return () => {
      cancelled = true;
      handleRef.current = null;
      handle?.dispose();
      setLive(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booted, active]);

  useEffect(() => {
    if (!current) return;
    handleRef.current?.show(modelFor(current) || primitiveFor(current.slug), primitiveFor(current.slug));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.slug]);

  // Touch taps must not re-render on hover/focus: the detail panel resize would move the link under the finger.
  const touchRef = useRef(false);

  const go = (d: Discipline) => window.location.assign(`/${locale}/${d.slug}/`);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('a')) return;
    if (!booted) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIndex((i) => (i + 1) % disciplines.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIndex((i) => (i - 1 + disciplines.length) % disciplines.length);
    } else if (e.key === 'Enter' && current) {
      e.preventDefault();
      go(current);
    }
  };

  const bootText = [
    `STV-OS v1.0 ${t(locale, 'selector.boot')}...`,
    'MEM CHECK ........ OK',
    'GFX ASCII ........ OK',
    `${disciplines.length} MODULES FOUND`,
  ].join('\n');

  return (
    <div
      ref={rootRef}
      className="crt"
      data-selector
      data-locale={locale}
      tabIndex={0}
      role="group"
      aria-label="Disciplines"
      onKeyDown={onKeyDown}
    >
      <style>{css}</style>
      <div className="crt-boot" data-selector-boot style={{ display: booted ? 'none' : 'block' }}>
        {bootText}
      </div>
      <div className="crt-body" style={{ display: booted ? 'grid' : 'none' }}>
        <div>
          <nav aria-label="Disciplines">
            <ul className="crt-menu">
              {disciplines.map((d, i) => (
                  <li key={d.slug}>
                    <a
                      className="crt-opt"
                      data-selector-option
                      href={`/${locale}/${d.slug}/`}
                      aria-current={i === index ? 'true' : undefined}
                      onPointerDown={(e) => { touchRef.current = e.pointerType === 'touch'; }}
                      onPointerEnter={(e) => { if (e.pointerType !== 'touch') setIndex(i); }}
                      onFocus={() => { if (!touchRef.current) setIndex(i); }}
                    >
                      {d.name}
                    </a>
                  </li>
                ))}
            </ul>
          </nav>
          <p className="crt-hint">{t(locale, 'selector.hint')}</p>
        </div>
        <div>
          <div className="crt-stage" ref={stageRef} data-selector-stage aria-hidden="true">
            {current && (
              <img
                className="crt-poster"
                data-selector-poster
                src={`/placeholders/models/${current.slug}.webp`}
                alt=""
                style={{ display: live ? 'none' : 'block' }}
              />
            )}
          </div>
          {current && (
            <div className="crt-detail" data-selector-detail aria-live="polite">
              <h3>{current.name}</h3>
              <p>{current.legend}</p>
              <ul className="crt-list">
                {current.stats.map((s) => (
                  <li key={s.label} data-selector-stat>
                    {s.label}: {s.value}
                  </li>
                ))}
              </ul>
              <ul className="crt-list">
                {current.skills.map((s) => (
                  <li key={s} data-selector-skill>
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
