// Pure layout math for DitherHelix (unit-tested; no DOM, no GL).
// The helix has n slots; slot s shows item helixSlots(count)[s]. `progress` (or the
// eased `goal`) rotates the column; the slot at position 0 faces the camera.

/** Minimum cards on the helix: few projects are repeated so the spiral has no gaps. */
export const HELIX_MIN_SLOTS = 8;

/* Spiral geometry, world units (from the 21st DitherHelixCarousel). */
export const CARD_H = 1.6;
export const RADIUS = 3.8;
export const RADIUS_STEP = 0.055;
export const CAMERA_Z = 10;
export const FOV = 48;
export const NEAR = 0.1;
export const FAR = 60;
export const FOCAL = 1 / Math.tan((FOV * Math.PI) / 360);

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Item index per slot: whole repetitions of the item list, >= HELIX_MIN_SLOTS. */
export function helixSlots(count: number): number[] {
  if (count <= 0) return [];
  const reps = Math.ceil(HELIX_MIN_SLOTS / count);
  return Array.from({ length: count * reps }, (_, s) => s % count);
}

/** Slot offset of the camera-facing position (same as the shader's floor(n/2)). */
export function frontOffset(n: number): number {
  return n > 0 ? Math.floor(n / 2) : 0;
}

/** Signed position of slot s along the helix (0 = front). Mirrors CARD_VERT. */
export function slotPosition(s: number, progress: number, n: number): number {
  if (n <= 0) return 0;
  return mod(s - progress, n) - frontOffset(n);
}

/** Slot that faces the camera once the column settles on `goal`; -1 when empty. */
export function frontSlot(goal: number, n: number): number {
  if (n <= 0) return -1;
  return mod(Math.round(goal) + frontOffset(n), n);
}

/** Goal that brings slot s to the front (canonical, in [-n, n)). */
export function goalForSlot(s: number, n: number): number {
  if (n <= 0) return 0;
  return s - frontOffset(n);
}

/** Goal nearest to `goal` that brings slot s to the front (short way round). */
export function nearestGoal(goal: number, s: number, n: number): number {
  if (n <= 0) return 0;
  const want = mod(goalForSlot(s, n), n);
  return want + Math.round((goal - want) / n) * n;
}

export interface HelixView {
  width: number;
  height: number;
  twist: number;
  rise: number;
  ratio: number;
}

/** Screen placement (CSS px) of slot s for hit-testing; null when behind the camera. */
export function projectSlot(s: number, progress: number, n: number, v: HelixView) {
  if (n <= 0 || v.width <= 0 || v.height <= 0) return null;
  const slot = slotPosition(s, progress, n);
  const angle = slot * v.twist;
  const r = RADIUS + slot * RADIUS_STEP;
  const y = slot * v.rise * CARD_H;
  const z = Math.cos(angle) * r;
  const away = CAMERA_Z - z;
  if (away <= NEAR) return null;
  const aspect = v.width / v.height;
  const sx = ((Math.sin(angle) * r * FOCAL) / aspect / away) * 0.5 + 0.5;
  const sy = 0.5 - ((y * FOCAL) / away) * 0.5;
  return {
    x: sx * v.width,
    y: sy * v.height,
    halfW: ((CARD_H * v.ratio * FOCAL) / aspect / away) * 0.5 * v.width * 0.5,
    halfH: ((CARD_H * FOCAL) / away) * 0.5 * v.height * 0.5,
    away,
  };
}

/** Closest slot whose projected bounds contain (px, py); -1 if none. */
export function pickSlot(px: number, py: number, progress: number, n: number, v: HelixView): number {
  let best = -1;
  let bestAway = Infinity;
  for (let s = 0; s < n; s++) {
    const at = projectSlot(s, progress, n, v);
    if (!at) continue;
    if (Math.abs(px - at.x) > at.halfW || Math.abs(py - at.y) > at.halfH) continue;
    if (at.away < bestAway) {
      bestAway = at.away;
      best = s;
    }
  }
  return best;
}
