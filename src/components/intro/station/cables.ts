import type { ConsoleSpec, MonitorSpec } from './layout';

type V3 = [number, number, number];

/** Cables never dip below this height (floor of the scene). */
export const CABLE_FLOOR = -0.8;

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

/** Cables start at a console/monitor anchor; hanging ones rise to the ceiling. */
export function generateCables(
  consoles: ConsoleSpec[],
  monitors: MonitorSpec[],
  rng: () => number,
  counts: { linked: number; hanging: number },
  ceiling: number,
): V3[][] {
  const cables: V3[][] = [];
  for (let i = 0; i < counts.linked; i++) {
    const c = consoles[i % consoles.length];
    const m = monitors[Math.floor(rng() * monitors.length)];
    cables.push(sagCable(c.position, m.position, 0.8 + rng() * 2));
  }
  for (let i = 0; i < counts.hanging; i++) {
    const m = monitors[Math.floor(rng() * monitors.length)];
    const top: V3 = [
      m.position[0] + (rng() - 0.5) * 3,
      ceiling,
      m.position[2] + (rng() - 0.5) * 3,
    ];
    cables.push(sagCable(m.position, top, 0.5 + rng() * 1.5, 6));
  }
  return cables;
}
