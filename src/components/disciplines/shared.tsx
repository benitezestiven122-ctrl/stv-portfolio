import { Component, type ReactNode, type SyntheticEvent } from 'react';

// Shared by every discipline component. The page renders <ProjectGrid> inside
// [data-discipline-grid] (hidden) and inside <noscript>; components reveal it on failure.

/** Shows the server-rendered ProjectGrid (used when the component cannot run). */
export function revealGrid(): void {
  document.querySelectorAll<HTMLElement>('[data-discipline-grid]').forEach((el) => {
    el.hidden = false;
  });
}

/** Cheap probe; the probe context is released at once (one live WebGL context rule). */
export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** Front item memory, so back navigation from a project keeps it in front. */
const frontKey = (discipline: string) => `stv:front:${discipline}`;
export function saveFront(discipline: string, slug: string): void {
  try {
    sessionStorage.setItem(frontKey(discipline), slug);
  } catch {
    /* storage blocked: not critical */
  }
}
export function loadFront(discipline: string): string | null {
  try {
    return sessionStorage.getItem(frontKey(discipline));
  } catch {
    return null;
  }
}

/** Any render/effect error in a discipline component falls back to ProjectGrid. */
export class GridFallbackBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    revealGrid();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** <img onError>: swap to the same-origin placeholder, then hide the img so the
 *  CRT card + title underneath stays visible (never a black card). */
export function onImgError(e: SyntheticEvent<HTMLImageElement>): void {
  const img = e.currentTarget;
  const fallback = img.dataset.fallback ?? '';
  if (fallback && img.getAttribute('src') !== fallback) img.setAttribute('src', fallback);
  else img.hidden = true;
}
