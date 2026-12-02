export type Channel = 'static' | 'abstract' | 'ascii' | 'vector' | 'span';

export type MonitorSpec = {
  id: string;
  position: [number, number, number];
  rotationY: number;
  size: [number, number];
  style: 'tube' | 'pc' | 'arm' | 'double';
  channel: Channel;
  spanGroup?: number;
  /** Amphitheatre row (0 = lowest). Absent on the aquarium. */
  row?: number;
};

export type ConsoleSpec = {
  position: [number, number, number];
  rotationY: number;
  width: number;
  keys: number;
  faders: number;
  knobs: number;
  antennas: number;
};

export type Station = {
  focus: [number, number, number];
  chair: { position: [number, number, number]; height: number };
  aquarium: MonitorSpec;
  monitors: MonitorSpec[];
  consoles: ConsoleSpec[];
  cables: [number, number, number][][];
};

/**
 * Common rectangle of a span group on the plane facing the focus.
 * u = lateral axis on that plane (perpendicular to the mean facing direction),
 * v = height. Bounds include each monitor's own extents.
 */
export function spanRect(group: MonitorSpec[]): { min: [number, number]; max: [number, number] } {
  if (group.length === 0) return { min: [0, 0], max: [0, 0] };
  const a = Math.atan2(
    group.reduce((s, m) => s + Math.sin(m.rotationY), 0),
    group.reduce((s, m) => s + Math.cos(m.rotationY), 0),
  );
  const rx = Math.cos(a);
  const rz = -Math.sin(a);
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const m of group) {
    const u = m.position[0] * rx + m.position[2] * rz;
    minU = Math.min(minU, u - m.size[0] / 2);
    maxU = Math.max(maxU, u + m.size[0] / 2);
    minV = Math.min(minV, m.position[1] - m.size[1] / 2);
    maxV = Math.max(maxV, m.position[1] + m.size[1] / 2);
  }
  return { min: [minU, minV], max: [maxU, maxV] };
}
