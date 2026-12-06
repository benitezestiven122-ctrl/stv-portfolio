// Raw WebGL2 engine for DitherHelix (adapted from 21st "DitherHelixCarousel").
// Three passes: cards -> vertical blur chain -> dither composite (+ fine dither edges).
// Every GL object goes through `track()` so unmount can be verified (helixStats).
import { BAYER8_GLSL, QUANTISE_GLSL } from '@/lib/dither/bayer.glsl';
import { applyDitherEdge } from '@/lib/dither/ditherEdge';
import { DITHER_PAGE } from '@/lib/dither/constants';
import {
  CAMERA_Z,
  CARD_H,
  FAR,
  FOCAL,
  NEAR,
  RADIUS,
  RADIUS_STEP,
  frontSlot,
  nearestGoal,
  pickSlot,
  type HelixView,
} from './helix';

/* Navigation (source values). */
const WHEEL = 0.0022;
const DRAG = 0.007;
const EASE = 0.075;
const SNAP_IDLE = 300;
const SNAP_EASE = 0.055;
const CLICK_SLOP = 6;
const CLICK_MS = 1300;
/* Bend while rotating. */
const BEND = 2.7;
const BEND_EASE = 0.12;
const BEND_MAX = 0.07;
/* Hover focus. */
const HOVER_IN = 0.095;
const HOVER_OUT = 0.07;
const HOVER_SETTLE = 8;
const FOCUS_FALLOFF = 0.7;
/* Entry. */
const ENTRY_MS = 1050;
const ENTRY_STAGGER_MS = 60;
const ENTRY_SPIN = 9.4;
const ENTRY_SPIN_MS = 2400;
/** Covers that have not settled by then enter with their title card. */
const LOAD_TIMEOUT_MS = 2500;
/** Source ratio: entry grain 9.5 px for a 7.5 px cell. Scaled to our finer cell. */
const ENTRY_PER_CELL = 9.5 / 7.5;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const inOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// ---------------------------------------------------------------- shaders ----
const CARD_VERT = /* glsl */ `#version 300 es
in vec2 aPos;
uniform float uIndex;
uniform float uProgress;
uniform float uCount;
uniform float uAngleStep;
uniform float uPitch;
uniform float uVelocity;
uniform vec2  uCard;
uniform float uFocal;
uniform float uAspect;
out vec2 vUv;
out float vDepth;
const float RADIUS = ${RADIUS.toFixed(3)};
const float RADIUS_STEP = ${RADIUS_STEP.toFixed(4)};
const float CAMERA_Z = ${CAMERA_Z.toFixed(1)};
const float NEAR = ${NEAR.toFixed(2)};
const float FAR = ${FAR.toFixed(1)};
const float BEND = ${BEND.toFixed(2)};
void main() {
  vUv = vec2(aPos.x, 1.0 - aPos.y);
  vec2 local = (aPos - 0.5) * uCard;
  float slot = mod(uIndex - uProgress, uCount) - floor(uCount * 0.5);
  float baseAngle = slot * uAngleStep;
  float baseY = slot * uPitch;
  float ty = (aPos.y - 0.5) * 2.0;
  baseAngle += uVelocity * BEND * ty * ty * uAngleStep * 0.5;
  float r = RADIUS + slot * RADIUS_STEP;
  float theta = baseAngle + local.x / r;
  vec3 p = vec3(sin(theta) * r, local.y + baseY, cos(theta) * r);
  float vz = p.z - CAMERA_Z;
  vDepth = -vz;
  gl_Position = vec4(p.x * uFocal / uAspect, p.y * uFocal,
    ((FAR + NEAR) * vz + 2.0 * FAR * NEAR) / (NEAR - FAR), -vz);
}`;

