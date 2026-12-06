// three.js engine for HaloRing (`desarrollo`): a ring of terminal-window cards that
// assembles, then the camera dives inside it (adapted from the 21st "Halo Ring Hero";
// page UI, counter, sky and demo data removed). One WebGL2 context; everything it
// creates is disposed and the context is released on dispose().
import * as THREE from 'three';
import { applyDitherEdge } from '@/lib/dither/ditherEdge';
import { DITHER_LIT } from '@/lib/dither/constants';
import {
  CARD_RATIO,
  RADIUS,
  T,
  cameraAt,
  cardPose,
  cardShown,
  cardWidth,
  framings,
  frontSlot,
  introYaw,
  nearestGoal,
  slotAngle,
  snapYaw,
  type Cam,
} from './halo';

const LOAD_TIMEOUT_MS = 2500;
const EASE = 0.1;
const DRAG = 2.4; // radians per stage width
const FLICK = 160; // ms of release velocity added before snapping
const CLICK_SLOP = 6;
const CLICK_MS = 600;
const TEX_W = 480;
const TEX_H = Math.round(TEX_W * CARD_RATIO);
const BAR_H = 46;
const MONO = "ui-monospace,'Courier New',monospace";

type Kind = 'contexts' | 'geometries' | 'textures' | 'programs';
/** Live GL objects of every HaloRing (from renderer.info). Back to 0 after unmount. */
export const haloStats: Record<Kind, number> = { contexts: 0, geometries: 0, textures: 0, programs: 0 };

export class HaloInitError extends Error {}

export type CoverSource = 'title' | 'image' | 'fallback';

export interface HaloCover {
  image: string;
  fallback: string;
  title: string;
}

export interface HaloOptions {
  canvas: HTMLCanvasElement;
  /** One per item. */
  covers: HaloCover[];
  /** Item index per slot (haloSlots). */
  slots: number[];
  initialSlot: number;
  /** Static: final frame, no intro, no easing (prefers-reduced-motion). */
  reduced: boolean;
  /** Dither cell in device px (ditherCell(quality)). */
  cell: number;
  maxDpr: number;
  accent?: string;
  onFront?: (slot: number) => void;
  onOpenFront?: () => void;
  onLoaded?: () => void;
  onLost?: () => void;
}

