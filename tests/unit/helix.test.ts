import {
  HELIX_MIN_SLOTS,
  frontOffset,
  frontSlot,
  goalForSlot,
  helixSlots,
  nearestGoal,
  projectSlot,
  slotPosition,
} from '@/components/disciplines/helix';

describe('helix layout math', () => {
  it.each([
    [0, 0],
    [1, HELIX_MIN_SLOTS],
    [4, 8],
    [12, 12],
  ])('helixSlots(%i) has %i slots, whole repetitions, no gaps', (count, len) => {
    const s = helixSlots(count);
    expect(s).toHaveLength(len);
    if (count > 0) {
      expect(s.length % count).toBe(0);
      s.forEach((item, i) => expect(item).toBe(i % count));
    }
  });

  it('frontSlot / goalForSlot round-trip for every slot (odd and even n)', () => {
    for (const n of [1, 7, 8, 12]) {
      for (let s = 0; s < n; s++) {
        expect(frontSlot(goalForSlot(s, n), n)).toBe(s);
        expect(frontSlot(goalForSlot(s, n) + n * 3, n)).toBe(s);
        expect(frontSlot(goalForSlot(s, n) - n * 2, n)).toBe(s);
      }
    }
  });

  it('frontSlot is -1 for an empty helix and finite otherwise', () => {
    expect(frontSlot(0, 0)).toBe(-1);
    expect(frontOffset(0)).toBe(0);
    expect(Number.isFinite(slotPosition(0, 0, 0))).toBe(true);
  });

  it('the front slot sits at position 0 (faces the camera)', () => {
    for (const n of [1, 8, 12]) {
      const goal = goalForSlot(3 % n, n);
      expect(slotPosition(3 % n, goal, n)).toBeCloseTo(0);
    }
  });

  it('nearestGoal takes the short way round', () => {
    const n = 8;
    const goal = goalForSlot(0, n) + n * 5;
    const to = nearestGoal(goal, 7, n);
    expect(frontSlot(to, n)).toBe(7);
    expect(Math.abs(to - goal)).toBeLessThanOrEqual(n / 2);
    expect(nearestGoal(0, 0, 0)).toBe(0);
  });

  it('projectSlot: front card is centred, others are off-centre or culled', () => {
    const view = { width: 1200, height: 800, twist: 0.8, rise: 0.79, ratio: 2 };
    const n = 8;
    const goal = goalForSlot(2, n);
    const front = projectSlot(2, goal, n, view)!;
    expect(front.x).toBeCloseTo(600, 0);
    expect(front.y).toBeCloseTo(400, 0);
    expect(front.halfW).toBeGreaterThan(0);
    const other = projectSlot(3, goal, n, view);
    if (other) expect(Math.abs(other.y - 400)).toBeGreaterThan(10);
    expect(projectSlot(0, 0, 0, view)).toBeNull();
  });
});
