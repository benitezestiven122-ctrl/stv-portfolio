import { createFpsMeter } from './fpsMeter';

/** Fixed top-left "NN fps · quality" text. Loaded only via dynamic import when the URL has ?fps. */
export function mountFpsOverlay(quality: string): () => void {
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.dataset.fpsOverlay = '';
  el.style.cssText =
    'position:fixed;top:6px;left:8px;z-index:2147483647;pointer-events:none;font:11px/1.2 ui-monospace,Menlo,Consolas,monospace;color:#9f9;background:rgba(0,0,0,.55);padding:2px 5px';
  el.textContent = `-- fps · ${quality}`;
  document.body.appendChild(el);
  const meter = createFpsMeter(1500);
  let raf = 0;
  let last = 0;
  const loop = (t: number) => {
    const f = meter.tick(t);
    if (t - last > 250) {
      last = t;
      el.textContent = `${Math.round(f)} fps · ${quality}`;
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(raf);
    el.remove();
  };
}