export interface HaloEngine {
  step(by: number): void;
  setRunning(on: boolean): void;
  dispose(): void;
  sources(): CoverSource[];
  goal(): number;
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
// Textures carry sRGB bytes untouched (NoColorSpace) and the output is written as is,
// so the page colour of the dither edge matches the CSS background.
const FRAG = applyDitherEdge(/* glsl */ `
uniform sampler2D uMap;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(uMap, vUv);
  gl_FragColor = vec4(c.rgb, c.a * uOpacity);
}
`);

/** A card bent onto the cylinder, centred on its own origin so it can pop and hinge in place. */
function cardGeometry(w: number, h: number, seg: number) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= 1; j++) {
    for (let i = 0; i <= seg; i++) {
      const u = i / seg - 0.5;
      const phi = (-u * w) / RADIUS;
      pos.push(RADIUS * Math.sin(phi), (j - 0.5) * h, RADIUS * Math.cos(phi) - RADIUS);
      uv.push(u + 0.5, j);
    }
  }
  for (let i = 0; i < seg; i++) idx.push(i, i + seg + 1, i + 1, i + 1, i + seg + 1, i + seg + 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function roundRect(x: CanvasRenderingContext2D, l: number, t: number, w: number, h: number, r: number) {
  x.beginPath();
  x.moveTo(l + r, t);
  x.arcTo(l + w, t, l + w, t + h, r);
  x.arcTo(l + w, t + h, l, t + h, r);
  x.arcTo(l, t + h, l, t, r);
  x.arcTo(l, t, l + w, t, r);
  x.closePath();
}

function ellipsize(x: CanvasRenderingContext2D, text: string, max: number) {
  if (x.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && x.measureText(s + '…').width > max) s = s.slice(0, -1);
  return s + '…';
}

/** Terminal window: title bar with 3 dots + mono title, body = cover (or the title when it fails). */
function paintCard(c: HTMLCanvasElement, title: string, img: HTMLImageElement | null, accent: string) {
  const x = c.getContext('2d');
  if (!x) return;
  const W = c.width;
  const H = c.height;
  x.clearRect(0, 0, W, H);
  roundRect(x, 2, 2, W - 4, H - 4, 18);
  x.fillStyle = '#0b050d';
  x.fill();
  x.save();
  x.clip();
  x.fillStyle = '#2a1a30';
  x.fillRect(0, 0, W, BAR_H);
  ['#9c0d38', '#449dd1', accent].forEach((col, i) => {
    x.beginPath();
    x.arc(24 + i * 22, BAR_H / 2, 7, 0, Math.PI * 2);
    x.fillStyle = col;
    x.fill();
  });
  x.font = `500 18px ${MONO}`;
  x.fillStyle = accent;
  x.textBaseline = 'middle';
  x.fillText(ellipsize(x, title.toLowerCase(), W - 110), 96, BAR_H / 2 + 1);
  const top = BAR_H + 10;
  const foot = 46;
  const bw = W - 20;
  const bh = H - top - foot;
  if (img && img.naturalWidth > 0) {
    const sc = Math.max(bw / img.naturalWidth, bh / img.naturalHeight);
    const s = Math.min(bw / img.naturalWidth, bh / img.naturalHeight);
    x.save();
    x.beginPath();
    x.rect(10, top, bw, bh);
    x.clip();
    // fondo: copia cover atenuada para rellenar el hueco
    const cw = img.naturalWidth * sc;
    const ch = img.naturalHeight * sc;
    x.drawImage(img, 10 + (bw - cw) / 2, top + (bh - ch) / 2, cw, ch);
    x.fillStyle = 'rgba(18,10,22,0.9)';
    x.fillRect(10, top, bw, bh);
    // frente: contain, el título horneado en la portada queda completo
    const dw = img.naturalWidth * s;
    const dh = img.naturalHeight * s;
    x.drawImage(img, 10 + (bw - dw) / 2, top + (bh - dh) / 2, dw, dh);
    x.restore();
  } else {
    x.fillStyle = '#120a16';
    x.fillRect(10, top, bw, bh);
    x.fillStyle = accent;
    x.font = `600 34px ${MONO}`;
    x.textBaseline = 'top';
    const words = title.split(/\s+/);
    let line = '';
    let y = top + 28;
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (x.measureText(next).width > bw - 40 && line) {
        x.fillText(line, 30, y);
        y += 42;
        line = w;
      } else line = next;
    }
    if (line) x.fillText(line, 30, y);
  }
  // scanlines over the body
  x.fillStyle = 'rgba(0,0,0,0.18)';
  for (let y = top; y < top + bh; y += 4) x.fillRect(10, y, bw, 2);
  x.fillStyle = accent;
  x.font = `16px ${MONO}`;
  x.textBaseline = 'middle';
  x.fillText('$ open ▌', 18, H - foot / 2);
  x.restore();
  roundRect(x, 2, 2, W - 4, H - 4, 18);
  x.lineWidth = 3;
  x.strokeStyle = '#2a1a30';
  x.stroke();
}

