import {
  HALO_MIN_SLOTS,
  T,
  cameraAt,
  cardShown,
  cardStart,
  framings,
  frontSlot,
  goalForSlot,
  haloSlots,
  introYaw,
  nearestGoal,
  snapYaw,
} from '@/components/disciplines/halo';

const TAU = Math.PI * 2;

describe('halo ring layout', () => {
  it.each([
    [0, 0],
    [1, HALO_MIN_SLOTS],
    [4, 12],
    [5, 15],
    [12, 12],
    [20, 20],
  ])('haloSlots(%i) has %i slots, whole repetitions', (count, len) => {
    const s = haloSlots(count);
    expect(s).toHaveLength(len);
    s.forEach((item, k) => expect(item).toBe(k % count));
  });

  it('frontSlot / goalForSlot round-trip for every slot', () => {
    for (const n of [1, 7, 12, 15]) {
      for (let s = 0; s < n; s++) {
        expect(frontSlot(goalForSlot(s, n), n)).toBe(s);
        expect(frontSlot(goalForSlot(s, n) + 5 * TAU, n)).toBe(s);
        expect(frontSlot(goalForSlot(s, n) - 3 * TAU, n)).toBe(s);
      }
    }
  });

  it('empty ring: frontSlot -1, goals 0', () => {
    expect(frontSlot(1, 0)).toBe(-1);
    expect(goalForSlot(3, 0)).toBe(0);
    expect(nearestGoal(2, 1, 0)).toBe(0);
  });

  it('nearestGoal takes the short way round and keeps the slot', () => {
    const n = 12;
    const yaw = goalForSlot(0, n) + 4 * TAU;
    for (let s = 0; s < n; s++) {
      const g = nearestGoal(yaw, s, n);
      expect(Math.abs(g - yaw)).toBeLessThanOrEqual(Math.PI + 1e-9);
      expect(frontSlot(g, n)).toBe(s);
    }
  });

  it('snapYaw lands on the nearest slot without unwrapping', () => {
    const n = 12;
    const a = TAU / n;
    const yaw = goalForSlot(3, n) + 7 * TAU + a * 0.3;
    const snapped = snapYaw(yaw, n);
    expect(Math.abs(snapped - yaw)).toBeCloseTo(a * 0.3, 9);
    expect(frontSlot(snapped, n)).toBe(3);
  });
});

describe('halo ring timeline', () => {
  it('cards start in order, inside the build window, and are all shown by its end', () => {
    for (const n of [1, 12, 24]) {
      let prev = -Infinity;
      for (let k = 0; k < n; k++) {
        const s = cardStart(k, n);
        expect(s).toBeGreaterThanOrEqual(prev);
        expect(s).toBeGreaterThanOrEqual(T.build[0]);
        prev = s;
        expect(cardShown(0, k, n)).toBe(0);
        expect(cardShown(T.build[1], k, n)).toBe(1);
      }
    }
  });

  it('introYaw turns one way and rests at 0 from T.end', () => {
    let prev = introYaw(0);
    expect(prev).toBeCloseTo(-Math.PI, 9);
    for (let t = 0.05; t <= T.end + 1; t += 0.05) {
      const y = introYaw(t);
      expect(y).toBeGreaterThanOrEqual(prev - 1e-12);
      prev = y;
    }
    expect(introYaw(T.end)).toBeCloseTo(0, 12);
  });

  it('camera starts outside (pulled in) and ends exactly inside', () => {
    for (const [w, h] of [
      [1200, 780],
      [390, 640],
      [1, 1],
      [800, 800],
    ]) {
      const { outside, inside } = framings(w, h);
      for (const v of [...Object.values(outside), ...Object.values(inside)]) expect(Number.isFinite(v)).toBe(true);
      expect(inside.vfov).toBeGreaterThan(30);
      expect(inside.vfov).toBeLessThanOrEqual(160);
      const end = cameraAt(T.end, outside, inside);
      for (const k of Object.keys(inside) as (keyof typeof inside)[]) expect(end[k]).toBeCloseTo(inside[k], 9);
      const start = cameraAt(0, outside, inside);
      expect(start.pz).toBeCloseTo(outside.pz * 0.86, 9);
      expect(start.vfov).toBe(outside.vfov);
    }
  });
});
