import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';
import type { Locale } from '../lib/shared';

/**
 * Palabras que aparecen en los monitores de la estación (glitch cada pocos segundos).
 * Editable: agrega, quita o cambia entradas. Cada una lleva su versión en español e inglés.
 */
export const KEYWORDS: { es: string; en: string }[] = [
  { es: 'Motion graphics', en: 'Motion graphics' },
  { es: '3D', en: '3D' },
  { es: 'VJ', en: 'VJ' },
  { es: 'Live visuals', en: 'Live visuals' },
  { es: 'Ilustración', en: 'Illustration' },
  { es: 'Desarrollo web', en: 'Web dev' },
  { es: 'Blender', en: 'Blender' },
  { es: 'After Effects', en: 'After Effects' },
  { es: 'TouchDesigner', en: 'TouchDesigner' },
  { es: 'Resolume', en: 'Resolume' },
  { es: 'three.js', en: 'three.js' },
  { es: 'Astro', en: 'Astro' },
  { es: 'Análogo + digital', en: 'Analog + digital' },
  { es: 'A la medida', en: 'Tailored' },
  { es: 'Calidad profesional', en: 'Pro-grade' },
  { es: 'Experiencias', en: 'Experiences' },
];

/** Words of the list in one language. */
export const keywordWords = (locale: Locale): string[] => KEYWORDS.map((k) => k[locale]);

/** Atlas layout: one word per row, left aligned, so a rect is [u0, v0, u1, v1] of that row's text. */
const CELL_W = 1024;
const CELL_H = 128;
const FONT_PX = 84;

/** Draws each word white on black, one per row. Rects are in uv space (v up, like the texture). */
export function keywordAtlas(words: string[], font: string): { texture: CanvasTexture; rects: [number, number, number, number][] } {
  const canvas = document.createElement('canvas');
  canvas.width = CELL_W;
  canvas.height = CELL_H * Math.max(1, words.length);
  const ctx = canvas.getContext('2d');
  const rects: [number, number, number, number][] = [];
  if (ctx) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'middle';
    ctx.font = `400 ${FONT_PX}px ${font}, monospace`;
  }
  const n = Math.max(1, words.length);
  words.forEach((w, i) => {
    const width = ctx ? Math.min(CELL_W, Math.ceil(ctx.measureText(w).width) + 8) : CELL_W;
    if (ctx) ctx.fillText(w, 4, i * CELL_H + CELL_H / 2);
    // Canvas row 0 is the top; texture v runs bottom-up (flipY).
    const v1 = 1 - (i * CELL_H) / (n * CELL_H);
    const v0 = 1 - ((i + 1) * CELL_H) / (n * CELL_H);
    rects.push([0, v0, width / CELL_W, v1]);
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  return { texture, rects };
}

export type KeywordCandidate = { id: string; /** Span group the monitor belongs to, if any. */ group?: number };
export type Interruption = { monitorIds: string[]; word: number; start: number; until: number };

/**
 * Next glitch-interruption: starts 3-6 s after `t` (the previous start), hits 1-3 monitors for 1.2-2 s.
 * Never returns a whole span group, so a joined picture is never fully replaced. The aquarium is not
 * a candidate: callers leave it out of `pool`. Deterministic for a given `rng`.
 */
export function nextInterruption(rng: () => number, t: number, pool: KeywordCandidate[], wordCount: number): Interruption {
  const start = t + 3 + rng() * 3;
  const until = start + 1.2 + rng() * 0.8;
  const want = 1 + Math.floor(rng() * 3);
  const groupSize = new Map<number, number>();
  for (const c of pool) if (c.group !== undefined) groupSize.set(c.group, (groupSize.get(c.group) ?? 0) + 1);
  const taken = new Map<number, number>();
  const rest = pool.slice();
  const ids: string[] = [];
  while (ids.length < want && rest.length) {
    const c = rest.splice(Math.floor(rng() * rest.length), 1)[0];
    if (c.group !== undefined) {
      const n = (taken.get(c.group) ?? 0) + 1;
      if (n >= (groupSize.get(c.group) ?? 0)) continue;
      taken.set(c.group, n);
    }
    ids.push(c.id);
  }
  return { monitorIds: ids, word: Math.floor(rng() * Math.max(1, wordCount)), start, until };
}
