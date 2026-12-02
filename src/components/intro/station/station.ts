import type { Quality } from '../../../lib/shared';
import { generateCables } from './cables';
import type { Channel, ConsoleSpec, MonitorSpec, Station } from './layout';
import { mulberry32 } from './rng';

export { spanRect } from './layout';
export type { Channel, ConsoleSpec, MonitorSpec, Station } from './layout';

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Floor of the scene (world y). The chair and the aquarium stand on it. */
export const FLOOR = -0.8;

/**
 * Where the closing shot of the travelling looks from. The generator uses it to keep the
 * aquarium unobstructed (monitors that would cover it from here are left out).
 */
export const VIEW_EYE: [number, number, number] = [0, 0.5, -12];

type Tier = {
  rows: number;
  cols: number;
  /** Total horizontal arc of every row, radians. */
  arc: number;
  consoles: number;
  /** Cable mix: hanging from the ceiling, drapes between monitors, falls to the floor by the chair, console runs. */
  cables: { hanging: number; drapes: number; falls: number; runs: number };
};
const TIERS: Record<Quality, Tier> = {
  high: { rows: 5, cols: 8, arc: Math.PI * 0.72, consoles: 6, cables: { hanging: 14, drapes: 14, falls: 10, runs: 10 } },
  // low: 19 cables, slack over the order's ≥15 visible in frame (supersedes the plan's ≤15 cap).
  low: { rows: 3, cols: 4, arc: Math.PI * 0.42, consoles: 2, cables: { hanging: 6, drapes: 5, falls: 5, runs: 3 } },
  reduced: { rows: 3, cols: 3, arc: Math.PI * 0.4, consoles: 2, cables: { hanging: 3, drapes: 2, falls: 2, runs: 1 } },
};

const STYLES: MonitorSpec['style'][] = ['tube', 'pc', 'arm', 'double'];
const CHANNELS: Channel[] = ['static', 'abstract', 'ascii', 'vector'];
/** Height/width ratios: 4:3 tubes, wide panels, square scopes, portrait racks. */
const ASPECTS = [0.75, 0.75, 0.6, 1, 0.8, 1.25];

const ROW_STEP = 2.6;
const TOP_ROW_Y = 12.4;
const AQUARIUM_Z = 13;
const AQUARIUM_SIZE: [number, number] = [11, 6.6];

/** Deterministic per (seed, quality). All randomness comes from mulberry32. */
export function generateStation(seed: number, quality: Quality): Station {
  const rng = mulberry32(seed);
  const t = TIERS[quality];
  const chairHeight = 1;
  const chairPos: [number, number, number] = [0, FLOOR, 0];
  const focus: [number, number, number] = [0, FLOOR + 0.6, 0];
  const faceFocus = (x: number, z: number) => r2(Math.atan2(focus[0] - x, focus[2] - z));

  // The aquarium: the largest screen, standing on the floor right behind the chair.
  const aqY = r2(FLOOR + 0.3 + AQUARIUM_SIZE[1] / 2);
  const aquarium: MonitorSpec = {
    id: 'aquarium',
    position: [0, aqY, AQUARIUM_Z],
    rotationY: faceFocus(0, AQUARIUM_Z),
    size: AQUARIUM_SIZE,
    style: 'double',
    channel: 'span',
  };
  const aqTop = aqY + AQUARIUM_SIZE[1] / 2;

  /** True when a monitor would cover the aquarium as seen from the closing shot. */
  const coversAquarium = (x: number, y: number, z: number, w: number, h: number) => {
    const s = (AQUARIUM_Z - VIEW_EYE[2]) / (z - VIEW_EYE[2]);
    const px = x * s;
    const py = VIEW_EYE[1] + (y - VIEW_EYE[1]) * s;
    return Math.abs(px) - (w * s) / 2 < AQUARIUM_SIZE[0] / 2 + 0.4 && py - (h * s) / 2 < aqTop + 0.3;
  };

  // Amphitheatre: stacked arcs facing the chair. Lower rows sit closer, higher rows further out
  // (radius grows with height), so the whole wall converges on the chair. Sizes vary per monitor.
  const monitors: MonitorSpec[] = [];
  let nextSpan = -1;
  const firstRow = TOP_ROW_Y - ROW_STEP * (t.rows - 1);
  for (let row = 0; row < t.rows; row++) {
    const baseR = 10 + row * 2.4;
    const y = firstRow + row * ROW_STEP;
    const kept: MonitorSpec[] = [];
    let holes = 0;
    for (let col = 0; col < t.cols; col++) {
      const a = -t.arc / 2 + (t.arc * (col + 0.5)) / t.cols + (rng() - 0.5) * 0.05;
      const radius = baseR + (rng() - 0.5) * 1.4;
      const small = rng() < 0.25;
      const w = r2(small ? 1.1 + rng() * 0.5 : 1.7 + rng() * 2.1);
      const h = r2(Math.min(2.7, w * ASPECTS[Math.floor(rng() * ASPECTS.length)]));
      const x = r2(radius * Math.sin(a));
      const z = r2(radius * Math.cos(a));
      const my = r2(y + (rng() - 0.5) * 0.4);
      const style = STYLES[Math.floor(rng() * STYLES.length)];
      const channel = CHANNELS[Math.floor(rng() * CHANNELS.length)];
      if (coversAquarium(x, my, z, w, h)) {
        holes++;
        continue;
      }
      kept.push({ id: '', position: [x, my, z], rotationY: faceFocus(x, z), size: [w, h], style, channel, row });
    }
    // Rows without a gap get span groups: blocks of 3 neighbours share one picture.
    if (holes === 0) {
      for (let b = 0; b + 3 <= kept.length; b += 3) {
        if (b / 3 >= 2) break;
        nextSpan++;
        for (let k = b; k < b + 3; k++) {
          kept[k].channel = 'span';
          kept[k].spanGroup = nextSpan;
        }
      }
    }
    for (const m of kept) {
      m.id = `m${monitors.length + 1}`;
      monitors.push(m);
    }
  }

  // Consoles flank the chair, leaving the centre open so the chair reads against the aquarium.
  const consoles: ConsoleSpec[] = [];
  for (let i = 0; i < t.consoles; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const k = Math.floor(i / 2);
    const a = side * (0.62 + k * 0.42);
    const radius = 3.6 + k * 0.9;
    const x = r2(radius * Math.sin(a));
    const z = r2(radius * Math.cos(a));
    consoles.push({
      position: [x, r2(FLOOR + 1.6), z],
      rotationY: faceFocus(x, z),
      width: r2(2.4 + rng() * 1.4),
      keys: 8 + Math.floor(rng() * 16),
      faders: 4 + Math.floor(rng() * 8),
      knobs: 3 + Math.floor(rng() * 10),
      antennas: 1 + Math.floor(rng() * 3),
    });
  }

  const topY = Math.max(...monitors.map((m) => m.position[1] + m.size[1] / 2));
  const cables = generateCables(consoles, monitors, aquarium, rng, t.cables, topY + 8, VIEW_EYE);

  return {
    focus,
    chair: { position: chairPos, height: chairHeight },
    aquarium,
    monitors,
    consoles,
    cables,
  };
}
