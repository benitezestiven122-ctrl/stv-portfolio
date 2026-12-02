import { describe, expect, test } from 'vitest';
import { generateStation, spanRect } from '../../src/components/intro/station/station';

import { CABLE_FLOOR, sagCable } from '../../src/components/intro/station/cables';

describe('station generator', () => {
  const hi = generateStation(7, 'high');
  const lo = generateStation(7, 'low');

  test('determinista', () => {
    expect(generateStation(7, 'high')).toEqual(hi);
    expect(generateStation(7, 'low')).toEqual(lo);
  });

  test('cantidades por calidad', () => {
    expect(hi.monitors.length).toBeGreaterThanOrEqual(24);
    expect(lo.monitors.length).toBeLessThanOrEqual(12);
    expect(hi.cables.length).toBeGreaterThanOrEqual(40);
    // Controller ruling: the order's "≥15 visible in low" supersedes the plan's ≤15 cap.
    expect(lo.cables.length).toBeLessThanOrEqual(20);
  });

  test('todas las pantallas miran hacia el foco (silla)', () => {
    for (const m of hi.monitors) {
      const toFocus = Math.atan2(hi.focus[0] - m.position[0], hi.focus[2] - m.position[2]);
      expect(Math.abs(Math.atan2(Math.sin(toFocus - m.rotationY), Math.cos(toFocus - m.rotationY)))).toBeLessThan(0.35);
    }
  });

  test('el acuario es al menos 3× el área del monitor más grande', () => {
    const area = (s: [number, number]) => s[0] * s[1];
    expect(area(hi.aquarium.size)).toBeGreaterThanOrEqual(3 * Math.max(...hi.monitors.map(m => area(m.size))));
  });

  test('la silla es diminuta frente a la estación', () => {
    const top = Math.max(...hi.monitors.map(m => m.position[1] + m.size[1] / 2));
    expect(top / hi.chair.height).toBeGreaterThanOrEqual(8);
  });

  test('hay al menos 2 grupos span con ≥3 monitores', () => {
    const groups = new Map<number, number>();
    hi.monitors.forEach(m => m.spanGroup !== undefined && groups.set(m.spanGroup, (groups.get(m.spanGroup) ?? 0) + 1));
    expect([...groups.values()].filter(n => n >= 3).length).toBeGreaterThanOrEqual(2);
  });

  test('cada cable tiene ≥4 puntos y empieza en una consola o monitor', () => {
    const anchors = [...hi.consoles.map((c) => c.position), ...hi.monitors.map((m) => m.position)];
    for (const cable of hi.cables) {
      expect(cable.length).toBeGreaterThanOrEqual(4);
      expect(anchors.some((p) => p[0] === cable[0][0] && p[1] === cable[0][1] && p[2] === cable[0][2])).toBe(true);
    }
  });

  test('spanRect cubre los monitores del grupo', () => {
    const r = spanRect(hi.monitors.filter((m) => m.spanGroup === 0));
    expect(r.max[0]).toBeGreaterThan(r.min[0]);
    expect(r.max[1]).toBeGreaterThan(r.min[1]);
  });

  test('reduced determinista y chico', () => {
    const a = generateStation(3, 'reduced');
    expect(generateStation(3, 'reduced')).toEqual(a);
    expect(a.monitors.length).toBeLessThanOrEqual(12);
  });

  test('los cables nunca bajan del piso', () => {
    for (const st of [hi, lo, generateStation(3, 'reduced')])
      for (const c of st.cables) for (const p of c) expect(p[1]).toBeGreaterThanOrEqual(CABLE_FLOOR);
    const deep = sagCable([0, 0, 0], [1, 0, 0], 9);
    expect(Math.min(...deep.map((p) => p[1]))).toBeGreaterThanOrEqual(CABLE_FLOOR);
  });
});

describe('composición del spec (§5.2)', () => {
  const hi = generateStation(7, 'high');
  const lo = generateStation(7, 'low');
  const rd = generateStation(7, 'reduced');
  const area = (s: [number, number]) => s[0] * s[1];

  test('anfiteatro de 3-5 filas en todas las calidades, radio creciente con la altura', () => {
    for (const st of [hi, lo, rd]) {
      const rows = [...new Set(st.monitors.map((m) => m.row!))].sort((a, b) => a - b);
      expect(rows.length).toBeGreaterThanOrEqual(3);
      expect(rows.length).toBeLessThanOrEqual(5);
      const meanR = (r: number) => {
        const ms = st.monitors.filter((m) => m.row === r);
        return ms.reduce((s, m) => s + Math.hypot(m.position[0] - st.focus[0], m.position[2] - st.focus[2]), 0) / ms.length;
      };
      const meanY = (r: number) => st.monitors.filter((m) => m.row === r).reduce((s, m) => s + m.position[1], 0) / st.monitors.filter((m) => m.row === r).length;
      for (let i = 1; i < rows.length; i++) {
        expect(meanR(rows[i])).toBeGreaterThan(meanR(rows[i - 1]));
        expect(meanY(rows[i])).toBeGreaterThan(meanY(rows[i - 1]));
      }
    }
  });

  test('las filas son arcos (no una pared plana)', () => {
    const top = hi.monitors.filter((m) => m.row === 4);
    const zs = top.map((m) => m.position[2]);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(4);
  });

  test('pantallas de tamaños distintos', () => {
    for (const st of [hi, lo]) {
      const areas = st.monitors.map((m) => area(m.size));
      expect(Math.max(...areas) / Math.min(...areas)).toBeGreaterThanOrEqual(2.5);
      expect(new Set(st.monitors.map((m) => (m.size[1] / m.size[0]).toFixed(1))).size).toBeGreaterThanOrEqual(3);
    }
  });

  test('el acuario es la pantalla más grande, centrada detrás de la silla, en todas las calidades', () => {
    for (const st of [hi, lo, rd]) {
      expect(area(st.aquarium.size)).toBeGreaterThanOrEqual(3 * Math.max(...st.monitors.map((m) => area(m.size))));
      expect(Math.abs(st.aquarium.position[0] - st.chair.position[0])).toBeLessThan(0.01);
      expect(st.aquarium.position[2]).toBeGreaterThan(st.chair.position[2] + 5);
      for (const c of st.consoles) expect(st.aquarium.position[2]).toBeGreaterThan(c.position[2]);
    }
  });

  test('low genera holgura sobre los 15 cables visibles que pide la orden', () => {
    expect(lo.cables.length).toBeGreaterThanOrEqual(18);
    expect(lo.cables.length).toBeLessThanOrEqual(20);
  });
});
