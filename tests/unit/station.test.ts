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
    expect(lo.cables.length).toBeLessThanOrEqual(15);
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
