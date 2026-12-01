import { type MonitorSpec } from './layout';

export function generateCables(
  consoles: ConsoleSpec[],
  monitors: MonitorSpec[],
  numPoints: number = 10
): [number, number, number][] {
  const cables: [number, number, number][] = [];

  // Connect each console to nearest monitors
  for (const console of consoles) {
    const nearbyMonitors = monitors.filter(m => {
      const dist = Math.hypot(
        m.position[0] - console.position[0],
        m.position[2] - console.position[2]
      );
      return dist < 15;
    });

    for (let i = 0; i < Math.min(nearbyMonitors.length, 2); i++) {
      const monitor = nearbyMonitors[i];
      // Add cable points with catenary-like distribution
      for (let j = 0; j < numPoints / (consoles.length * 2 || 1); j++) {
        const t = j / (numPoints / (consoles.length * 2 || 1) - 1 || 1);
        const x = console.position[0] + (monitor.position[0] - console.position[0]) * t + (Math.random() - 0.5) * 2;
        const z = console.position[2] + (monitor.position[2] - console.position[2]) * t + (Math.random() - 0.5) * 2;
        cables.push([x, 0, z]);
      }
    }
  }

  // Add hanging cables from ceiling (random points)
  for (let i = 0; i < numPoints / 4; i++) {
    cables.push([
      Math.random() * 20 - 10,
      Math.random() * 15 + 5,
      Math.random() * 20 - 10
    ]);
  }

  return cables;
}