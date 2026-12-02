import * as THREE from 'three';
import { AsciiEffect } from 'three/examples/jsm/effects/AsciiEffect.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { buildPrimitive, disposeObject, type PrimitiveKind } from './primitives';
import type { Quality } from '../../lib/shared';

export type AsciiObjectOptions = {
  modelSrc?: string;
  fallback: PrimitiveKind;
  quality?: Quality;
  active?: boolean;
  onReady?: (source: 'model' | 'primitive') => void;
  onLost?: () => void;
};

export type AsciiObjectHandle = {
  show(kindOrSrc: PrimitiveKind | string, fallback?: PrimitiveKind): void;
  setActive(a: boolean): void;
  dispose(): void;
};

const KINDS: PrimitiveKind[] = ['cube', 'pencil', 'reel', 'mixer', 'window', 'braces'];
const CHARSET = ' .:-=+*#%@';
const COLOR = '#78c0e0';

export function createAsciiObject(container: HTMLElement, opts: AsciiObjectOptions): AsciiObjectHandle {
  const quality: Quality = opts.quality ?? 'high';
  const reduced = quality === 'reduced';
  const low = quality === 'low';
  let width = Math.max(1, container.clientWidth || 320);
  let height = Math.max(1, container.clientHeight || 320);

  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(low || reduced ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(width, height);
  const glCanvas = renderer.domElement;
  glCanvas.setAttribute('data-selector-gl', '');
  glCanvas.style.display = 'none';
  container.appendChild(glCanvas);

  const effect = new AsciiEffect(renderer, CHARSET, { invert: true, resolution: low ? 0.14 : 0.2 });
  effect.setSize(width, height);
  effect.domElement.style.color = COLOR;
  effect.domElement.style.backgroundColor = 'transparent';
  effect.domElement.setAttribute('aria-hidden', 'true');
  container.appendChild(effect.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
  camera.position.set(0, 0, 5);
  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(2, 3, 4);
  scene.add(key);

  let holder: THREE.Object3D | null = null;
  let disposed = false;
  let lost = false;
  let active = opts.active ?? true;
  let raf = 0;
  let token = 0;
  let last = 0;

  const loader = new GLTFLoader();

  const clear = () => {
    if (!holder) return;
    scene.remove(holder);
    disposeObject(holder);
    holder = null;
  };

  const place = (obj: THREE.Object3D) => {
    // Normalize any object (primitive or loaded model) to fit the frame and center.
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const max = Math.max(size.x, size.y, size.z) || 1;
    const center = box.getCenter(new THREE.Vector3());
    const g = new THREE.Group();
    obj.position.sub(center);
    g.add(obj);
    g.scale.setScalar(2.4 / max);
    clear();
    holder = g;
    scene.add(g);
    renderOnce();
  };

  const usePrimitive = (kind: PrimitiveKind) => {
    place(buildPrimitive(kind));
    container.setAttribute('data-source', 'primitive');
    container.setAttribute('data-kind', kind);
    container.setAttribute('data-ready', 'true');
    opts.onReady?.('primitive');
  };

  const show = (kindOrSrc: PrimitiveKind | string, fb?: PrimitiveKind) => {
    if (disposed || lost) return;
    const fallback = fb ?? opts.fallback;
    const mine = ++token;
    if ((KINDS as string[]).includes(kindOrSrc)) {
      usePrimitive(kindOrSrc as PrimitiveKind);
      return;
    }
    const src = (kindOrSrc || '').trim();
    if (!src) {
      usePrimitive(fallback);
      return;
    }
    loader.load(
      src,
      (gltf) => {
        if (disposed || mine !== token) {
          disposeObject(gltf.scene);
          return;
        }
        place(gltf.scene);
        container.setAttribute('data-source', 'model');
        container.setAttribute('data-ready', 'true');
        opts.onReady?.('model');
      },
      undefined,
      () => {
        // Invalid or unreachable model: silently use the primitive.
        if (disposed || mine !== token) return;
        usePrimitive(fallback);
      },
    );
  };

  function renderOnce() {
    if (disposed || lost) return;
    effect.render(scene, camera);
  }

  const shouldRun = () => active && !document.hidden && !disposed && !lost;

  const frame = (now: number) => {
    raf = 0;
    if (!shouldRun() || reduced) return;
    const dt = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    if (holder) holder.rotation.y += dt * 0.7;
    renderOnce();
    raf = requestAnimationFrame(frame);
  };

  const sync = () => {
    if (shouldRun() && !reduced) {
      if (!raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    } else if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };

  const onVisibility = () => sync();
  const onLostEvent = (e: Event) => {
    e.preventDefault();
    lost = true;
    token++;
    effect.domElement.style.display = 'none';
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    opts.onLost?.();
  };
  const ro = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(() => {
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        if (w === width && h === height) return;
        width = w;
        height = h;
        renderer.setSize(w, h);
        effect.setSize(w, h);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderOnce();
      })
    : null;
  ro?.observe(container);
  document.addEventListener('visibilitychange', onVisibility);
  glCanvas.addEventListener('webglcontextlost', onLostEvent);

  show(opts.modelSrc || opts.fallback);
  sync();

  return {
    show,
    setActive(a) {
      active = a;
      sync();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      token++;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      ro?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      glCanvas.removeEventListener('webglcontextlost', onLostEvent);
      clear();
      scene.clear();
      effect.domElement.remove();
      glCanvas.remove();
      container.removeAttribute('data-ready');
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
