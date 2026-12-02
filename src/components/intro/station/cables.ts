import type { ConsoleSpec, MonitorSpec } from './layout';

type V3 = [number, number, number];

/** Cables never dip below this height (floor of the scene). */
export const CABLE_FLOOR = -0.8;

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Approximate catenary: straight line between anchors plus a parabolic sag. */
export function sagCable(a: V3, b: V3, sag: number, points = 8): V3[] {
  const out: V3[] = [];
  for (let i = 0; i < points; i++) {
    const t = i / (points - 1);
    out.push([
      a[0] + (b[0] - a[0]) * t,
      Math.max(CABLE_FLOOR, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t)),
      a[2] + (b[2] - a[2]) * t,
    ]);
  }
  return out;
}

export type CableMix = { hanging: number; drapes: number; falls: number; runs: number };

/**
 * Every cable starts at a console or monitor anchor.
 * - hanging: from a monitor up to the ceiling (out of frame),
 * - drapes: sagging between two monitors of the amphitheatre,
 * - falls: from a monitor down to the floor around the chair,
 * - runs: from a console along the floor to the aquarium.
 * Monitors near the centre of the closing shot (seen from `eye`) are preferred, so the cables
 * cross the frame even on narrow (phone) views.
 */
export function generateCables(
  consoles: ConsoleSpec[],
  monitors: MonitorSpec[],
  aquarium: MonitorSpec,
  rng: () => number,
  mix: CableMix,
  ceiling: number,
  eye: V3,
): V3[][] {
  const cables: V3[][] = [];
  if (!monitors.length) return cables;
  const central = [...monitors].sort(
    (a, b) => Math.abs(a.position[0]) / (a.position[2] - eye[2]) - Math.abs(b.position[0]) / (b.position[2] - eye[2]),
  );
  const pickCentral = () => central[Math.floor(Math.pow(rng(), 1.8) * central.length)];
  const pickAny = () => monitors[Math.floor(rng() * monitors.length)];

  for (let i = 0; i < mix.hanging; i++) {
    const m = pickCentral();
    const top: V3 = [r2(m.position[0] * 0.6 + (rng() - 0.5) * 4), ceiling, r2(m.position[2] + (rng() - 0.5) * 3)];
    cables.push(sagCable(m.position, top, 0.6 + rng() * 1.6, 7));
  }
  for (let i = 0; i < mix.drapes; i++) {
    const a = pickCentral();
    let b = pickAny();
    for (let k = 0; k < 4 && b === a; k++) b = pickAny();
    cables.push(sagCable(a.position, b.position, 1.2 + rng() * 2.4, 9));
  }
  for (let i = 0; i < mix.falls; i++) {
    const m = pickCentral();
    const end: V3 = [r2((rng() - 0.5) * 5), CABLE_FLOOR, r2(1.2 + rng() * 6)];
    cables.push(sagCable(m.position, end, 0.8 + rng() * 1.5, 9));
  }
  for (let i = 0; i < mix.runs && consoles.length; i++) {
    const c = consoles[i % consoles.length];
    const end: V3 = [r2((rng() - 0.5) * aquarium.size[0] * 0.8), aquarium.position[1] - aquarium.size[1] / 2, aquarium.position[2] - 0.4];
    cables.push(sagCable(c.position, end, 2.5 + rng() * 2, 10));
  }
  return cables;
}
