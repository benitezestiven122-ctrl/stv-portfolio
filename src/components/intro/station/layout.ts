export type Channel =
  | 'static'
  | 'abstract'
  | 'ascii'
  | 'vector'
  | 'span';

export type MonitorSpec = {
  id: string;
  position: [number, number, number];
  rotationY: number;
  size: [number, number];
  style: 'tube' | 'pc' | 'arm' | 'double';
  channel: Channel;
  spanGroup?: number;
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
  chair: {
    position: [number, number, number];
    height: number;
  };
  aquarium: MonitorSpec;
  monitors: MonitorSpec[];
  consoles: ConsoleSpec[];
  cables: [number, number, number][];
};

export function spanRect(group: MonitorSpec[]): { min: [number, number]; max: [number, number] } {
  const groupMonitors = group.filter(m => m.spanGroup !== undefined);
  if (groupMonitors.length === 0) {
    return { min: [0, 0], max: [0, 0] };
  }
  const minX = Math.min(...groupMonitors.map(m => m.position[0]));
  const maxX = Math.max(...groupMonitors.map(m => m.position[0]));
  const minZ = Math.min(...groupMonitors.map(m => m.position[2]));
  const maxZ = Math.max(...groupMonitors.map(m => m.position[2]));
  return { min: [minX, minZ], max: [maxX, maxZ] };
}