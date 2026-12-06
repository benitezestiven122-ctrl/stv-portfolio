import {
  MIN_SLOTS,
  FRONT_AT,
  corridorSlots,
  slotProgress,
  frontSlot,
  timeForFront,
  opacityForProgress,
  loopDuration,
} from '@/components/disciplines/corridor';

describe('corridor layout math', () => {
  it('fills at least MIN_SLOTS with whole repetitions, no gaps', () => {
    expect(corridorSlots(0)).toEqual([]);
    for (const n of [1, 3, 4, 5, 12]) {
      const slots = corridorSlots(n);
      expect(slots.length).toBeGreaterThanOrEqual(Math.max(MIN_SLOTS, n));
      expect(slots.length % n).toBe(0);
      slots.forEach((item, s) => expect(item).toBe(s % n));
    }
    expect(corridorSlots(1)).toHaveLength(MIN_SLOTS);
    expect(corridorSlots(12)).toHaveLength(12);
  });

  it('slot progress is in [0,1) and evenly spaced', () => {
    for (const n of [8, 12]) {
      const ps = Array.from({ length: n }, (_, s) => slotProgress(0.37, s, n)).sort((a, b) => a - b);
      ps.forEach((p) => expect(p >= 0 && p < 1).toBe(true));
      for (let i = 1; i < n; i++) expect(ps[i] - ps[i - 1]).toBeCloseTo(1 / n, 9);
    }
    expect(slotProgress(-0.25, 0, 8)).toBeCloseTo(0.75, 9);
  });

  it('always has a front slot and no NaN for any count/time', () => {
    for (const items of [1, 4, 12]) {
      const n = corridorSlots(items).length;
      for (let t = 0; t < 1; t += 0.013) {
        const f = frontSlot(t, n);
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThan(n);
        expect(slotProgress(t, f, n)).toBeLessThanOrEqual(FRONT_AT + 1e-9);
      }
    }
    expect(frontSlot(0.5, 0)).toBe(-1);
  });

  it('timeForFront brings that slot to the front', () => {
    for (const n of [8, 12]) {
      for (let s = 0; s < n; s++) expect(frontSlot(timeForFront(s, n), n)).toBe(s);
    }
    expect(timeForFront(0, 0)).toBe(0);
  });

  it('fades in/out at the ends and is finite', () => {
    expect(opacityForProgress(0)).toBe(0);
    expect(opacityForProgress(0.5)).toBe(1);
    expect(opacityForProgress(0.999)).toBeLessThan(0.1);
    expect(Number.isFinite(loopDuration(0))).toBe(true);
    expect(loopDuration(12)).toBeGreaterThan(loopDuration(8) - 1e-9);
  });
});
