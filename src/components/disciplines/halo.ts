// Pure layout + timeline math for HaloRing (unit-tested; no DOM, no GL).
// Adapted from the 21st "Halo Ring Hero": a ring of cards assembles card by card,
// the camera dives through the open top and ends inside the ring, facing slot `front`.
// Ring yaw convention: slot s sits at angle s * slotAngle(n); with yaw y its world
// angle is s * a + y, and the card at world angle PI is the one the inside camera faces.

/** Minimum cards on the ring: few projects are repeated so the ring has no gaps. */
export const HALO_MIN_SLOTS = 12;
/** Ring radius (world units). */
export const RADIUS = 1;
/** Card height / width (terminal windows, portrait 3:4). */
export const CARD_RATIO = 4 / 3;
/** Share of the slot arc a card covers (the rest is the gap). */
export const CARD_FILL = 0.9;
/** Turn (radians) the ring makes while it assembles, before it settles on the front slot. */
export const INTRO_SPIN = Math.PI;

const TAU = Math.PI * 2;
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Item index per slot: whole repetitions of the item list, >= HALO_MIN_SLOTS. */
export function haloSlots(count: number): number[] {
  if (count <= 0) return [];
  const reps = Math.ceil(HALO_MIN_SLOTS / count);
  return Array.from({ length: count * reps }, (_, s) => s % count);
}

export const slotAngle = (n: number) => (n > 0 ? TAU / n : 0);

/** Card width on the ring for n slots. */
export const cardWidth = (n: number) => slotAngle(n) * RADIUS * CARD_FILL;

/** Canonical yaw that brings slot s in front of the inside camera. */
export function goalForSlot(s: number, n: number): number {
  if (n <= 0) return 0;
  return Math.PI - s * slotAngle(n);
}

/** Slot facing the inside camera at yaw; -1 when empty. */
export function frontSlot(yaw: number, n: number): number {
  if (n <= 0) return -1;
  return mod(Math.round((Math.PI - yaw) / slotAngle(n)), n);
}

/** Yaw nearest to `yaw` that brings slot s to the front (short way round). */
export function nearestGoal(yaw: number, s: number, n: number): number {
  if (n <= 0) return 0;
  const want = goalForSlot(s, n);
  return want + Math.round((yaw - want) / TAU) * TAU;
}

/** Yaw of the slot nearest to `yaw` (unwrapped: stays next to `yaw`). */
export function snapYaw(yaw: number, n: number): number {
  if (n <= 0) return yaw;
  const a = slotAngle(n);
  return Math.PI - Math.round((Math.PI - yaw) / a) * a;
}

// ------------------------------------------------------------- timeline ----
/** Seconds from the moment the covers are ready (from the reference, minus the page UI). */
export const T = {
  build: [0.1, 1.87] as const,
  pop: 0.3,
  dive: [2.0, 2.85] as const,
  /** Ring stops on the front slot; the intro is over. */
  end: 3.0,
};

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const span = (t: number, ab: readonly number[]) => clamp01((t - ab[0]) / (ab[1] - ab[0]));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const easeOut3 = (x: number) => 1 - Math.pow(1 - x, 3);
export const easeInOut3 = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const easeOutBack = (x: number) => {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

/** Pop-in start per card: the first quarter lands fast, the back fills evenly, the last quarter closes fast. */
const BUILD_KNOTS: [number, number][] = [
  [0, T.build[0]],
  [0.4, 0.6],
  [0.8, 1.5],
  [1, T.build[1] - T.pop],
];
export function cardStart(k: number, n: number): number {
  const f = n <= 1 ? 0 : k / (n - 1);
  for (let i = 1; i < BUILD_KNOTS.length; i++) {
    const [f0, t0] = BUILD_KNOTS[i - 1];
    const [f1, t1] = BUILD_KNOTS[i];
    if (f <= f1) return lerp(t0, t1, (f - f0) / (f1 - f0));
  }
  return BUILD_KNOTS[BUILD_KNOTS.length - 1][1];
}

/** 0..1 appearance of card k of n at time t. */
export function cardShown(t: number, k: number, n: number): number {
  return clamp01((t - cardStart(k, n)) / T.pop);
}

/** Card pose while popping in (scale, hinge roll, drop, opacity). */
export function cardPose(p: number) {
  const e = easeOut3(p);
  return { scale: lerp(0.55, 1, easeOutBack(p)), roll: (1 - e) * -0.32, drop: (1 - e) * -0.08, opacity: Math.min(1, p * 3) };
}

/** Extra yaw of the intro: the ring turns one way and eases to rest on the front slot at T.end. */
export function introYaw(t: number): number {
  return -INTRO_SPIN * (1 - easeInOut3(span(t, [T.build[0], T.end])));
}

export type Cam = { px: number; py: number; pz: number; tx: number; ty: number; tz: number; vfov: number; roll: number };

/** Outside (above, in front) and inside (centre, wide lens) framings for a W x H stage. */
export function framings(W: number, H: number): { outside: Cam; inside: Cam } {
  const w = Math.max(1, W);
  const h = Math.max(1, H);
  const aspect = w / h;
  const frac = aspect > 1.2 ? 0.5 : aspect > 0.8 ? 0.66 : 0.8;
  const vfovOut = 30;
  const tv = Math.tan(((vfovOut / 2) * Math.PI) / 180);
  const halfW = (2 * RADIUS) / frac / 2;
  const D = Math.max(halfW / (aspect * tv), (RADIUS * 1.35) / tv);
  const el = (37 * Math.PI) / 180;
  const outside: Cam = { px: 0, py: D * Math.sin(el), pz: D * Math.cos(el), tx: aspect > 1.2 ? 0.1 : 0, ty: -0.04, tz: 0, vfov: vfovOut, roll: 0.13 };
  // inside: the lens does the size falloff; the band keeps the lower 18 % for the front label
  const insetH = h * 0.82;
  const insetAspect = w / insetH;
  const th = Math.tan(((128 / 2) * Math.PI) / 180);
  const tvIn = Math.min(th / Math.max(0.3, insetAspect), 0.85);
  const vInFull = (2 * Math.atan(tvIn * (h / insetH)) * 180) / Math.PI;
  const inside: Cam = { px: 0, py: 0, pz: 0.12 * RADIUS, tx: 0, ty: 0, tz: -RADIUS, vfov: Math.min(160, vInFull), roll: 0 };
  return { outside, inside };
}

/** Camera at time t: pull back while building, then dive through the open top. */
export function cameraAt(t: number, outside: Cam, inside: Cam): Cam {
  const pq = span(t, [T.build[0], T.dive[1]]);
  const pull = lerp(0.86, 1, pq * (2 - pq));
  const s = easeInOut3(span(t, T.dive));
  const drop = Math.pow(s, 1.6);
  return {
    px: lerp(outside.px * pull, inside.px, s),
    py: lerp(outside.py * pull, inside.py, drop),
    pz: lerp(outside.pz * pull, inside.pz, s),
    tx: lerp(outside.tx, inside.tx, s),
    ty: lerp(outside.ty, inside.ty, s),
    tz: lerp(outside.tz, inside.tz, s),
    vfov: lerp(outside.vfov, inside.vfov, easeInOut3(clamp01((s - 0.5) / 0.5))),
    roll: lerp(outside.roll, inside.roll, s),
  };
}
