// Pure layout math for EndlessCorridor (unit-tested; no DOM).
// One master time `t` in [0,1) loops; slot s sits at progress frac(t + s/n).

/** Minimum planes in the corridor: few projects are repeated, never leave gaps. */
export const MIN_SLOTS = 8;
/** Progress at/below which the nearest plane counts as "the front". */
export const FRONT_AT = 0.78;
const FADE_IN = 0.06;
const FADE_OUT = 0.04;
/** Seconds a plane needs to cross the corridor per slot spacing. */
const SECONDS_PER_SLOT = 1.4;

const frac = (x: number) => x - Math.floor(x);

/** Item index for each slot: whole repetitions of the item list, >= MIN_SLOTS. */
export function corridorSlots(count: number): number[] {
  if (count <= 0) return [];
  const reps = Math.ceil(MIN_SLOTS / count);
  return Array.from({ length: count * reps }, (_, s) => s % count);
}

export function slotProgress(t: number, slot: number, n: number): number {
  if (n <= 0) return 0;
  return frac(t + slot / n);
}

/** Slot nearest the viewer that is still fully on screen; -1 when empty. */
export function frontSlot(t: number, n: number): number {
  if (n <= 0) return -1;
  let best = -1;
  let bestP = -1;
  for (let s = 0; s < n; s++) {
    const p = slotProgress(t, s, n);
    if (p <= FRONT_AT && p > bestP) {
      bestP = p;
      best = s;
    }
  }
  return best;
}

/** Time that puts `slot` in the middle of the front window. */
export function timeForFront(slot: number, n: number): number {
  if (n <= 0) return 0;
  return frac(FRONT_AT - 0.5 / n - slot / n);
}

export function opacityForProgress(p: number): number {
  if (p < FADE_IN) return Math.max(0, p / FADE_IN);
  if (p > 1 - FADE_OUT) return Math.max(0, (1 - p) / FADE_OUT);
  return 1;
}

/** Loop length in seconds; constant speed per slot. */
export function loopDuration(n: number): number {
  return Math.max(MIN_SLOTS, n) * SECONDS_PER_SLOT;
}
