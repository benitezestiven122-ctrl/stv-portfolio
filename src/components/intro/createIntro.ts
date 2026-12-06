import {
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedMesh,
  Material,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Raycaster,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Locale, Quality } from '../../lib/shared';
import { KEYWORDS, keywordAtlas, keywordWords, nextInterruption } from '../../data/keywords';
import type { KeywordCandidate } from '../../data/keywords';
import { mulberry32 } from './station/rng';
import { consoleParts } from './station/consoleParts';
import { FLOOR, VIEW_EYE, generateStation, spanRect } from './station/station';
import type { MonitorSpec, Station } from './station/station';
import { CHANNEL_ID, createCrtMaterial } from './screens/crtMaterial';
import { glyphField } from './title/sdfGlyph';
import { carveLetter, FLICKER, TITLE_PALETTE } from './title/letters';
import type { LetterMesh } from './title/letters';

export type IntroOptions = {
  quality: Quality;
  logoSrc: string;
  word: string;
  font: string;
  /** Picks the language of the keywords shown on the monitors. Defaults to 'es'. */
  locale?: Locale;
  onReady: () => void;
  onLost?: () => void;
  /** Whether the intro may animate from the start. Defaults to true. */
  active?: boolean;
};

export type IntroHandle = { setActive(active: boolean): void; dispose(): void };

const CREAM = 0xe8dcc0;
const GRAY = 0x9a9a9a;
const DARK = 0x3a3a40;
const AMARANTO = 0x9f2b68;
const BLUE = 0x449dd1;
const FLOOR_Y = FLOOR;
/** Where the chair sits on screen at the end of the travelling (NDC y; -0.5 = 75 % down). */
const CHAIR_NDC_Y = -0.5;
/** Distance from the closing-shot eye to the title plane. */
const TITLE_DIST = 9;
/** Pointer follow after the travelling, at full amplitude: look-point and eye shifts (world units). */
const FOLLOW_LOOK_X = 20 * 0.087;
const FOLLOW_LOOK_Y = 20 * 0.044;
const FOLLOW_POS_X = 0.9;
/** How far that moves the title plane sideways / vertically in view (look point is 20 units out). */
const FOLLOW_TITLE_SHIFT_X = FOLLOW_POS_X + ((FOLLOW_LOOK_X - FOLLOW_POS_X) / 20) * TITLE_DIST;
const FOLLOW_TITLE_SHIFT_Y = (FOLLOW_LOOK_Y / 20) * TITLE_DIST;
const SHOT_SECONDS = 3.5;
const BG = '#160a1a';

const CHANNEL_BY_NAME = CHANNEL_ID as Record<string, number>;

const inOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

type Item = { p: [number, number, number]; s: [number, number, number]; rotY: number; rotX: number; color: number };

