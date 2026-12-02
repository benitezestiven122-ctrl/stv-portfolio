import type { Quality } from '../../../lib/shared';
import { generateCables } from './cables';
import type { Channel, ConsoleSpec, MonitorSpec, Station } from './layout';
import { mulberry32 } from './rng';

export { spanRect } from './layout';
export type { Channel, ConsoleSpec, MonitorSpec, Station } from './layout';

const r2 = (n: number) => Math.round(n * 100) / 100;

type Tier = { rows: number; cols: number; consoles: number; linked: number; hanging: number };
const TIERS: Record<Quality, Tier> = {
  high: { rows: 4, cols: 8, consoles: 6, linked: 36, hanging: 12 },
  low: { rows: 2, cols: 6, consoles: 3, linked: 8, hanging: 3 },
  reduced: { rows: 2, cols: 3, consoles: 2, linked: 4, hanging: 0 },
};

const STYLES: MonitorSpec['style'][] = ['tube', 'pc', 'arm', 'double'];
const CHANNELS: Channel[] = ['static', 'abstract', 'ascii', 'vector'];

/** Deterministic per (seed, quality). All randomness comes from mulberry32. */
export function generateStation(seed: number, quality: Quality): Station {
  const rng = mulberry32(seed);
  const t = TIERS[quality];
  const chairHeight = 0.8;
  const focus: [number, number, number] = [0, chairHeight, 0];
  const faceFocus = (x: number, z: number) => r2(Math.atan2(focus[0] - x, focus[2] - z));

  // Amphitheater: arcs in front of the chair (+z), radius grows with height.
  // Each row's columns are grouped in blocks of 3 adjacent monitors = span groups.
  const monitors: MonitorSpec[] = [];
  const arc = Math.PI * 1.1;
  for (let row = 0; row < t.rows; row++) {
    const radius = 14 + row * 3.5;
    const y = 3 + row * 2.6;
    for (let col = 0; col < t.cols; col++) {
      const a = -arc / 2 + (arc * col) / (t.cols - 1) + (rng() - 0.5) * 0.04;
      const x = r2(radius * Math.sin(a));
      const z = r2(radius * Math.cos(a));
      const block = Math.floor(col / 3);
      const inSpan = block < Math.floor(t.cols / 3);
      const m: MonitorSpec = {
        id: `m${monitors.length + 1}`,
        position: [x, r2(y + (rng() - 0.5) * 0.3), z],
        rotationY: faceFocus(x, z),
        size: [r2(2.6 + rng() * 1.2), r2(1.8 + rng() * 0.8)],
        style: STYLES[Math.floor(rng() * STYLES.length)],
        channel: inSpan ? 'span' : CHANNELS[Math.floor(rng() * CHANNELS.length)],
      };
      if (inSpan) m.spanGroup = row * 10 + block;
      monitors.push(m);
    }
  }

  const consoles: ConsoleSpec[] = [];
  for (let i = 0; i < t.consoles; i++) {
    const a = -Math.PI * 0.45 + (Math.PI * 0.9 * (i + 0.5)) / t.consoles;
    const x = r2(7 * Math.sin(a));
    const z = r2(7 * Math.cos(a));
    consoles.push({
      position: [x, 1, z],
      rotationY: faceFocus(x, z),
      width: r2(3 + rng() * 2),
      keys: 8 + Math.floor(rng() * 16),
      faders: 4 + Math.floor(rng() * 8),
      knobs: 3 + Math.floor(rng() * 10),
      antennas: Math.floor(rng() * 4),
    });
  }

  const topY = Math.max(...monitors.map((m) => m.position[1] + m.size[1] / 2));
  const aquariumZ = 14 + t.rows * 3.5 + 4;
  const aquarium: MonitorSpec = {
    id: 'aquarium',
    position: [0, r2(topY / 2), aquariumZ],
    rotationY: faceFocus(0, aquariumZ),
    size: [14, 9],
    style: 'double',
    channel: 'span',
  };

  const cables = generateCables(consoles, monitors, rng, t, topY + 4);

  return {
    focus,
    chair: { position: [0, 0, 0], height: chairHeight },
    aquarium,
    monitors,
    consoles,
    cables,
  };
}
