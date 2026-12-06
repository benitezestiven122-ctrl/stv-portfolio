import { DITHER_CELL, DITHER_PAGE } from './constants';
import { BAYER8_GLSL, BAYER8_GUARD, bayer8 } from './bayer.glsl';

export const DITHER_EDGE_BAND = 0.18;

/** Fraction [0,1] of page colour at normalised height y (0 top, 1 bottom). */
export function edgeCoverage(y: number, band = DITHER_EDGE_BAND): number {
  const d = Math.min(y, 1 - y);
  const t = Math.min(1, Math.max(0, d / band));
  return 1 - t * t * (3 - 2 * t);
}

function hexToVec3(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => (v / 255).toFixed(4);
  return `vec3(${f((n >> 16) & 255)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
}

/**
 * Shader side. Wraps the fragment `main` so the top/bottom `band` of the
 * viewport dissolves into the page colour via bayer8 dither. Consumer sets
 * uniforms `uDitherCell` (float, device px) and `uDitherRes` (vec2, device px).
 * Works with GLSL ES 3.00 (`out vec4 name`) or `gl_FragColor`.
 */
export function applyDitherEdge(fragmentSource: string, opts: { band?: number } = {}): string {
  const band = (opts.band ?? DITHER_EDGE_BAND).toFixed(4);
  const outMatch = /\bout\s+(?:\w+\s+)?vec4\s+(\w+)\s*;/.exec(fragmentSource);
  const out = outMatch ? outMatch[1] : 'gl_FragColor';
  if (!/void\s+main\s*\(\s*\)/.test(fragmentSource)) throw new Error('applyDitherEdge: no main()');
  let src = fragmentSource.replace(/void\s+main\s*\(\s*\)/, 'void ditherEdgeInnerMain()');
  const decl = `
uniform float uDitherCell;
uniform vec2 uDitherRes;
${fragmentSource.includes(BAYER8_GUARD) ? '' : BAYER8_GLSL}
`;
  const wrapper = `
void main() {
  ditherEdgeInnerMain();
  float y = gl_FragCoord.y / uDitherRes.y;
  float d = min(y, 1.0 - y);
  float t = clamp(d / ${band}, 0.0, 1.0);
  float cover = 1.0 - t * t * (3.0 - 2.0 * t);
  float th = bayer8(gl_FragCoord.xy / uDitherCell);
  if (cover > th) ${out} = vec4(${hexToVec3(DITHER_PAGE)}, ${out}.a);
}
`;
  // declarations go after #version / precision lines, before the first function/uniform
  const lines = src.split('\n');
  let at = 0;
  while (at < lines.length && /^\s*(#version|precision|\/\/|$)/.test(lines[at])) at++;
  lines.splice(at, 0, decl);
  src = lines.join('\n');
  return src + wrapper;
}

export interface DitherEdgeCanvasOpts {
  band?: number;
  cell?: number;
  color?: string;
}

/**
 * Grid for a dither canvas. `cell` is in DEVICE pixels; css sizes are CSS px.
 * Returns the canvas pixel grid (one canvas px per dither cell).
 */
export function ditherGrid(cssW: number, cssH: number, dpr: number, cell: number) {
  return {
    cols: Math.max(1, Math.ceil((cssW * dpr) / cell)),
    rows: Math.max(1, Math.ceil((cssH * dpr) / cell)),
  };
}

/**
 * Canvas2D equivalent for DOM components: paints top/bottom page-colour dither
 * into `canvas` (transparent elsewhere). Place it as an overlay with
 * `pointer-events: none`, CSS-sized to the element. UNITS: `width`/`height`
 * and `opts.cell` are in DEVICE pixels (pass cssSize * devicePixelRatio),
 * matching the shader edge. Call again on resize.
 */
export function paintDitherEdges(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  opts: DitherEdgeCanvasOpts = {},
): void {
  const band = opts.band ?? DITHER_EDGE_BAND;
  const cell = opts.cell ?? DITHER_CELL;
  const cols = Math.max(1, Math.ceil(width / cell));
  const rows = Math.max(1, Math.ceil(height / cell));
  canvas.width = cols;
  canvas.height = rows;
  canvas.style.imageRendering = 'pixelated';
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const img = ctx.createImageData(cols, rows);
  const n = parseInt((opts.color ?? DITHER_PAGE).slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  for (let j = 0; j < rows; j++) {
    const cover = edgeCoverage((j + 0.5) / rows, band);
    if (cover <= 0) continue;
    for (let i = 0; i < cols; i++) {
      if (cover > bayer8(i, j)) {
        const k = (j * cols + i) * 4;
        img.data[k] = r;
        img.data[k + 1] = g;
        img.data[k + 2] = b;
        img.data[k + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}
