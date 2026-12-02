import { describe, expect, test } from 'vitest';
import { glyphField, signedFieldBytes, SPREAD_PX } from '../../src/components/intro/title/sdfGlyph';

const hasCanvas = (() => {
  try {
    return !!document.createElement('canvas').getContext('2d');
  } catch {
    return false;
  }
})();

describe('sdfGlyph', () => {
  test('signedFieldBytes: dentro < 128, fuera > 128 (distancia con signo, negativa dentro)', () => {
    const w = 80, h = 80;
    const mask = new Uint8Array(w * h);
    for (let y = 30; y < 50; y++) for (let x = 30; x < 50; x++) mask[y * w + x] = 1;
    const f = signedFieldBytes(mask, w, h, SPREAD_PX);
    expect(f[40 * w + 40]).toBeLessThan(128);
    expect(f[5 * w + 5]).toBe(255);
    // just inside vs just outside the edge straddle 128
    expect(f[40 * w + 30]).toBeLessThanOrEqual(128);
    expect(f[40 * w + 29]).toBeGreaterThan(128);
  });

  // jsdom has no canvas without the `canvas` npm package; covered by e2e (canvas data-ready) otherwise
  test.skipIf(!hasCanvas)("glyphField('M', 'Sarpanch', 1) devuelve textura utilizable", () => {
    const g = glyphField('M', 'Sarpanch', 1);
    expect(g.texture.image.width).toBeGreaterThan(0);
    expect(g.width).toBeGreaterThan(0);
    expect(g.spread).toBeGreaterThan(0);
  });
});
