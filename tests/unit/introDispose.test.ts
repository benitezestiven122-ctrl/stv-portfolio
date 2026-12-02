import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

// jsdom has no WebGL. Three's renderer and the post-processing classes are replaced by fakes that
// mimic what the real ones do with GPU resources: the renderer registers every geometry/texture it
// renders and drops it on the object's 'dispose' event (as WebGLRenderer does), which gives a
// faithful renderer.info.memory. Geometries, materials, textures and meshes stay real.
const h = vi.hoisted(() => ({
  renderers: [] as any[],
  composers: [] as any[],
  fakePass: () =>
    class {
      disposeCalls = 0;
      uniforms: any = { uTime: { value: 0 } };
      constructor(public scene?: any) {}
      dispose() {
        this.disposeCalls++;
      }
    },
}));

vi.mock('three', async (orig) => {
  const T: any = await orig();
  class FakeRenderer {
    domElement: HTMLCanvasElement;
    info = { memory: { geometries: 0, textures: 0 } };
    seen = new Set<any>();
    animationLoop: any = null;
    disposeCalls = 0;
    lostCalls = 0;
    constructor(o: { canvas: HTMLCanvasElement }) {
      this.domElement = o.canvas;
      h.renderers.push(this);
    }
    track(obj: any, key: 'geometries' | 'textures') {
      if (this.seen.has(obj)) return;
      this.seen.add(obj);
      this.info.memory[key]++;
      obj.addEventListener('dispose', () => {
        if (this.seen.delete(obj)) this.info.memory[key]--;
      });
    }
    renderScene(scene: any) {
      scene.traverse((o: any) => {
        if (o.geometry) this.track(o.geometry, 'geometries');
        const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        for (const m of mats) {
          for (const k of Object.keys(m)) if (m[k]?.isTexture) this.track(m[k], 'textures');
          for (const u of Object.values<any>(m.uniforms ?? {})) if (u?.value?.isTexture) this.track(u.value, 'textures');
        }
      });
    }
    setPixelRatio() {}
    getPixelRatio() {
      return 1;
    }
    setSize() {}
    setAnimationLoop(fn: any) {
      this.animationLoop = fn;
    }
    dispose() {
      this.disposeCalls++;
    }
    forceContextLoss() {
      this.lostCalls++;
    }
  }
  class FakeTextureLoader {
    load(_src: string, ok: (t: any) => void) {
      const t = new T.Texture();
      t.image = { width: 2, height: 1 };
      ok(t);
    }
  }
  return { ...T, WebGLRenderer: FakeRenderer, TextureLoader: FakeTextureLoader };
});

vi.mock('three/examples/jsm/postprocessing/EffectComposer.js', () => ({
  EffectComposer: class {
    passes: any[] = [];
    renderCalls = 0;
    disposeCalls = 0;
    constructor(public renderer: any) {
      h.composers.push(this);
    }
    addPass(p: any) {
      this.passes.push(p);
    }
    setPixelRatio() {}
    setSize() {}
    render() {
      this.renderCalls++;
      this.renderer.renderScene(this.passes[0].scene);
    }
    dispose() {
      this.disposeCalls++;
    }
  },
}));
vi.mock('three/examples/jsm/postprocessing/RenderPass.js', () => ({ RenderPass: h.fakePass() }));
vi.mock('three/examples/jsm/postprocessing/UnrealBloomPass.js', () => ({ UnrealBloomPass: h.fakePass() }));
vi.mock('three/examples/jsm/postprocessing/ShaderPass.js', () => ({ ShaderPass: h.fakePass() }));
vi.mock('three/examples/jsm/postprocessing/OutputPass.js', () => ({ OutputPass: h.fakePass() }));

vi.mock('../../src/components/intro/title/sdfGlyph', async () => {
  const T: any = await vi.importActual('three');
  return {
    glyphField: () => ({
      texture: new T.DataTexture(new Uint8Array(4), 2, 2),
      width: 1,
      height: 1,
      spread: 0.1,
      texel: 0.01,
    }),
  };
});

import * as THREE from 'three';
import { createIntro } from '../../src/components/intro/createIntro';

