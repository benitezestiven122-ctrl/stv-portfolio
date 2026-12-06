import { describe, expect, test } from 'vitest';
import { KEYWORDS, nextInterruption, type KeywordCandidate } from '../../src/data/keywords';
import { mulberry32 } from '../../src/components/intro/station/rng';

const pool: KeywordCandidate[] = [
  ...Array.from({ length: 10 }, (_, i) => ({ id: `m${i}` })),
  { id: 'g0', group: 1 }, { id: 'g1', group: 1 }, { id: 'g2', group: 2 }, { id: 'g3', group: 2 }, { id: 'g4', group: 2 },
];

function run(seed: number, n = 400) {
  const rng = mulberry32(seed);
  const out = [];
  let t = 0;
  for (let i = 0; i < n; i++) {
    const it = nextInterruption(rng, t, pool, KEYWORDS.length);
    out.push({ ...it, prev: t });
    t = it.start;
  }
  return out;
}

describe('keywords scheduler', () => {
  const runs = run(5);
  test('interrumpe 1-3 monitores cada 3-6 s, duración 1.2-2 s', () => {
    for (const r of runs) {
      expect(r.monitorIds.length).toBeGreaterThanOrEqual(1);
      expect(r.monitorIds.length).toBeLessThanOrEqual(3);
      expect(new Set(r.monitorIds).size).toBe(r.monitorIds.length);
      expect(r.start - r.prev).toBeGreaterThanOrEqual(3);
      expect(r.start - r.prev).toBeLessThanOrEqual(6);
      expect(r.until - r.start).toBeGreaterThanOrEqual(1.2);
      expect(r.until - r.start).toBeLessThanOrEqual(2);
      expect(r.word).toBeGreaterThanOrEqual(0);
      expect(r.word).toBeLessThan(KEYWORDS.length);
    }
  });
  test('nunca un grupo span completo ni ids fuera del pool', () => {
    const ids = new Set(pool.map((p) => p.id));
    for (const r of runs) {
      for (const id of r.monitorIds) expect(ids.has(id)).toBe(true);
      expect(['g0', 'g1'].every((g) => r.monitorIds.includes(g))).toBe(false);
      expect(['g2', 'g3', 'g4'].every((g) => r.monitorIds.includes(g))).toBe(false);
    }
  });
  test('determinista con seed', () => {
    expect(run(5, 50)).toEqual(run(5, 50));
    expect(run(6, 50)).not.toEqual(run(5, 50));
  });
  test('lista con ES y EN', () => {
    expect(KEYWORDS.length).toBeGreaterThanOrEqual(16);
    for (const k of KEYWORDS) expect(k.es && k.en).toBeTruthy();
  });
});
