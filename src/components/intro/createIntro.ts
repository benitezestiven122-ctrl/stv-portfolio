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
import type { Quality } from '../../lib/shared';
import { generateStation, spanRect } from './station/station';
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
const FLOOR_Y = -0.8;
const SHOT_SECONDS = 3.5;
const BG = '#160a1a';

const CHANNEL_BY_NAME = CHANNEL_ID as Record<string, number>;

const inOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

type Item = { p: [number, number, number]; s: [number, number, number]; rotY: number; color: number };

/** Collects boxes or cylinders and bakes them into one InstancedMesh. */
class Batch {
  items: Item[] = [];
  /** Adds a part at a local offset from a base position, rotated by the base yaw. */
  add(base: [number, number, number], rotY: number, o: [number, number, number], s: [number, number, number], color: number) {
    const c = Math.cos(rotY);
    const sn = Math.sin(rotY);
    this.items.push({
      p: [base[0] + o[0] * c + o[2] * sn, base[1] + o[1], base[2] - o[0] * sn + o[2] * c],
      s,
      rotY,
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
      dummy.rotation.set(0, it.rotY, 0);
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

function buildCables(station: Station): Mesh | null {
  const parts: BufferGeometry[] = [];
  station.cables.forEach((pts, i) => {
    if (pts.length < 2) return;
    const curve = new CatmullRomCurve3(pts.map((p) => new Vector3(p[0], p[1], p[2])));
    const geo = new TubeGeometry(curve, Math.max(8, pts.length * 2), 0.04, 5, false);
    const hex = i % 9 === 0 ? AMARANTO : i % 11 === 0 ? BLUE : i % 4 === 0 ? 0x55555c : 0x121216;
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
function screenMesh(specs: MonitorSpec[], material: ShaderMaterial): InstancedMesh {
  const geo = new PlaneGeometry(1, 1);
  const channel = new Float32Array(specs.length);
  const seed = new Float32Array(specs.length);
  specs.forEach((m, i) => {
    channel[i] = CHANNEL_BY_NAME[m.channel] ?? 0;
    seed[i] = (i * 0.6180339) % 1;
  });
  geo.setAttribute('aChannel', new InstancedBufferAttribute(channel, 1));
  geo.setAttribute('aSeed', new InstancedBufferAttribute(seed, 1));
  const mesh = new InstancedMesh(geo, material, specs.length);
  const dummy = new Object3D();
  specs.forEach((m, i) => {
    const d = caseDepth(m);
    const c = Math.cos(m.rotationY);
    const s = Math.sin(m.rotationY);
    const z = d / 2 + 0.02;
    dummy.position.set(m.position[0] + z * s, m.position[1], m.position[2] + z * c);
    dummy.rotation.set(0, m.rotationY, 0);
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

const POST_SHADER = {
  uniforms: { tDiffuse: { value: null as Texture | null }, uTime: { value: 0 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453); }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float v = smoothstep(0.95, 0.3, length(vUv - 0.5));
      c.rgb *= mix(0.55, 1.0, v);
      c.rgb += (hash(vUv * 1000.0) - 0.5) * 0.045;
      gl_FragColor = c;
    }
  `,
};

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
    composer?.passes.forEach((p) => (p as { dispose?: () => void }).dispose?.());
    composer?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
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
    const all: MonitorSpec[] = [aq, ...station.monitors];
    const roundedGeo = new RoundedBoxGeometry(1, 1, 1, 2, 0.05);
    const byStyle = new Map<string, MonitorSpec[]>();
    for (const m of all) byStyle.set(m.style, [...(byStyle.get(m.style) ?? []), m]);
    byStyle.forEach((list, style) => {
      const mesh = new InstancedMesh(roundedGeo, lambert, list.length);
      const dummy = new Object3D();
      const col = new Color();
      list.forEach((m, i) => {
        dummy.position.set(...m.position);
        dummy.rotation.set(0, m.rotationY, 0);
        dummy.scale.set(m.size[0] + 0.3, m.size[1] + 0.3, caseDepth(m));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.setColorAt(i, col.setHex(caseColor(m)));
        const h = m.size[1];
        if (style === 'pc' || style === 'double') {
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

    // Consoles
    for (const c of station.consoles) {
      const base = c.position;
      const r = c.rotationY;
      boxes.add(base, r, [0, -0.25, 0], [c.width, 0.5, 1.6], DARK);
      boxes.add(base, r, [-c.width / 2 + 0.2, -0.9, 0.5], [0.15, 1.0, 0.15], DARK);
      boxes.add(base, r, [c.width / 2 - 0.2, -0.9, 0.5], [0.15, 1.0, 0.15], DARK);
      for (let k = 0; k < c.keys; k++) {
        const col = k % 2;
        const idx = Math.floor(k / 2);
        const per = Math.ceil(c.keys / 2);
        const x = (idx / Math.max(1, per - 1) - 0.5) * (c.width - 0.6);
        boxes.add(base, r, [x, 0.04, -0.5 + col * 0.3], [0.18, 0.08, 0.22], (k * 7) % 5 === 0 ? AMARANTO : CREAM);
      }
      for (let k = 0; k < c.faders; k++) {
        const x = (k / Math.max(1, c.faders - 1) - 0.5) * (c.width - 0.6);
        boxes.add(base, r, [x, 0.01, 0.45], [0.05, 0.03, 0.5], 0x111114);
        boxes.add(base, r, [x, 0.08, 0.3 + ((k * 37) % 10) / 30], [0.14, 0.1, 0.1], k % 3 === 0 ? BLUE : GRAY);
      }
      for (let k = 0; k < c.knobs; k++) {
        const x = (k / Math.max(1, c.knobs - 1) - 0.5) * (c.width - 0.6);
        cyls.add(base, r, [x, 0.09, 0.08], [0.1, 0.12, 0.1], k % 4 === 0 ? AMARANTO : GRAY);
      }
      for (let k = 0; k < c.antennas; k++) {
        const x = k % 2 ? c.width / 2 - 0.25 : -c.width / 2 + 0.25;
        cyls.add(base, r, [x, 0.9, -0.7], [0.03, 2, 0.03], 0x222226);
      }
    }
    const boxMesh = boxes.build(unitBox, lambert);
    const cylMesh = cyls.build(unitCyl, lambert);
    if (boxMesh) { boxMesh.frustumCulled = false; scene.add(boxMesh); }
    if (cylMesh) { cylMesh.frustumCulled = false; scene.add(cylMesh); }

    // Cables
    const cables = buildCables(station);
    if (cables) scene.add(cables);

    // Screens: loose monitors share one material, each span group gets its own, aquarium its own.
    const loose = station.monitors.filter((m) => m.spanGroup === undefined);
    const groups = new Map<number, MonitorSpec[]>();
    for (const m of station.monitors) {
      if (m.spanGroup === undefined) continue;
      groups.set(m.spanGroup, [...(groups.get(m.spanGroup) ?? []), m]);
    }
    if (loose.length) {
      const mat = createCrtMaterial();
      crtMaterials.push(mat);
      scene.add(screenMesh(loose, mat));
    }
    groups.forEach((list) => {
      const mat = createCrtMaterial();
      const rect = spanRect(list);
      let sx = 0, sz = 0;
      for (const m of list) { sx += Math.sin(m.rotationY); sz += Math.cos(m.rotationY); }
      const a = Math.atan2(sx, sz);
      mat.uniforms.uSpanRect.value.set(rect.min[0], rect.min[1], rect.max[0], rect.max[1]);
      mat.uniforms.uSpanAxis.value.set(Math.cos(a), -Math.sin(a));
      mat.uniforms.uSpanUv.value = 1;
      crtMaterials.push(mat);
      scene.add(screenMesh(list.map((m) => ({ ...m, channel: 'span' as const })), mat));
    });
    const aqMat = createCrtMaterial();
    aqMat.uniforms.uChannel.value = CHANNEL_ID.span;
    crtMaterials.push(aqMat);
    scene.add(screenMesh([{ ...aq, channel: 'span' }], aqMat));

    // Title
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
    try {
      const fields = [...opts.word].map((ch) => glyphField(ch, opts.font, 3));
      const gap = 0.15;
      const total = fields.reduce((s, f) => s + f.width, 0) + gap * (fields.length - 1);
      let x = -total / 2;
      fields.forEach((f) => {
        letterFields.push(f.texture);
        const mesh = carveLetter(f, 0.8, 0.08, TITLE_PALETTE, shine);
        mesh.position.set(x + f.width / 2, 0, 0);
        title.add(mesh);
        letters.push({ mesh, baseY: 0, click: -1 });
        x += f.width + gap;
      });
    } catch {
      // No 2D canvas or bad font: the scene still works without the word.
    }
    if (logoTexture) {
      const img = logoTexture.image as { width: number; height: number };
      const h = 2.4;
      logo = new Mesh(
        new PlaneGeometry(h * (img.width / img.height), h),
        new MeshBasicMaterial({ map: logoTexture, transparent: true, fog: false, depthWrite: false }),
      );
      logo.position.set(0, 3.1, 0);
      title.add(logo);
    }
    title.rotation.y = Math.PI;
    title.position.set(0, 5, 9.5);
    scene.add(title);

    // Post
    composer = new EffectComposer(renderer);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.addPass(new RenderPass(scene, camera));
    if (quality === 'high') composer.addPass(new UnrealBloomPass(new Vector2(256, 256), 0.5, 0.6, 0.85));
    const post = new ShaderPass(POST_SHADER);
    composer.addPass(post);
    composer.addPass(new OutputPass());

    // Camera + frame
    const startPos = new Vector3(0, 1.7, 0.3);
    const endPos = new Vector3(0, 3.4, -9);
    const startLook = new Vector3(aq.position[0], aq.position[1], aq.position[2]);
    const endLook = new Vector3(0, 5, 12);
    const pos = new Vector3();
    const look = new Vector3();
    let camT = reduced ? SHOT_SECONDS : 0;
    let uTime = 0;
    const lit = (i: number) => {
      if (reduced) return 1;
      const p = clamp((uTime - (1.2 + i * 0.25)) / 0.8, 0, 1);
      return p >= 1 ? 1 : FLICKER[Math.floor(p * FLICKER.length)];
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
        const dist = 20;
        look.x -= smooth.x * dist * 0.087;
        look.y -= smooth.y * dist * 0.044;
        pos.x -= smooth.x * 0.9;
      }
      camera.position.copy(pos);
      camera.lookAt(look);
      for (const m of crtMaterials) m.uniforms.uTime.value = uTime;
      post.uniforms.uTime.value = reduced ? 0 : uTime % 100;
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
    };

    const resize = () => {
      const w = Math.max(1, canvas.clientWidth);
      const h = Math.max(1, canvas.clientHeight);
      renderer.setPixelRatio(basePixelRatio * renderScale);
      renderer.setSize(w, h, false);
      composer!.setPixelRatio(basePixelRatio * renderScale);
      composer!.setSize(w, h);
      camera.aspect = w / h;
      camera.fov = camera.aspect < 1.2 ? 60 : 45;
      camera.updateProjectionMatrix();
      title.scale.setScalar(clamp(camera.aspect / 1.6, 0.4, 1));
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