class FakeResizeObserver {
  observe() {}
  disconnect() {}
}

const opts = (over: object = {}) => ({
  quality: 'high' as const,
  logoSrc: '/logo.png',
  word: 'MO',
  font: 'Sarpanch',
  onReady: () => {},
  ...over,
});

let spies: Array<ReturnType<typeof vi.spyOn>>;

beforeEach(() => {
  h.renderers.length = 0;
  h.composers.length = 0;
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  spies = [
    vi.spyOn(THREE.BufferGeometry.prototype, 'dispose'),
    vi.spyOn(THREE.Material.prototype, 'dispose'),
    vi.spyOn(THREE.Texture.prototype, 'dispose'),
    vi.spyOn(THREE.InstancedMesh.prototype, 'dispose'),
  ];
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('createIntro disposal', () => {
  test('dispose() frees geometries, materials, textures, instanced meshes, passes and composer', async () => {
    const handle = await createIntro(document.createElement('canvas'), opts());
    const [geo, mat, tex, inst] = spies;
    for (const s of spies) s.mockClear();
    handle.dispose();

    expect(geo.mock.calls.length).toBeGreaterThan(10);
    expect(mat.mock.calls.length).toBeGreaterThan(5);
    expect(tex.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(inst.mock.calls.length).toBeGreaterThan(0);

    const composer = h.composers[0];
    expect(composer.disposeCalls).toBe(1);
    expect(composer.passes.length).toBeGreaterThanOrEqual(3);
    for (const p of composer.passes) expect(p.disposeCalls).toBe(1);

    const r = h.renderers[0];
    expect(r.disposeCalls).toBe(1);
    expect(r.lostCalls).toBe(1);
    expect(r.animationLoop).toBeNull();
  });

  test('dispose() is idempotent', async () => {
    const handle = await createIntro(document.createElement('canvas'), opts());
    handle.dispose();
    const geoCalls = spies[0].mock.calls.length;
    handle.dispose();
    expect(spies[0].mock.calls.length).toBe(geoCalls);
    expect(h.renderers[0].disposeCalls).toBe(1);
  });

  test('renderer.info.memory returns to baseline after mount/dispose x3', async () => {
    const peaks: Array<{ geometries: number; textures: number }> = [];
    const afters: Array<{ geometries: number; textures: number }> = [];
    for (let i = 0; i < 3; i++) {
      const handle = await createIntro(document.createElement('canvas'), opts());
      const mem = h.renderers[i].info.memory;
      peaks.push({ ...mem });
      handle.dispose();
      afters.push({ ...mem });
    }
    for (const p of peaks) {
      expect(p.geometries).toBeGreaterThan(10);
      expect(p.textures).toBeGreaterThan(0);
    }
    for (const a of afters) expect(a).toEqual({ geometries: 0, textures: 0 });
    expect(peaks[2]).toEqual(peaks[0]);
  });
});

describe('createIntro activity gating', () => {
  const looping = () => h.renderers[0].animationLoop !== null;

  test('active:false does not start the loop; setActive(true) does; setActive(false) stops', async () => {
    const handle = await createIntro(document.createElement('canvas'), opts({ active: false }));
    expect(looping()).toBe(false);
    handle.setActive(true);
    expect(looping()).toBe(true);
    handle.setActive(false);
    expect(looping()).toBe(false);
    handle.dispose();
  });

  test('visibilitychange does not resume rendering while inactive', async () => {
    const handle = await createIntro(document.createElement('canvas'), opts({ active: false }));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(looping()).toBe(false);
    handle.dispose();
  });

  test('active defaults to true', async () => {
    const handle = await createIntro(document.createElement('canvas'), opts());
    expect(looping()).toBe(true);
    handle.dispose();
  });

  test('reduced motion stays static even when active', async () => {
    const handle = await createIntro(document.createElement('canvas'), opts({ quality: 'reduced', active: true }));
    expect(looping()).toBe(false);
    handle.setActive(true);
    expect(looping()).toBe(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(looping()).toBe(false);
    expect(h.composers[0].renderCalls).toBeGreaterThan(0);
    handle.dispose();
  });
});
