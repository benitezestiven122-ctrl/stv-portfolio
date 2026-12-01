import { type MonitorSpec, type Station, type ConsoleSpec } from './layout';
import { mulberry32 } from './rng';

/**
 * Generates a deterministic VJ station layout for a retro-futuristic intro scene.
 * @param seed - The seed for deterministic generation
 * @param quality - Quality level: 'high', 'low', or 'reduced'
 */
export function generateStation(seed: number, quality: 'high' | 'low' | 'reduced'): Station {
  const rng = mulberry32(seed);

  const isReduced = quality === 'reduced';

  // Count based on quality (spec requirements)
  // Use seeded count for reduced quality to ensure determinism
  const reducedMonitorCount = 6 + Math.floor((rng() * 6));
  const monitorCounts: Record<'high' | 'low' | 'reduced', number> = {
    reduced: reducedMonitorCount,
    high: 48,
    low: 12,
  };
  const baseMonitors = monitorCounts[quality];
  const consoleCounts: Record<'high' | 'low' | 'reduced', number> = {
    reduced: 1,
    high: 6,
    low: 3,
  };

  // Generate monitors in amphitheater formation (arc facing center (0, 0))
  const monitors: MonitorSpec[] = [];
  const styles: ('tube' | 'pc' | 'arm' | 'double')[] = ['tube', 'pc', 'arm', 'double'];
  const channels: Channel[] = ['static', 'abstract', 'ascii', 'vector'];

  // Span groups: 2+ groups with 3+ monitors each
  const spanGroupAssign: number[] = [];
  for (let i = 0; i < baseMonitors; i++) {
    // First 12 monitors form 4 groups of 3-4
    const groupNum = Math.min(Math.floor(i / 3), 4);
    if (i % 3 === 0 || i % 3 === 1 || i % 3 === 2) spanGroupAssign.push(groupNum + 1);
    else spanGroupAssign.push(0);
  }

  for (let i = 0; i < baseMonitors; i++) {
    // Amphitheater: multiple rows, increasing radius with height
    const maxRows = quality === 'high' ? 8 : quality === 'low' ? 4 : 2;
    const row = Math.floor(i / Math.ceil(baseMonitors / maxRows));
    const col = i % Math.ceil(baseMonitors / maxRows);

    const rowY = row * 1.6 + 1.5;
    const rowRadius = 10 + row * 5;
    const colCount = Math.ceil(baseMonitors / maxRows);
    const colCountForRow = colCount;

    const angleStep = Math.PI * 1.8 / (colCountForRow - 1 || 1);
    const startAngle = -Math.PI * 0.9;

    const angle = startAngle + angleStep * col;
    const x = Math.round(rowRadius * Math.sin(angle) * 100) / 100;
    const z = Math.round(rowRadius * Math.cos(angle) * 100) / 100;

    // Rotation should point towards focus (0, 5, 0)
    // For amphitheater arc facing center, monitors face inward
    // In Three.js, rotationY rotates around Y axis (up)
    // Position angle is from Z-axis, to face center we need the opposite direction
    const rotationY = angle + Math.PI;

    const style = styles[i % styles.length];
    const channel = channels[i % channels.length];

    const spanGroup = spanGroupAssign[i] > 0 ? spanGroupAssign[i] : undefined;

    monitors.push({
      id: `m${i + 1}`,
      position: [x, Math.round(rowY * 100) / 100, z],
      rotationY: Math.round(rotationY * 100) / 100,
      size: [3.5, 2.2],
      style,
      channel,
      spanGroup,
    });
  }

  // Generate consoles (placed in a semicircle below)
  const consoles: ConsoleSpec[] = [];
  const consoleCount = consoleCounts[quality];

  for (let i = 0; i < consoleCount; i++) {
    const angle = -Math.PI / 2 + (i + 0.5) / consoleCount * Math.PI;
    const radius = 8;
    const consoleWidth = 5;

    consoles.push({
      position: [Math.round(radius * Math.sin(angle) * 100) / 100, 2, Math.round(radius * Math.cos(angle) * 100) / 100],
      rotationY: Math.round((angle + Math.PI / 2) * 100) / 100,
      width: consoleWidth,
      keys: 8 + Math.floor((i * 7) % 16),
      faders: 4 + Math.floor((i * 5) % 12),
      knobs: 3 + Math.floor((i * 3) % 9),
      antennas: 1 + Math.floor((i * 2) % 5),
    });
  }

  // Generate cables - deterministic based on console/monitor pairs
  const cables: [number, number, number][] = [];
  const cableCount = isReduced ? 6 : quality === 'high' ? 50 : 10;

  for (let i = 0; i < cableCount; i++) {
    const monitorIdx = i % monitors.length;
    const m = monitors[monitorIdx];
    cables.push([
      Math.round(m.position[0] * 100) / 100 + 0.5,
      0,
      Math.round(m.position[2] * 100) / 100 - 0.5
    ]);
  }

  // Add hanging cables from ceiling
  const hangingCount = quality === 'high' ? 15 : quality === 'low' ? 2 : 0;
  for (let i = 0; i < hangingCount; i++) {
    const angle = (i / hangingCount) * Math.PI * 2;
    const radius = 15;
    cables.push([
      Math.round(radius * Math.cos(angle) * 100) / 100,
      8 + (i * 2),
      Math.round(radius * Math.sin(angle) * 100) / 100
    ]);
  }

  // Determine highest monitor position
  const maxMonitorY = Math.max(...monitors.map(m => m.position[1] + m.size[1] / 2));

  // Aquarium (centered behind chair)
  const aquarium: MonitorSpec = {
    id: 'aquarium',
    position: [0, Math.round((maxMonitorY + 2) * 100) / 100, 0],
    rotationY: 0,
    size: [12, 8],
    style: 'double',
    channel: 'span',
    spanGroup: undefined,
  };

  // Chair position (center, low) - must be at least 8x smaller than top
  const chairY = Math.max(0.8, maxMonitorY / 10);

  return {
    focus: [0, 5, 0],
    chair: {
      position: [0, chairY, 0],
      height: chairY,
    },
    aquarium,
    monitors,
    consoles,
    cables,
  };
}

type Channel = 'static' | 'abstract' | 'ascii' | 'vector' | 'span';