/** Throws HaloInitError when WebGL2 or the shader is unavailable (caller shows ProjectGrid). */
export function createHalo(o: HaloOptions): HaloEngine {
  const { canvas, covers, slots } = o;
  const n = slots.length;
  const count = covers.length;
  if (!n || !count) throw new HaloInitError('empty ring');
  const accent = o.accent ?? DITHER_LIT;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (err) {
    throw new HaloInitError(`no webgl2: ${String(err)}`);
  }
  haloStats.contexts++;
  renderer.setClearColor(0x000000, 0);
  renderer.debug.checkShaderErrors = true;
  let shaderFailed = false;
  renderer.debug.onShaderError = () => {
    shaderFailed = true;
  };
  let lost = false;
  const mine: Record<Exclude<Kind, 'contexts'>, number> = { geometries: 0, textures: 0, programs: 0 };
  const syncStats = () => {
    const now = { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0 };
    for (const k of Object.keys(now) as (keyof typeof now)[]) {
      haloStats[k] += now[k] - mine[k];
      mine[k] = now[k];
    }
  };

  // --- scene --------------------------------------------------------------
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 2, 0.02, 60);
  const ring = new THREE.Group();
  ring.rotation.order = 'ZYX'; // spin around the ring axis first, then roll the whole ring
  scene.add(ring);
  const w = cardWidth(n);
  const geo = cardGeometry(w, w * CARD_RATIO, 18);
  const ditherCell = { value: o.cell };
  const ditherRes = { value: new THREE.Vector2(1, 1) };

  const cardCanvases = covers.map(() => {
    const c = document.createElement('canvas');
    c.width = TEX_W;
    c.height = TEX_H;
    return c;
  });
  const textures = cardCanvases.map((c, i) => {
    paintCard(c, covers[i].title, null, accent);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.NoColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return tex;
  });
  const mats: THREE.ShaderMaterial[] = [];
  const meshes: THREE.Mesh[] = [];
  const a = slotAngle(n);
  for (let k = 0; k < n; k++) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uMap: { value: textures[slots[k]] }, uOpacity: { value: 0 }, uDitherCell: ditherCell, uDitherRes: ditherRes },
      side: THREE.DoubleSide,
      transparent: true,
    });
    const m = new THREE.Mesh(geo, mat);
    // slots run clockwise seen from inside, so slot s + 1 sits right of the front card
    const theta = -k * a;
    m.position.set(RADIUS * Math.sin(theta), 0, RADIUS * Math.cos(theta));
    m.rotation.y = theta;
    m.userData.slot = k; // left visible so compile() below builds the program; render() hides unpopped cards
    ring.add(m);
    meshes.push(m);
    mats.push(mat);
  }

  let disposed = false;
  const freeScene = () => {
    geo.dispose();
    mats.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
    syncStats();
    renderer.dispose();
    if (!lost) renderer.forceContextLoss();
    haloStats.contexts--;
  };

  // Compile now: a broken shader falls back to ProjectGrid instead of rendering nothing.
  try {
    renderer.compile(scene, camera);
    const gl = renderer.getContext();
    if (shaderFailed || gl.isContextLost()) throw new HaloInitError('shader compile failed');
  } catch (err) {
    freeScene();
    disposed = true;
    throw err instanceof HaloInitError ? err : new HaloInitError(String(err));
  }
  syncStats();

  // --- state ------------------------------------------------------------------
  let width = 0;
  let height = 0;
  let frame = framings(1, 1);
  let goal = nearestGoal(0, Math.max(0, Math.min(n - 1, o.initialSlot)), n);
  let yaw = goal;
  let clock = o.reduced ? T.end : 0;
  let running = false;
  let raf = 0;
  let lastFrame = 0;
  let shownFront = -1;

  const emitFront = () => {
    const s = frontSlot(goal, n);
    if (s !== shownFront) {
      shownFront = s;
      o.onFront?.(s);
    }
  };

  const resize = () => {
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    if (!cw || !ch) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, o.maxDpr));
    renderer.setSize(cw, ch, false);
    renderer.getDrawingBufferSize(ditherRes.value);
    width = cw;
    height = ch;
    camera.aspect = cw / ch;
    frame = framings(cw, ch);
    invalidate();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  const render = () => {
    if (!width || !height || disposed || lost) return;
    const t = clock;
    ring.rotation.y = -(yaw + (o.reduced ? 0 : introYaw(t)));
    const cam: Cam = cameraAt(t, frame.outside, frame.inside);
    ring.rotation.z = cam.roll;
    camera.fov = cam.vfov;
    camera.position.set(cam.px, cam.py, cam.pz);
    camera.lookAt(cam.tx, cam.ty, cam.tz);
    camera.updateProjectionMatrix();
    for (let k = 0; k < n; k++) {
      const p = cardShown(t, k, n);
      const m = meshes[k];
      m.visible = p > 0;
      if (!m.visible) continue;
      const pose = cardPose(p);
      m.scale.setScalar(pose.scale);
      m.rotation.z = pose.roll;
      m.position.y = pose.drop;
      mats[k].uniforms.uOpacity.value = pose.opacity;
    }
    renderer.render(scene, camera);
    syncStats();
  };

  let dragging = false;
  let loaded = false;
  const animating = () => !o.reduced && (clock < T.end || dragging || Math.abs(goal - yaw) > 1e-4);
  const tick = (now: number) => {
    raf = 0;
    if (disposed) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    if (!o.reduced) {
      if (loaded && running) clock = Math.min(T.end, clock + dt);
      yaw += (goal - yaw) * (dragging ? 0.5 : EASE);
      if (Math.abs(goal - yaw) <= 1e-4) yaw = goal;
    }
    render();
    if (running && animating()) raf = requestAnimationFrame(tick);
  };
  function invalidate() {
    if (disposed || raf) return;
    lastFrame = performance.now();
    raf = requestAnimationFrame(tick);
  }
  const setGoal = (g: number) => {
    goal = g;
    if (o.reduced) yaw = goal;
    emitFront();
    invalidate();
  };

  // --- input --------------------------------------------------------------------
  let downX = 0;
  let downY = 0;
  let downAt = 0;
  let lastX = 0;
  let lastT = 0;
  let vel = 0;
  const raycaster = new THREE.Raycaster();
  const pick = (e: PointerEvent): number => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return -1;
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(meshes.filter((m) => m.visible), false)[0];
    return hit ? (hit.object.userData.slot as number) : -1;
  };
  function onDown(e: PointerEvent) {
    if (e.button !== 0) return;
    dragging = true;
    downX = lastX = e.clientX;
    downY = e.clientY;
    downAt = lastT = performance.now();
    vel = 0;
    canvas.setPointerCapture?.(e.pointerId);
  }
  function onMove(e: PointerEvent) {
    if (!dragging) return;
    const now = performance.now();
    const d = ((e.clientX - lastX) / Math.max(320, width)) * DRAG;
    vel = d / Math.max(8, now - lastT);
    lastX = e.clientX;
    lastT = now;
    goal += d;
    if (o.reduced) yaw = goal;
    emitFront();
    invalidate();
  }
  function onUp(e: PointerEvent) {
    if (!dragging) return;
    dragging = false;
    if (canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (e.type === 'pointerup' && moved < CLICK_SLOP && performance.now() - downAt < CLICK_MS) {
      const s = pick(e);
      if (s >= 0 && s === frontSlot(goal, n)) {
        setGoal(snapYaw(goal, n));
        o.onOpenFront?.();
        return;
      }
      if (s >= 0) return setGoal(nearestGoal(goal, s, n));
    }
    setGoal(snapYaw(goal + vel * FLICK, n));
  }
  function onLost(e: Event) {
    e.preventDefault();
    lost = true;
    o.onLost?.();
  }
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('webglcontextlost', onLost);
  // --- covers ---------------------------------------------------------------
  const sourceOf: CoverSource[] = covers.map(() => 'title');
  const images: HTMLImageElement[] = [];
  let settled = 0;
  const markLoaded = () => {
    if (loaded || disposed) return;
    loaded = true;
    o.onLoaded?.();
    invalidate();
  };
  const settle = () => {
    settled++;
    if (settled === count) markLoaded();
    invalidate();
  };
  const load = (i: number, url: string, source: CoverSource, next?: () => void) => {
    if (!url) return next ? next() : settle();
    const img = new Image();
    images.push(img);
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      img.onload = img.onerror = null;
      if (disposed) return;
      paintCard(cardCanvases[i], covers[i].title, img, accent);
      textures[i].needsUpdate = true;
      sourceOf[i] = source;
      settle();
    };
    img.onerror = () => {
      img.onload = img.onerror = null;
      if (disposed) return;
      if (next) next();
      else settle();
    };
    img.src = url;
  };
  covers.forEach((cv, i) => {
    const tryFallback = cv.fallback && cv.fallback !== cv.image ? () => load(i, cv.fallback, 'fallback') : undefined;
    load(i, cv.image, cv.image === cv.fallback ? 'fallback' : 'image', tryFallback);
  });
  const loadTimer = setTimeout(markLoaded, LOAD_TIMEOUT_MS);

  emitFront();

  return {
    step(by: number) {
      const s = frontSlot(goal, n);
      setGoal(nearestGoal(goal, (((s + by) % n) + n) % n, n));
    },
    setRunning(on: boolean) {
      running = on;
      invalidate();
    },
    sources: () => [...sourceOf],
    goal: () => goal,
    dispose() {
      if (disposed) return;
      disposed = true;
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      clearTimeout(loadTimer);
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('webglcontextlost', onLost);
      for (const img of images) {
        img.onload = img.onerror = null;
        img.removeAttribute('src');
      }
      images.length = 0;
      freeScene();
      cardCanvases.forEach((c) => (c.width = c.height = 0));
    },
  };
}