const CARD_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
in float vDepth;
uniform sampler2D uMap;
uniform vec2 uImageRatio;
uniform vec3 uBackground;
uniform float uHover;
uniform float uDim;
uniform float uEntry;
uniform float uEntryScale;
uniform float uEntryAspect;
layout(location = 0) out vec4 outScene;
layout(location = 1) out vec4 outMeta;
const float FOG_NEAR = 8.0;
const float FOG_FAR = 20.6;
const float DIM_FADE = 0.67;
const float ENTRY_SOFTNESS = 0.45;
${BAYER8_GLSL}
bool notArrived(vec2 uv) {
  if (uEntry <= 0.0) return false;
  vec2 offset = (uv - 0.5) * vec2(uEntryAspect, 1.0);
  float d = length(offset) / length(vec2(uEntryAspect, 1.0) * 0.5);
  float front = (1.0 - uEntry) * (1.0 + ENTRY_SOFTNESS);
  return (front - d) / ENTRY_SOFTNESS <= bayer8(gl_FragCoord.xy / uEntryScale);
}
void main() {
  if (notArrived(vUv)) discard;
  vec2 uv = (vUv - 0.5) * uImageRatio + 0.5;
  vec3 color = texture(uMap, uv).rgb;
  float fog = smoothstep(FOG_NEAR, FOG_FAR, vDepth) * (1.0 - uHover);
  color = mix(color, uBackground, fog);
  color = mix(color, uBackground, 1.0 - pow(1.0 - uDim * DIM_FADE, 2.2));
  outScene = vec4(color, 1.0 - fog);
  outMeta = vec4(0.0, uDim, uHover, 1.0 - uEntry);
}`;

const QUAD_VERT = /* glsl */ `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos;
  gl_Position = vec4(aPos * 2.0 - 1.0, 0.0, 1.0);
}`;

const BLUR_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uMap;
uniform vec2 uTexel;
uniform float uSpread;
out vec4 fragColor;
void main() {
  vec2 stride = vec2(0.0, uTexel.y) * uSpread;
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -8; i <= 8; i++) {
    float fi = float(i);
    float w = exp(-fi * fi / 18.0);
    sum += texture(uMap, vUv + stride * fi) * w;
    total += w;
  }
  fragColor = sum / total;
}`;

