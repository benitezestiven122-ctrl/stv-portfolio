import { describe, expect, test } from 'vitest';
import { AMARANTH, consoleParts } from '../../src/components/intro/station/consoleParts';
import { generateStation } from '../../src/components/intro/station/station';
import type { Quality } from '../../src/lib/shared';

const count = (q: Quality) => {
  const totals = { keys: 0, faders: 0, knobs: 0, leds: 0 };
  for (const c of generateStation(7, q).consoles) {
    const p = consoleParts(c, q);
    totals.keys += p.keys.length;
    totals.faders += p.faders.length;
    totals.knobs += p.knobs.length;
    totals.leds += p.leds.length;
  }
  return totals;
};

describe('consolas con controles en relieve', () => {
  test('el amaranto es el token de marca', () => {
    expect(AMARANTH).toBe(0x9c0d38);
  });

  test('cantidades por calidad: high > low > reduced, reduced sin faders ni LEDs', () => {
    const hi = count('high');
    const lo = count('low');
    const rd = count('reduced');
    expect(lo.keys).toBeGreaterThan(0);
    expect(lo.faders).toBeGreaterThan(0);
    expect(lo.knobs).toBeGreaterThan(0);
    expect(lo.leds).toBeGreaterThan(0);
    expect(hi.keys).toBeGreaterThan(lo.keys);
    expect(lo.keys).toBeGreaterThan(rd.keys);
    expect(hi.knobs).toBeGreaterThan(lo.knobs);
    expect(rd.faders).toBe(0);
    expect(rd.leds).toBe(0);
    // Moderate on low: two consoles, a few draw calls and well under two hundred instances in total.
    expect(lo.keys + lo.faders + lo.knobs + lo.leds).toBeLessThan(160);
  });

  test('los controles quedan sobre la carcasa y dentro de su huella', () => {
    for (const q of ['high', 'low', 'reduced'] as const) for (const c of generateStation(7, q).consoles) {
      const p = consoleParts(c, q);
      for (const part of [...p.keys, ...p.faders, ...p.knobs, ...p.leds]) {
        expect(Math.abs(part.o[0])).toBeLessThan(c.width / 2);
        expect(part.o[1]).toBeGreaterThan(0);
        expect(Math.abs(part.o[2])).toBeLessThan(0.8);
      }
    }
  });
});