/** Collects boxes or cylinders and bakes them into one InstancedMesh. */
class Batch {
  items: Item[] = [];
  /** Adds a part at a local offset from a base position, rotated by the base yaw (then tilted by rotX about its own x). */
  add(base: [number, number, number], rotY: number, o: [number, number, number], s: [number, number, number], color: number, rotX = 0) {
    const c = Math.cos(rotY);
    const sn = Math.sin(rotY);
    this.items.push({
      p: [base[0] + o[0] * c + o[2] * sn, base[1] + o[1], base[2] - o[0] * sn + o[2] * c],
      s,
      rotY,
      rotX,
      color,
    });
  }
  build(geometry: BufferGeometry, material: Material): InstancedMesh | null {
    if (!this.items.length) return null;
    const mesh = new InstancedMesh(geometry, material, this.items.length);
    const dummy = new Object3D();
    const col = new Color();
    this.items.forEach((it, i) => {
      dummy.position.set(...it.p);
      dummy.rotation.set(it.rotX, it.rotY, 0, 'YXZ');
      dummy.scale.set(...it.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, col.setHex(it.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return mesh;
  }
}

function caseDepth(m: MonitorSpec): number {
  switch (m.style) {
    case 'tube': return m.size[0] * 0.75;
    case 'pc': return 0.45;
    case 'arm': return 0.3;
    default: return 0.6;
  }
}

function caseColor(m: MonitorSpec): number {
  return m.style === 'pc' ? GRAY : m.style === 'arm' ? DARK : CREAM;
}

/**
 * Tilt (rotation about local X) that turns a screen down toward the focus (the chair), so the
 * amphitheatre visibly converges on it. The aquarium stands upright on the floor.
 */
function tiltOf(m: MonitorSpec, focus: [number, number, number]): number {
  if (m.id === 'aquarium') return 0;
  const horiz = Math.hypot(m.position[0] - focus[0], m.position[2] - focus[2]);
  return Math.atan2(m.position[1] - focus[1], horiz) * 0.55;
}

/** Sets a dummy to a monitor's pose (yaw toward the chair, then tilt down toward it). */
function poseMonitor(dummy: Object3D, m: MonitorSpec, focus: [number, number, number]) {
  dummy.position.set(...m.position);
  dummy.rotation.set(tiltOf(m, focus), m.rotationY, 0, 'YXZ');
}

const CABLE_COLORS = [0x2a2a32, 0x55555f, 0x7a7680, 0x3c3a44, 0x8c8678, 0x2a2a32];

function buildCables(station: Station): Mesh | null {
  const parts: BufferGeometry[] = [];
  station.cables.forEach((pts, i) => {
    if (pts.length < 2) return;
    const curve = new CatmullRomCurve3(pts.map((p) => new Vector3(p[0], p[1], p[2])));
    // Thick enough to read from the closing shot, with some fat trunks among the thin leads.
    const radius = i % 5 === 0 ? 0.13 : i % 3 === 0 ? 0.09 : 0.06;
    const geo = new TubeGeometry(curve, Math.max(12, pts.length * 3), radius, 6, false);
    const hex = i % 7 === 0 ? AMARANTO : i % 9 === 4 ? BLUE : CABLE_COLORS[i % CABLE_COLORS.length];
    const c = new Color(hex);
    const n = geo.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      colors[k * 3] = c.r;
      colors[k * 3 + 1] = c.g;
      colors[k * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new BufferAttribute(colors, 3));
    parts.push(geo);
  });
  if (!parts.length) return null;
  const merged = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  if (!merged) return null;
  return new Mesh(merged, new MeshLambertMaterial({ vertexColors: true }));
}

/** Plane with per-instance channel and seed attributes, scaled per screen. */
type KwSlot = { attr: InstancedBufferAttribute; i: number };

function screenMesh(
  specs: MonitorSpec[],
  material: ShaderMaterial,
  focus: [number, number, number],
  slots?: Map<string, KwSlot>,
): InstancedMesh {
  const geo = new PlaneGeometry(1, 1);
  const channel = new Float32Array(specs.length);
  const seed = new Float32Array(specs.length);
  specs.forEach((m, i) => {
    channel[i] = CHANNEL_BY_NAME[m.channel] ?? 0;
    seed[i] = (i * 0.6180339) % 1;
  });
  geo.setAttribute('aChannel', new InstancedBufferAttribute(channel, 1));
  geo.setAttribute('aSeed', new InstancedBufferAttribute(seed, 1));
  // Keyword glitch per screen: word index (-1 none), start and end time.
  const kw = new InstancedBufferAttribute(new Float32Array(specs.length * 3).fill(-1), 3);
  geo.setAttribute('aKw', kw);
  specs.forEach((m, i) => slots?.set(m.id, { attr: kw, i }));
  const mesh = new InstancedMesh(geo, material, specs.length);
  const dummy = new Object3D();
  specs.forEach((m, i) => {
    poseMonitor(dummy, m, focus);
    dummy.translateZ(caseDepth(m) / 2 + 0.02);
    dummy.scale.set(m.size[0], m.size[1], 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

function loadTexture(src: string): Promise<Texture | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 3000);
    new TextureLoader().load(
      src,
      (t) => {
        clearTimeout(timer);
        t.colorSpace = SRGBColorSpace;
        resolve(t);
      },
      undefined,
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

/**
 * Final grade, ported from GRADE_FRAGMENT in docs/reference/heatwave.tsx (siren dropped): a hair of
 * chromatic offset, vignette and a light film grain (0.035). It runs after OutputPass, in display
 * (sRGB) space, so the grain is not amplified in the darks. Static and the CRT look live only inside
 * the screens (crtMaterial), never over the whole frame.
 */
function createGradeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { tDiffuse: { value: null as Texture | null }, uTime: { value: 0 }, uResolution: { value: new Vector2(1, 1) } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uTime;
      uniform vec2 uResolution;
      varying vec2 vUv;
      // Hash on wrapped pixel coordinates (< ~600), so operands stay small and the grain stays fine-grained.
      float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      void main() {
        vec2 off = (vUv - 0.5) * 0.0018;
        vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
        col = pow(max(col, 0.0), vec3(0.96)) * 1.04;
        float v = 1.0 - smoothstep(0.35, 1.3, length((vUv - 0.5) * vec2(1.2, 1.0)) * 1.25);
        col *= mix(0.7, 1.0, v);
        col += (hash(mod(vUv * uResolution, 512.0) + fract(uTime * 7.0) * 91.0) - 0.5) * 0.035;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export async function createIntro(canvas: HTMLCanvasElement, opts: IntroOptions): Promise<IntroHandle> {
  const { quality } = opts;
  const reduced = quality === 'reduced';
  const station = generateStation(7, quality);

  const renderer = new WebGLRenderer({ canvas, antialias: quality === 'high', preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  const basePixelRatio = quality === 'high' ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;
  let renderScale = 1;
  renderer.setPixelRatio(basePixelRatio);
  const scene = new Scene();
  scene.background = new Color(BG);
  scene.fog = new FogExp2(BG, 0.012);
  const camera = new PerspectiveCamera(45, 1, 0.1, 200);

  const letterFields: Texture[] = [];
  let logoTexture: Texture | null = null;
  let composer: EffectComposer | null = null;
  let disposed = false;
  let active = opts.active ?? true;
  let running = false;
  // Assigned during construction; a no-op until then so dispose() can reference it safely.
  let syncLoop: () => void = () => {};
  const crtMaterials: ShaderMaterial[] = [];
  let kwTexture: Texture | null = null;
  let debugHook: object | null = null;
  // Resolves the debug 'done' promise; dispose() settles it so nothing waits forever.
  let settleDone: () => void = () => {};

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    renderer.setAnimationLoop(null);
    canvas.removeEventListener('webglcontextlost', onLost);
    window.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerdown', onDown);
    document.removeEventListener('visibilitychange', syncLoop);
    resizeObserver?.disconnect();
    scene.traverse((o) => {
      const m = o as Mesh;
      // InstancedMesh owns instance buffers that geometry.dispose() does not free.
      if ((o as InstancedMesh).isInstancedMesh) (o as InstancedMesh).dispose();
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as Material | Material[] | undefined;
      if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => x.dispose());
    });
    letterFields.forEach((t) => t.dispose());
    logoTexture?.dispose();
    kwTexture?.dispose();
    composer?.passes.forEach((p) => {
      if (p instanceof UnrealBloomPass) p.materialHighPassFilter?.dispose();
      (p as { dispose?: () => void }).dispose?.();
    });
    composer?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    const w = window as unknown as { __intro?: object };
    if (debugHook && w.__intro === debugHook) delete w.__intro;
    debugHook = null;
    settleDone();
  };

  const onLost = (e: Event) => {
    e.preventDefault();
    dispose();
    opts.onLost?.();
  };
  canvas.addEventListener('webglcontextlost', onLost);

  let resizeObserver: ResizeObserver | null = null;
  const pointer = new Vector2();
  const smooth = new Vector2();
  const onMove = (e: PointerEvent) => {
    pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
  };
  const letters: { mesh: LetterMesh; baseY: number; click: number }[] = [];
  const raycaster = new Raycaster();
  let clock = 0;
  const onDown = (e: PointerEvent) => {
    if (reduced || !letters.length) return;
    const r = canvas.getBoundingClientRect();
    raycaster.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hit = raycaster.intersectObjects(letters.map((l) => l.mesh), false)[0];
    if (!hit) return;
    const l = letters.find((x) => x.mesh === hit.object);
    if (l && (l.click < 0 || clock - l.click > 0.9)) l.click = clock;
  };

  try {
    // Lights
    scene.add(new HemisphereLight(0x78c0e0, 0x160a1a, 2.2));
    scene.add(new AmbientLight(0xffffff, 0.35));
    const sun = new DirectionalLight(0xffd9b0, 2);
    sun.position.set(-6, 14, -10);
    scene.add(sun);
    const aq = station.aquarium;
    const blue = new PointLight(0x449dd1, 900, 60);
    blue.position.set(aq.position[0], aq.position[1], aq.position[2] - 6);
    scene.add(blue);
    // A cool pool of light on the chair, so the small chair reads against the machinery.
    const chairLight = new PointLight(0xbfe3f5, 14, 7, 1.6);
    chairLight.position.set(station.chair.position[0], station.chair.position[1] + 3.2, station.chair.position[2] - 1.2);
    scene.add(chairLight);

    // Floor
    const floor = new Mesh(new PlaneGeometry(160, 160), new MeshLambertMaterial({ color: 0x20122a }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = FLOOR_Y;
    scene.add(floor);

    // Cases, stands and arms
    const unitBox = new BoxGeometry(1, 1, 1);
    const unitCyl = new CylinderGeometry(1, 1, 1, 10);
    const lambert = new MeshLambertMaterial({ color: 0xffffff });
    const boxes = new Batch();
    const cyls = new Batch();
    const keys = new Batch();
    const faders = new Batch();
    const knobs = new Batch();
    const leds = new Batch();
    const all: MonitorSpec[] = [aq, ...station.monitors];
    const roundedGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.05);
    const byStyle = new Map<string, MonitorSpec[]>();
    for (const m of all) byStyle.set(m.style, [...(byStyle.get(m.style) ?? []), m]);
    byStyle.forEach((list, style) => {
      const mesh = new InstancedMesh(roundedGeo, lambert, list.length);
      const dummy = new Object3D();
      const col = new Color();
      list.forEach((m, i) => {
        poseMonitor(dummy, m, station.focus);
        const bezel = m === aq ? 0.7 : 0.3;
        dummy.scale.set(m.size[0] + bezel, m.size[1] + bezel, caseDepth(m));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.setColorAt(i, col.setHex(caseColor(m)));
        const h = m.size[1];
        if (m === aq) {
          // The aquarium stands on the floor: a plinth under it.
          boxes.add(m.position, m.rotationY, [0, -(h / 2 + 0.2), 0], [m.size[0] + 0.9, 0.4, caseDepth(m) + 0.4], DARK);
        } else if (style === 'pc' || style === 'double') {
          boxes.add(m.position, m.rotationY, [0, -(h / 2 + 0.45), -0.1], [0.3, 0.6, 0.3], DARK);
        } else if (style === 'arm') {
          boxes.add(m.position, m.rotationY, [0, 0, -0.5], [0.25, 0.25, 0.8], DARK);
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.frustumCulled = false;
      scene.add(mesh);
    });

    // The chair: tiny, alone, facing the machinery (+z). Office chair on a 5-star base.
    {
      const [cx, cy, cz] = station.chair.position;
      const ch = station.chair.height;
      const seat = AMARANTO;
      for (let k = 0; k < 5; k++) boxes.add([cx, cy + 0.04, cz], (k / 5) * Math.PI * 2, [0, 0, 0.17 * ch], [0.05 * ch, 0.05 * ch, 0.34 * ch], DARK);
      cyls.add([cx, cy, cz], 0, [0, 0.24 * ch, 0], [0.035 * ch, 0.36 * ch, 0.035 * ch], GRAY);
      boxes.add([cx, cy, cz], 0, [0, 0.46 * ch, 0], [0.5 * ch, 0.09 * ch, 0.46 * ch], seat);
      boxes.add([cx, cy, cz], 0, [0, 0.74 * ch, -0.24 * ch], [0.46 * ch, 0.5 * ch, 0.07 * ch], seat);
      boxes.add([cx, cy, cz], 0, [0, 0.56 * ch, -0.22 * ch], [0.06 * ch, 0.22 * ch, 0.05 * ch], DARK);
      for (const side of [-1, 1]) boxes.add([cx, cy, cz], 0, [side * 0.27 * ch, 0.6 * ch, 0], [0.05 * ch, 0.05 * ch, 0.34 * ch], DARK);
    }

    // Consoles
    for (const c of station.consoles) {
      const base = c.position;
      const r = c.rotationY;
      const parts = consoleParts(c, quality);
      for (const p of parts.body) boxes.add(base, r, p.o, p.s, p.color, p.rotX);
      for (const p of parts.keys) keys.add(base, r, p.o, p.s, p.color, p.rotX);
      for (const p of parts.faders) faders.add(base, r, p.o, p.s, p.color, p.rotX);
      for (const p of parts.knobs) knobs.add(base, r, p.o, p.s, p.color, p.rotX);
      for (const p of parts.leds) leds.add(base, r, p.o, p.s, p.color, p.rotX);
      for (let k = 0; k < c.antennas; k++) {
        const x = k % 2 ? c.width / 2 - 0.25 : -c.width / 2 + 0.25;
        cyls.add(base, r, [x, 0.9, -0.7], [0.03, 2, 0.03], 0x222226);
      }
    }
    // Console controls: one InstancedMesh per part type. Keys and fader caps share a rounded cap, knobs a
    // tapered cylinder; LEDs are unlit so they read as lights (and bloom on high).
    const capGeo = new RoundedBoxGeometry(1, 1, 1, 1, 0.2);
    const knobGeo = new CylinderGeometry(0.75, 1, 1, 12);
    const ledMat = new MeshBasicMaterial({ color: 0xffffff });
    for (const [batch, geo, mat] of [[keys, capGeo, lambert], [faders, capGeo, lambert], [knobs, knobGeo, lambert], [leds, unitBox, ledMat]] as const) {
      const mesh = batch.build(geo, mat);
      if (mesh) { mesh.frustumCulled = false; scene.add(mesh); }
    }
    // Unused when a tier has no part of a type: dispose() only reaches what is in the scene.
    if (!leds.items.length) ledMat.dispose();
    if (!keys.items.length && !faders.items.length) capGeo.dispose();
    if (!knobs.items.length) knobGeo.dispose();
    const boxMesh = boxes.build(unitBox, lambert);
    const cylMesh = cyls.build(unitCyl, lambert);
    if (boxMesh) { boxMesh.frustumCulled = false; scene.add(boxMesh); }
    if (cylMesh) { cylMesh.frustumCulled = false; scene.add(cylMesh); }

    // Cables
    const cables = buildCables(station);
    if (cables) scene.add(cables);

    try { await Promise.all([document.fonts.load(`400 84px ${opts.font}`), document.fonts.load(`600 84px ${opts.font}`)]); } catch { /* font optional */ }
    if (disposed) throw new Error('disposed');
    // Keywords on the monitors: off under reduced motion.
    const atlas = reduced ? null : keywordAtlas(keywordWords(opts.locale ?? 'es'), opts.font);
    kwTexture = atlas?.texture ?? null;
    const kwUniforms = atlas ? { texture: atlas.texture, rects: atlas.rects } : undefined;
    const kwSlots = new Map<string, KwSlot>();
    // Screens: loose monitors share one material, each span group gets its own, aquarium its own.
    const loose = station.monitors.filter((m) => m.spanGroup === undefined);
    const groups = new Map<number, MonitorSpec[]>();
    for (const m of station.monitors) {
      if (m.spanGroup === undefined) continue;
      groups.set(m.spanGroup, [...(groups.get(m.spanGroup) ?? []), m]);
    }
    if (loose.length) {
      const mat = createCrtMaterial(kwUniforms);
      crtMaterials.push(mat);
      scene.add(screenMesh(loose, mat, station.focus, kwSlots));
    }
    groups.forEach((list) => {
      const mat = createCrtMaterial(kwUniforms);
      const rect = spanRect(list);
      let sx = 0, sz = 0;
      for (const m of list) { sx += Math.sin(m.rotationY); sz += Math.cos(m.rotationY); }
      const a = Math.atan2(sx, sz);
      mat.uniforms.uSpanRect.value.set(rect.min[0], rect.min[1], rect.max[0], rect.max[1]);
      mat.uniforms.uSpanAxis.value.set(Math.cos(a), -Math.sin(a));
      mat.uniforms.uSpanUv.value = 1;
      crtMaterials.push(mat);
      scene.add(screenMesh(list.map((m) => ({ ...m, channel: 'span' as const })), mat, station.focus, kwSlots));
    });
    const aqMat = createCrtMaterial(kwUniforms);
    aqMat.uniforms.uChannel.value = CHANNEL_ID.span;
    crtMaterials.push(aqMat);
    scene.add(screenMesh([{ ...aq, channel: 'span' }], aqMat, station.focus));

    // Title: STV logo above "MOTIONS", in one group laid out in its own units and scaled per view.
    const title = new Group();
    const shine = { value: -1 };
    let logo: Mesh | null = null;
    const loaded = await Promise.all([
      loadTexture(opts.logoSrc),
      (async () => {
        try { await document.fonts.load(`400 220px ${opts.font}`); } catch { /* font optional */ }
      })(),
    ]);
    if (disposed) throw new Error('disposed');
    logoTexture = loaded[0];
    let wordWidth = 0;
    let wordHeight = 0;
    try {
      const fields = [...opts.word].map((ch) => glyphField(ch, opts.font, 3));
      const gap = 0.15;
      wordWidth = fields.reduce((s, f) => s + f.width, 0) + gap * (fields.length - 1);
      wordHeight = Math.max(0, ...fields.map((f) => f.height));
      let x = -wordWidth / 2;
      fields.forEach((f) => {
        letterFields.push(f.texture);
        // Deeper extrusion, wider bevel and thicker strokes than the heatwave original, for relief over the monitors.
        const mesh = carveLetter(f, 1.0, 0.13, TITLE_PALETTE, shine, 0.1, 0.12, quality === 'high' ? 1 : 0);
        mesh.position.set(x + f.width / 2, 0, 0);
        title.add(mesh);
        letters.push({ mesh, baseY: 0, click: -1 });
        x += f.width + gap;
      });
    } catch {
      // No 2D canvas or bad font: the scene still works without the word.
    }
    if (!wordWidth) {
      wordWidth = 12;
      wordHeight = 3;
    }
    // Top of the block (logo or word) in title units; the word's bottom is at -wordHeight/2.
    let blockTop = wordHeight / 2;
    if (logoTexture) {
      const img = logoTexture.image as { width: number; height: number };
      // The logo spans 2/3 of the word (spec: at least 60 % of "MOTIONS").
      const lw = wordWidth * 0.66;
      const lh = lw * (img.height / img.width);
      logo = new Mesh(
        new PlaneGeometry(lw, lh),
        new MeshBasicMaterial({ map: logoTexture, transparent: true, fog: false, depthWrite: false }),
      );
      const logoGap = wordHeight * 0.05;
      logo.position.set(0, wordHeight / 2 + logoGap + lh / 2, 0);
      title.add(logo);
      blockTop = wordHeight / 2 + logoGap + lh;
    }
    const blockBottom = -wordHeight / 2;
    scene.add(title);

    // Post: render, (bloom on high), output to sRGB, then the light grade on display colours.
    composer = new EffectComposer(renderer);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.addPass(new RenderPass(scene, camera));
    if (quality === 'high') composer.addPass(new UnrealBloomPass(new Vector2(256, 256), 0.5, 0.6, 0.85));
    composer.addPass(new OutputPass());
    const gradeMaterial = createGradeMaterial();
    composer.addPass(new ShaderPass(gradeMaterial));

    // Camera: travelling from the chair, back and up, to the closing shot computed per aspect in layout().
    const chairCentre = new Vector3(station.chair.position[0], station.chair.position[1] + station.chair.height * 0.5, station.chair.position[2]);
    const startPos = new Vector3(0, chairCentre.y + 0.9, -0.9);
    const endPos = new Vector3(...VIEW_EYE);
    const startLook = new Vector3(aq.position[0], aq.position[1], aq.position[2]);
    const endLook = new Vector3(0, 5, 12);
    const endCam = new PerspectiveCamera();
    const pos = new Vector3();
    const look = new Vector3();
    let camT = reduced ? SHOT_SECONDS : 0;
    let uTime = 0;
    const litEnd = 1.2 + Math.max(0, letters.length - 1) * 0.25 + 0.8;
    const lit = (i: number) => {
      if (reduced) return 1;
      const p = clamp((uTime - (1.2 + i * 0.25)) / 0.8, 0, 1);
      return p >= 1 ? 1 : FLICKER[Math.floor(p * FLICKER.length)];
    };
    let resolveDone: () => void = () => {};
    const done = new Promise<void>((r) => (resolveDone = r));
    let isDone = false;
    settleDone = resolveDone;
    let followX = 1;
    let followY = 1;

    // Keyword interruptions: a few screens glitch and show a word every 3-6 s. Never under reduced motion.
    const kwRng = mulberry32(31);
    const kwPool: KeywordCandidate[] = station.monitors.map((m) => ({ id: m.id, group: m.spanGroup }));
    let kwNext = reduced ? null : nextInterruption(kwRng, 0, kwPool, KEYWORDS.length);
    const kwStep = () => {
      if (!kwNext || uTime < kwNext.start) return;
      const hit = kwNext;
      for (const id of hit.monitorIds) {
        const s = kwSlots.get(id);
        if (!s) continue;
        s.attr.setXYZ(s.i, hit.word, hit.start, hit.until);
        s.attr.needsUpdate = true;
      }
      kwNext = nextInterruption(kwRng, hit.start, kwPool, KEYWORDS.length);
    };

    const frame = (dt: number) => {
      clock += dt;
      if (!reduced) {
        uTime += dt;
        camT = Math.min(SHOT_SECONDS, camT + dt);
      }
      const k = inOutCubic(camT / SHOT_SECONDS);
      pos.lerpVectors(startPos, endPos, k);
      look.lerpVectors(startLook, endLook, k);
      if (!reduced && camT >= SHOT_SECONDS) {
        smooth.lerp(pointer, 1 - Math.pow(0.9, dt * 60));
        look.x -= smooth.x * FOLLOW_LOOK_X * followX;
        look.y -= smooth.y * FOLLOW_LOOK_Y * followY;
        pos.x -= smooth.x * FOLLOW_POS_X * followX;
      }
      camera.position.copy(pos);
      camera.lookAt(look);
      camera.updateMatrixWorld();
      for (const m of crtMaterials) m.uniforms.uTime.value = uTime;
      kwStep();
      gradeMaterial.uniforms.uTime.value = reduced ? 0 : uTime % 100;
      shine.value = -0.5 + ((uTime * 0.12) % 2.2);
      letters.forEach((l, i) => {
        const u = l.mesh.material.uniforms;
        const v = lit(i);
        u.uLit.value = v;
        u.uGlow.value = 0.6 * v;
        if (l.click >= 0) {
          const p = (clock - l.click) / 0.9;
          if (p >= 1) {
            l.click = -1;
            l.mesh.position.y = l.baseY;
            l.mesh.rotation.y = 0;
          } else {
            l.mesh.position.y = l.baseY + Math.sin(Math.PI * p) * 1.5;
            l.mesh.rotation.y = Math.PI * 2 * inOutCubic(p);
          }
        }
      });
      composer!.render();
      if (!isDone && (reduced || (camT >= SHOT_SECONDS && uTime >= litEnd))) {
        isDone = true;
        resolveDone();
      }
    };

    /**
     * Closing shot and title layout for the current aspect (after layout() in heatwave.tsx):
     * the chair sits at CHAIR_NDC_Y (lower third); the title is scaled to the view width, one row,
     * smaller on tall screens, and pinned near the top of the frame on a plane facing the camera.
     */
    const layout = (aspect: number) => {
      const tall = aspect < 0.9;
      camera.fov = tall ? 62 : aspect < 1.3 ? 52 : 45;
      const tanHalf = Math.tan(MathUtils.degToRad(camera.fov / 2));
      const toChair = Math.atan2(chairCentre.y - endPos.y, chairCentre.z - endPos.z);
      const pitch = toChair - Math.atan(CHAIR_NDC_Y * tanHalf);
      endLook.set(endPos.x, endPos.y + Math.sin(pitch) * 20, endPos.z + Math.cos(pitch) * 20);

      endCam.position.copy(endPos);
      endCam.lookAt(endLook);
      const halfH = tanHalf * TITLE_DIST;
      const halfW = halfH * aspect;
      const blockH = blockTop - blockBottom;
      // Width share of the frame for the word, and the most of the frame height the block may take.
      const widthShare = tall ? 0.86 : aspect < 1.3 ? 0.6 : 0.36;
      const heightShare = tall ? 0.34 : 0.3;
      const scale = Math.min((widthShare * 2 * halfW) / wordWidth, (heightShare * 2 * halfH) / blockH);
      title.scale.setScalar(scale);
      // Pointer follow may not push the title out of frame: scale its amplitude to the side and top
      // margins left around the block (tall screens keep only a small parallax).
      const marginX = halfW - (scale * wordWidth) / 2;
      followX = clamp((0.85 * marginX) / FOLLOW_TITLE_SHIFT_X, 0, 1);
      followY = clamp((0.85 * 0.16 * halfH) / FOLLOW_TITLE_SHIFT_Y, 0, 1);
      // Block top just under the navbar (8 % of the height from the top edge).
      const topY = (1 - 2 * 0.08) * halfH;
      const yCam = topY - blockTop * scale;
      title.quaternion.copy(endCam.quaternion);
      title.position
        .set(0, yCam, -TITLE_DIST)
        .applyQuaternion(endCam.quaternion)
        .add(endPos);
    };

    const resize = () => {
      const w = Math.max(1, canvas.clientWidth);
      const h = Math.max(1, canvas.clientHeight);
      renderer.setPixelRatio(basePixelRatio * renderScale);
      renderer.setSize(w, h, false);
      composer!.setPixelRatio(basePixelRatio * renderScale);
      composer!.setSize(w, h);
      gradeMaterial.uniforms.uResolution.value.set(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
      camera.aspect = w / h;
      layout(camera.aspect);
      camera.updateProjectionMatrix();
      if (reduced && !disposed) frame(0);
    };
    resize();
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);

    let last = performance.now();
    let slow = 0.016;
    let sinceScale = 0;
    const tick = (now: number) => {
      const raw = (now - last) / 1000;
      const dt = Math.min(0.05, raw);
      last = now;
      // Adaptive resolution: when frames are slow (fill-rate bound), shrink the drawing buffer down to 40%.
      slow = slow * 0.7 + Math.min(raw, 0.5) * 0.3;
      if (++sinceScale > 5 && slow > 0.04 && renderScale > 0.4) {
        renderScale = Math.max(0.4, renderScale * 0.7);
        sinceScale = 0;
        slow = 0.016;
        resize();
      }
      frame(dt);
    };
    function startLoop() {
      if (running || reduced || disposed) return;
      running = true;
      last = performance.now();
      renderer.setAnimationLoop(tick);
    }
    function stopLoop() {
      if (!running) return;
      running = false;
      renderer.setAnimationLoop(null);
    }
    function sync() {
      if (active && !document.hidden) startLoop();
      else stopLoop();
    }
    syncLoop = sync;
    document.addEventListener('visibilitychange', syncLoop);

    if (!reduced) {
      window.addEventListener('pointermove', onMove, { passive: true });
      canvas.addEventListener('pointerdown', onDown);
    }

    // Debug hook for e2e and manual checks. DEV only, or on demand with ?introDebug (the e2e suite
    // runs against the production preview); never exposed otherwise.
    if (import.meta.env.DEV || new URLSearchParams(window.location.search).has('introDebug')) {
      const v = new Vector3();
      const toCss = (p: Vector3) => ({
        x: ((p.x + 1) / 2) * canvas.clientWidth,
        y: ((1 - p.y) / 2) * canvas.clientHeight,
      });
      /** Projected pixel bbox (canvas CSS px) of the meshes' local bounding boxes. */
      const bounds = (meshes: Mesh[]) => {
        if (!meshes.length) return null;
        title.updateMatrixWorld(true);
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const m of meshes) {
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          const b = m.geometry.boundingBox!;
          for (let i = 0; i < 8; i++) {
            v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z)
              .applyMatrix4(m.matrixWorld)
              .project(camera);
            const c = toCss(v);
            x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y); x1 = Math.max(x1, c.x); y1 = Math.max(y1, c.y);
          }
        }
        return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      };
      const cableCurves = station.cables.map((pts) => new CatmullRomCurve3(pts.map((p) => new Vector3(p[0], p[1], p[2]))));
      const inFrame = (p: Vector3) => Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 && p.z > -1 && p.z < 1;
      debugHook = {
        quality,
        done,
        isDone: () => isDone,
        /** Jumps to the end of the travelling with every letter lit. */
        skip() {
          camT = SHOT_SECONDS;
          uTime = Math.max(uTime, litEnd);
        },
        titleBounds: () => ({ logo: bounds(logo ? [logo] : []), title: bounds(letters.map((l) => l.mesh)) }),
        chairOnScreen: () => {
          v.copy(chairCentre).project(camera);
          return { visible: inFrame(v), ...toCss(v) };
        },
        /**
         * Cables that visibly cross the frame: sampled along the curve, at least 2 samples in frame
         * and at least 40 CSS px of on-screen length inside the frame.
         */
        cablesInView: () =>
          cableCurves.filter((curve) => {
            let inside = 0;
            let length = 0;
            let prev: { x: number; y: number } | null = null;
            for (let i = 0; i <= 48; i++) {
              curve.getPoint(i / 48, v).project(camera);
              if (!inFrame(v)) { prev = null; continue; }
              const c = toCss(v);
              inside++;
              if (prev) length += Math.hypot(c.x - prev.x, c.y - prev.y);
              prev = c;
            }
            return inside >= 2 && length >= 40;
          }).length,
        follow: () => ({ x: smooth.x, y: smooth.y }),
        /** Test hook: shows keyword `word` steadily on the first `count` loose screens (no scheduler, no glitch edges). */
        forceKeyword(word: number, count = 4) {
          const ids = station.monitors.filter((m) => m.spanGroup === undefined).slice(0, count).map((m) => m.id);
          for (const id of ids) {
            const s = kwSlots.get(id);
            if (!s) continue;
            s.attr.setXYZ(s.i, word, uTime - 1, uTime + 600);
            s.attr.needsUpdate = true;
          }
          // Projected CSS-px bbox of the central text zone of each screen (same pose as screenMesh), for pixel checks.
          camera.updateMatrixWorld(true);
          const pose = new Object3D();
          const rects = station.monitors
            .filter((m) => ids.includes(m.id))
            .map((m) => {
              poseMonitor(pose, m, station.focus);
              pose.translateZ(caseDepth(m) / 2 + 0.02);
              pose.scale.set(m.size[0], m.size[1], 1);
              pose.updateMatrixWorld(true);
              const pts = [[-0.3, -0.12], [0.3, -0.12], [0.3, 0.12], [-0.3, 0.12]].map(([a, b]) =>
                toCss(pose.localToWorld(v.set(a, b, 0)).project(camera)),
              );
              const xs = pts.map((p) => p.x);
              const ys = pts.map((p) => p.y);
              return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
            });
          return { count: ids.length, rects };
        },
      };
      (window as unknown as { __intro?: object }).__intro = debugHook;
    }

    frame(0);
    sync();
    canvas.dataset.ready = 'true';
    opts.onReady();
  } catch (err) {
    dispose();
    throw err;
  }

  return {
    setActive(a: boolean) {
      active = a;
      syncLoop();
    },
    dispose,
  };
}