// Shared bayer8 + quantise (src/lib/dither); fine dither edges via applyDitherEdge.
const COMPOSITE_FRAG = applyDitherEdge(/* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uMeta;
uniform sampler2D uBlur1;
uniform sampler2D uBlur2;
uniform sampler2D uBlur3;
uniform sampler2D uBlur4;
uniform vec2  uResolution;
uniform vec3  uBackground;
uniform vec3  uAccent;
uniform float uFocusSize;
uniform float uDitherScale;
uniform float uEntryScale;
out vec4 fragColor;
const float EDGE_POWER = 1.65;
const float BLUR_STRENGTH = 0.47;
const float FADE_STRENGTH = 0.4;
const float DITHER_AMOUNT = 0.77;
const float DITHER_START = 0.64;
const float DITHER_POWER = 1.25;
const float LEVELS = 8.0;
const float GAMMA = 1.8;
const float STAGING = 0.55;
const float SMEAR_END = 0.55;
const float GRAIN_BEGIN = 0.45;
const float YIELD = 0.75;
const float HOVER_BLUR = 0.13;
const float HOVER_DITHER = 0.3;
const float HOVER_CURVE = 1.9;
const float HOVER_LEVELS = 8.0;
const float HOVER_CUTOFF = 0.22;
const float HOVER_GAMMA = 1.8;
const float ENTRY_DITHER = 0.45;
const float ENTRY_LEVELS = 4.0;
const float ENTRY_GAMMA = 1.5;
${BAYER8_GLSL}
${QUANTISE_GLSL}
vec3 blurStack(vec2 uv, float lvl) {
  vec3 c = texture(uScene, uv).rgb;
  c = mix(c, texture(uBlur1, uv).rgb, clamp(lvl - 0.0, 0.0, 1.0));
  c = mix(c, texture(uBlur2, uv).rgb, clamp(lvl - 1.0, 0.0, 1.0));
  c = mix(c, texture(uBlur3, uv).rgb, clamp(lvl - 2.0, 0.0, 1.0));
  c = mix(c, texture(uBlur4, uv).rgb, clamp(lvl - 3.0, 0.0, 1.0));
  return c;
}
vec3 towardPage(vec3 c, float fade) { return mix(c, uBackground, fade); }
vec2 latticeUv(float cell) {
  return (floor(gl_FragCoord.xy / cell) + 0.5) * cell / uResolution;
}
void main() {
  float d = abs(vUv.y - 0.5) * 2.0;
  float edge = pow(smoothstep(uFocusSize, 1.0, d), EDGE_POWER);
  vec4 scene = texture(uScene, vUv);
  vec4 meta = texture(uMeta, vUv);
  float dim = meta.g;
  float entry = 1.0 - meta.a;
  float keep = 1.0 - meta.b;
  float distance = 1.0 - scene.a;
  float dissolve = max(edge, distance);
  float grainFree = pow(smoothstep(DITHER_START, 1.0, max(d, distance)), DITHER_POWER);
  float grainStaged = pow(smoothstep(GRAIN_BEGIN, 1.0, dissolve), DITHER_POWER);
  float smearStaged = smoothstep(0.0, SMEAR_END, dissolve) * (1.0 - grainStaged * YIELD);
  float blurDrive = mix(dissolve, smearStaged, STAGING);
  float ditherDrive = mix(grainFree, grainStaged, STAGING);
  float softness = max(blurDrive, dim * HOVER_BLUR) * keep;
  float lvl = softness * BLUR_STRENGTH * 4.0;
  float fade = edge * FADE_STRENGTH * keep;
  vec3 c = towardPage(blurStack(vUv, lvl), fade);
  float threshold = bayer8(gl_FragCoord.xy / uDitherScale);
  vec3 source = uDitherScale > 1.0 ? towardPage(blurStack(latticeUv(uDitherScale), lvl), fade) : c;
  vec3 result = mix(c, quantise(source, threshold, LEVELS, GAMMA), DITHER_AMOUNT * ditherDrive * keep);
  float hoverRamp = smoothstep(HOVER_CUTOFF, 1.0, pow(dim, HOVER_CURVE)) * HOVER_DITHER;
  float hoverThreshold = bayer8(gl_FragCoord.xy / (uDitherScale * 1.35));
  vec3 hoverSource = towardPage(blurStack(latticeUv(uDitherScale * 1.35), lvl), fade);
  result = mix(result, quantise(hoverSource, hoverThreshold, HOVER_LEVELS, HOVER_GAMMA), hoverRamp);
  float entryThreshold = bayer8(gl_FragCoord.xy / uEntryScale);
  vec3 entrySource = towardPage(blurStack(latticeUv(uEntryScale), lvl), fade);
  result = mix(result, quantise(entrySource, entryThreshold, ENTRY_LEVELS, ENTRY_GAMMA), entry * ENTRY_DITHER);
  fragColor = vec4(clamp(result, 0.0, 1.0), 1.0);
}`);

// ------------------------------------------------------------ bookkeeping ----
type Kind = 'textures' | 'buffers' | 'framebuffers' | 'renderbuffers' | 'vertexArrays' | 'programs' | 'contexts';
/** Live GL objects created by DitherHelix (all instances). Back to 0 after unmount. */
export const helixStats: Record<Kind, number> = {
  textures: 0,
  buffers: 0,
  framebuffers: 0,
  renderbuffers: 0,
  vertexArrays: 0,
  programs: 0,
  contexts: 0,
};

export class HelixInitError extends Error {}

export type CoverSource = 'title' | 'image' | 'fallback';

export interface HelixCover {
  image: string;
  fallback: string;
  title: string;
}

export interface HelixOptions {
  canvas: HTMLCanvasElement;
  /** One per item. */
  covers: HelixCover[];
  /** Item index per slot (helixSlots). */
  slots: number[];
  initialGoal: number;
  /** Static: no loop, no entry, no easing (prefers-reduced-motion). */
  reduced: boolean;
  /** Dither cell in device px (ditherCell(quality)). */
  cell: number;
  maxDpr: number;
  accent: string;
  background?: string;
  focusBand?: number;
  twist?: number;
  rise?: number;
  cardRatio?: number;
  onFront?: (slot: number) => void;
  onOpenFront?: () => void;
  onLoaded?: () => void;
  onLost?: () => void;
}

export interface HelixEngine {
  step(by: number): void;
  setRunning(on: boolean): void;
  dispose(): void;
  sources(): CoverSource[];
  goal(): number;
}

/** Throws HelixInitError when WebGL2 or a shader is unavailable (caller shows ProjectGrid). */
export function createHelix(o: HelixOptions): HelixEngine {
  const { canvas, covers, slots } = o;
  const n = slots.length;
  const count = covers.length;
  if (!n || !count) throw new HelixInitError('empty helix');
  const twist = o.twist ?? 0.8;
  const rise = o.rise ?? 0.79;
  const ratio = o.cardRatio ?? 2;
  const band = o.focusBand ?? 0.25;
  const background = rgb(o.background ?? DITHER_PAGE);
  const accent = rgb(o.accent);
  const entryScale = o.cell * ENTRY_PER_CELL;

  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false }) as WebGL2RenderingContext | null;
  if (!gl) throw new HelixInitError('no webgl2');
  helixStats.contexts++;

  // Each delete* has a matching tracked create*.
  const live = new Set<{ kind: Kind; obj: unknown }>();
  function track<T>(kind: Kind, obj: T | null): T {
    if (!obj) throw new HelixInitError(`create ${kind} failed`);
    live.add({ kind, obj });
    helixStats[kind]++;
    return obj;
  }
  function free(kind: Kind, obj: unknown) {
    for (const e of live) {
      if (e.obj !== obj) continue;
      live.delete(e);
      helixStats[kind]--;
      if (kind === 'textures') gl!.deleteTexture(obj as WebGLTexture);
      else if (kind === 'buffers') gl!.deleteBuffer(obj as WebGLBuffer);
      else if (kind === 'framebuffers') gl!.deleteFramebuffer(obj as WebGLFramebuffer);
      else if (kind === 'renderbuffers') gl!.deleteRenderbuffer(obj as WebGLRenderbuffer);
      else if (kind === 'vertexArrays') gl!.deleteVertexArray(obj as WebGLVertexArrayObject);
      else if (kind === 'programs') gl!.deleteProgram(obj as WebGLProgram);
      return;
    }
  }
  const freeAll = () => {
    for (const e of [...live]) free(e.kind, e.obj);
  };
  const loseContext = () => {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    helixStats.contexts--;
  };

  const build = (vert: string, frag: string) => {
    const program = track('programs', gl.createProgram());
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vert],
      [gl.FRAGMENT_SHADER, frag],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new HelixInitError('createShader failed');
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw new HelixInitError(`shader compile failed: ${log ?? ''}`);
      }
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.bindAttribLocation(program, 0, 'aPos');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new HelixInitError(`program link failed: ${gl.getProgramInfoLog(program) ?? ''}`);
    }
    const cache = new Map<string, WebGLUniformLocation | null>();
    const u = (name: string) => {
      let loc = cache.get(name);
      if (loc === undefined) {
        loc = gl.getUniformLocation(program, name);
        cache.set(name, loc);
      }
      return loc;
    };
    return { program, u };
  };

  const emptyTexture = (w: number, h: number) => {
    const tex = track('textures', gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  };

  let card: ReturnType<typeof build>;
  let blur: ReturnType<typeof build>;
  let composite: ReturnType<typeof build>;
  try {
    card = build(CARD_VERT, CARD_FRAG);
    blur = build(QUAD_VERT, BLUR_FRAG);
    composite = build(QUAD_VERT, COMPOSITE_FRAG);
  } catch (err) {
    freeAll();
    loseContext();
    throw err instanceof HelixInitError ? err : new HelixInitError(String(err));
  }

  // --- geometry ---------------------------------------------------------
  const COLS = 40;
  const ROWS = 8;
  const verts: number[] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const x0 = x / COLS;
      const x1 = (x + 1) / COLS;
      const y0 = y / ROWS;
      const y1 = (y + 1) / ROWS;
      verts.push(x0, y0, x1, y0, x0, y1, x0, y1, x1, y0, x1, y1);
    }
  }
  const cardMesh = track('vertexArrays', gl.createVertexArray());
  gl.bindVertexArray(cardMesh);
  gl.bindBuffer(gl.ARRAY_BUFFER, track('buffers', gl.createBuffer()));
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const cardVertexCount = verts.length / 2;

  const quad = track('vertexArrays', gl.createVertexArray());
  gl.bindVertexArray(quad);
  gl.bindBuffer(gl.ARRAY_BUFFER, track('buffers', gl.createBuffer()));
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  // --- targets ----------------------------------------------------------
  const sceneFbo = track('framebuffers', gl.createFramebuffer());
  const depth = track('renderbuffers', gl.createRenderbuffer());
  const blurFbos = [0, 1, 2, 3].map(() => track('framebuffers', gl.createFramebuffer()));
  let sceneTex = emptyTexture(1, 1);
  let metaTex = emptyTexture(1, 1);
  let blurTex = blurFbos.map(() => emptyTexture(1, 1));

  const attach = (w: number, h: number) => {
    free('textures', sceneTex);
    free('textures', metaTex);
    sceneTex = emptyTexture(w, h);
    metaTex = emptyTexture(w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, metaTex, 0);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    blurTex.forEach((t) => free('textures', t));
    blurTex = blurFbos.map((fbo, i) => {
      const tex = emptyTexture(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1)));
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return tex;
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };

  // --- covers -----------------------------------------------------------
  // Every item starts with a title card (never black), swapped for the cover when it
  // loads; a failing / non-CORS cover tries the local placeholder, else keeps the title card.
  const cards = covers.map(() => ({
    texture: emptyTexture(1, 1),
    aspect: ratio,
    source: 'title' as CoverSource,
    settled: false,
  }));
  const titleCanvas = document.createElement('canvas');
  const drawTitle = (i: number) => {
    const c = cards[i];
    const ctx = titleCanvas.getContext('2d');
    gl.bindTexture(gl.TEXTURE_2D, c.texture);
    if (!ctx) {
      const [r, g, b] = accent;
      const px = new Uint8Array([r * 96, g * 96, b * 96, 255]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return;
    }
    const W = 1024;
    const H = Math.round(W / ratio);
    titleCanvas.width = W;
    titleCanvas.height = H;
    const grad = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, W * 0.6);
    grad.addColorStop(0, '#1b2a31');
    grad.addColorStop(1, '#0b050d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
    ctx.strokeStyle = o.accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, W - 48, H - 48);
    ctx.fillStyle = o.accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `500 ${Math.round(H * 0.12)}px Sarpanch, system-ui, sans-serif`;
    ctx.fillText(covers[i].title.toUpperCase(), W / 2, H / 2, W - 120);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, titleCanvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    c.aspect = W / H;
  };
  cards.forEach((_, i) => drawTitle(i));
  // Title cards use Sarpanch: redraw once the font is ready.
  let disposed = false;
  let raf = 0;
  let running = false;
  document.fonts?.ready
    .then(() => {
      if (disposed) return;
      cards.forEach((c, i) => c.source === 'title' && drawTitle(i));
      invalidate();
    })
    .catch(() => {});

  const upload = (i: number, img: HTMLImageElement): boolean => {
    const c = cards[i];
    gl.bindTexture(gl.TEXTURE_2D, c.texture);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    } catch {
      return false; // tainted (no CORS)
    }
    if (gl.getError() !== gl.NO_ERROR) return false;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    c.aspect = img.naturalWidth / Math.max(img.naturalHeight, 1) || ratio;
    return true;
  };

  const images: HTMLImageElement[] = [];
  let settledCount = 0;
  let loaded = false;
  const markLoaded = () => {
    if (loaded || disposed) return;
    loaded = true;
    o.onLoaded?.();
  };
  const settle = (i: number) => {
    if (cards[i].settled) return;
    cards[i].settled = true;
    settledCount++;
    if (settledCount === count) markLoaded();
    invalidate();
  };
  const load = (i: number, url: string, source: CoverSource, next?: () => void) => {
    if (!url) return next ? next() : settle(i);
    const img = new Image();
    images.push(img);
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      img.onload = img.onerror = null;
      if (disposed) return;
      if (upload(i, img)) {
        cards[i].source = source;
        settle(i);
      } else {
        drawTitle(i);
        if (next) next();
        else settle(i);
      }
    };
    img.onerror = () => {
      img.onload = img.onerror = null;
      if (disposed) return;
      if (next) next();
      else settle(i);
    };
    img.src = url;
  };
  covers.forEach((cv, i) => {
    const tryFallback = cv.fallback && cv.fallback !== cv.image ? () => load(i, cv.fallback, 'fallback') : undefined;
    load(i, cv.image, cv.image === cv.fallback ? 'fallback' : 'image', tryFallback);
  });
  const loadTimer = setTimeout(markLoaded, LOAD_TIMEOUT_MS);

  // --- state ------------------------------------------------------------
  let width = 0;
  let height = 0;
  let goal = o.initialGoal;
  let progress = goal;
  let smoothed = 0;
  let lastInput = 0;
  let snapped = true;
  let hovered = -1;
  let pointerX = -1;
  let pointerY = -1;
  let pointerSpeed = 0;
  let entryStart = 0;
  let tween: { from: number; to: number; at: number } | null = null;
  let shownFront = -1;
  const playEntry = !o.reduced;
  const dim = new Float32Array(n);
  const hover = new Float32Array(n);
  const entryOf = new Float32Array(n).fill(playEntry ? 1 : 0);
  const order = slots.map((_, i) => i).sort(() => Math.random() - 0.5);
  const view = (): HelixView => ({ width, height, twist, rise, ratio });

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, o.maxDpr);
    width = w;
    height = h;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    attach(canvas.width, canvas.height);
    invalidate();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  // --- input ------------------------------------------------------------
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    tween = null;
    goal += e.deltaY * WHEEL;
    lastInput = performance.now();
    snapped = false;
    if (o.reduced) {
      goal = Math.round(goal);
      snapped = true;
    }
    invalidate();
  };
  let dragFrom: { x: number; y: number } | null = null;
  let dragTravel = 0;
  const onDown = (e: PointerEvent) => {
    dragFrom = { x: e.clientX, y: e.clientY };
    dragTravel = 0;
    tween = null;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic pointer */
    }
  };
  const onMove = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    const nx = e.clientX - box.left;
    const ny = e.clientY - box.top;
    pointerSpeed = Math.hypot(nx - pointerX, ny - pointerY);
    pointerX = nx;
    pointerY = ny;
    if (dragFrom) {
      // Touch drags horizontally (canvas keeps touch-action: pan-y for page scroll).
      const travel = e.pointerType === 'touch' ? dragFrom.x - e.clientX : dragFrom.y - e.clientY;
      dragTravel += Math.abs(travel);
      dragFrom = { x: e.clientX, y: e.clientY };
      goal += travel * DRAG;
      lastInput = performance.now();
      snapped = false;
    }
    invalidate();
  };
  const onUp = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    pointerX = e.clientX - box.left;
    pointerY = e.clientY - box.top;
    const wasClick = dragFrom !== null && dragTravel < CLICK_SLOP;
    dragFrom = null;
    if (o.reduced && !snapped) {
      goal = Math.round(goal);
      snapped = true;
    }
    if (!wasClick || e.type === 'pointercancel') return invalidate();
    const hit = pickSlot(pointerX, pointerY, progress, n, view());
    if (hit < 0) return invalidate();
    if (hit === frontSlot(goal, n) && !tween) {
      o.onOpenFront?.();
      return;
    }
    const to = nearestGoal(goal, hit, n);
    if (o.reduced) goal = to;
    else tween = { from: goal, to, at: performance.now() };
    snapped = true;
    invalidate();
  };
  const onLeave = () => {
    pointerX = -1;
    pointerY = -1;
    hovered = -1;
    invalidate();
  };
  const onLost = (e: Event) => {
    e.preventDefault();
    if (!disposed) o.onLost?.();
  };
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('webglcontextlost', onLost);

  // --- frame ------------------------------------------------------------
  const drawQuad = () => {
    gl.bindVertexArray(quad);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  };

  const render = (now: number) => {
    if (!width || !height || disposed) return;
    const cardW = CARD_H * ratio;

    if (loaded && !entryStart) entryStart = now;
    const elapsed = entryStart ? now - entryStart : 0;
    if (playEntry) {
      if (loaded) {
        for (let rank = 0; rank < n; rank++) {
          const t = (elapsed - rank * ENTRY_STAGGER_MS) / ENTRY_MS;
          entryOf[order[rank]] = 1 - clamp(t, 0, 1);
        }
        const spin = clamp(elapsed / ENTRY_SPIN_MS, 0, 1);
        if (spin < 1) progress = goal - ENTRY_SPIN * (1 - inOutCubic(spin));
      }
    } else {
      entryOf.fill(0);
    }
    const arriving = playEntry && (!loaded || elapsed < ENTRY_SPIN_MS);

    if (tween) {
      const t = clamp((now - tween.at) / CLICK_MS, 0, 1);
      goal = tween.from + (tween.to - tween.from) * inOutCubic(t);
      if (t >= 1) tween = null;
    } else if (!snapped && now - lastInput > SNAP_IDLE) {
      goal = Math.round(goal);
      snapped = true;
    }

    const before = progress;
    if (!arriving) progress += (goal - progress) * (o.reduced ? 1 : snapped ? SNAP_EASE : EASE);
    const velocity = progress - before;
    smoothed += (clamp(velocity, -BEND_MAX, BEND_MAX) - smoothed) * BEND_EASE;

    const near = frontSlot(goal, n);
    if (near !== shownFront) {
      shownFront = near;
      o.onFront?.(near);
    }

    if (pointerX >= 0 && pointerSpeed < HOVER_SETTLE) hovered = pickSlot(pointerX, pointerY, progress, n, view());
    pointerSpeed *= 0.8;
    for (let i = 0; i < n; i++) {
      const wantHover = i === hovered ? 1 : 0;
      hover[i] = o.reduced ? wantHover : hover[i] + (wantHover - hover[i]) * (wantHover > hover[i] ? HOVER_IN : HOVER_OUT);
      let wantDim = 0;
      if (hovered >= 0) {
        let gap = Math.abs(i - hovered);
        gap = Math.min(gap, n - gap);
        wantDim = clamp(gap / FOCUS_FALLOFF, 0, 1);
      }
      dim[i] = o.reduced ? wantDim : dim[i] + (wantDim - dim[i]) * (wantDim > dim[i] ? HOVER_IN : HOVER_OUT);
    }

    // pass one: cards
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFbo);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.enable(gl.DEPTH_TEST);
    gl.clearBufferfv(gl.COLOR, 0, [background[0], background[1], background[2], 1]);
    gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 1]);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(card.program);
    gl.bindVertexArray(cardMesh);
    const cu = card.u;
    gl.uniform1f(cu('uCount'), n);
    gl.uniform1f(cu('uProgress'), progress);
    gl.uniform1f(cu('uAngleStep'), twist);
    gl.uniform1f(cu('uPitch'), rise * CARD_H);
    gl.uniform1f(cu('uVelocity'), smoothed);
    gl.uniform2f(cu('uCard'), cardW, CARD_H);
    gl.uniform1f(cu('uFocal'), FOCAL);
    gl.uniform1f(cu('uAspect'), width / height);
    gl.uniform3fv(cu('uBackground'), background);
    gl.uniform1i(cu('uMap'), 0);
    gl.uniform1f(cu('uEntryScale'), entryScale);
    gl.uniform1f(cu('uEntryAspect'), ratio);
    gl.activeTexture(gl.TEXTURE0);
    for (let s = 0; s < n; s++) {
      const c = cards[slots[s]];
      gl.bindTexture(gl.TEXTURE_2D, c.texture);
      gl.uniform1f(cu('uIndex'), s);
      gl.uniform1f(cu('uHover'), hover[s]);
      gl.uniform1f(cu('uDim'), dim[s]);
      gl.uniform1f(cu('uEntry'), entryOf[s]);
      gl.uniform2f(cu('uImageRatio'), c.aspect < ratio ? 1 : ratio / c.aspect, c.aspect < ratio ? c.aspect / ratio : 1);
      gl.drawArrays(gl.TRIANGLES, 0, cardVertexCount);
    }
    gl.disable(gl.DEPTH_TEST);

    // pass two: blur chain
    gl.useProgram(blur.program);
    gl.uniform1i(blur.u('uMap'), 0);
    gl.uniform1f(blur.u('uSpread'), 4.5);
    let source = sceneTex;
    for (let i = 0; i < 4; i++) {
      const w = Math.max(1, canvas.width >> (i + 1));
      const h = Math.max(1, canvas.height >> (i + 1));
      gl.bindFramebuffer(gl.FRAMEBUFFER, blurFbos[i]);
      gl.viewport(0, 0, w, h);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, source);
      gl.uniform2f(blur.u('uTexel'), 1 / w, 1 / h);
      drawQuad();
      source = blurTex[i];
    }

    // pass three: composite (+ fine dither edges)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(composite.program);
    const pu = composite.u;
    const bound = [sceneTex, metaTex, ...blurTex];
    const names = ['uScene', 'uMeta', 'uBlur1', 'uBlur2', 'uBlur3', 'uBlur4'];
    bound.forEach((tex, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(pu(names[unit]), unit);
    });
    gl.uniform2f(pu('uResolution'), canvas.width, canvas.height);
    gl.uniform3fv(pu('uBackground'), background);
    gl.uniform3fv(pu('uAccent'), accent);
    gl.uniform1f(pu('uFocusSize'), band);
    gl.uniform1f(pu('uDitherScale'), o.cell);
    gl.uniform1f(pu('uEntryScale'), entryScale);
    gl.uniform1f(pu('uDitherCell'), o.cell);
    gl.uniform2f(pu('uDitherRes'), canvas.width, canvas.height);
    drawQuad();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(null);
  };

  // Loop while running (on-screen, not reduced); otherwise render on demand.
  const tick = (now: number) => {
    raf = 0;
    if (disposed) return;
    if (running) raf = requestAnimationFrame(tick);
    render(now);
  };
  function invalidate() {
    if (!disposed && !raf) raf = requestAnimationFrame(tick);
  }
  resize();
  invalidate();

  return {
    step(by: number) {
      if (o.reduced) {
        goal = Math.round(goal) + by;
      } else {
        tween = { from: goal, to: Math.round(goal) + by, at: performance.now() };
        lastInput = performance.now();
      }
      snapped = true;
      invalidate();
    },
    setRunning(on: boolean) {
      running = on && !o.reduced;
      invalidate();
    },
    sources: () => cards.map((c) => c.source),
    goal: () => goal,
    dispose() {
      if (disposed) return;
      disposed = true;
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      clearTimeout(loadTimer);
      observer.disconnect();
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('webglcontextlost', onLost);
      for (const img of images) {
        img.onload = img.onerror = null;
        img.removeAttribute('src');
      }
      images.length = 0;
      titleCanvas.width = titleCanvas.height = 0;
      freeAll();
      loseContext();
    },
  };
}
