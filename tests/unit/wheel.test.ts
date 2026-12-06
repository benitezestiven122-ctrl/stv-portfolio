import { cardPose, frontIndex, maxTurn, settleTurn, turnForFront, wheelMetrics } from '@/components/disciplines/wheel';

describe('wheel math', () => {
  it.each([1, 4, 12])('metrics are finite for %i items (no division by zero)', (n) => {
    for (const [w, h] of [[1280, 720], [390, 600], [0, 0]]) {
      const m = wheelMetrics(w, h, n);
      for (const v of Object.values(m)) expect(Number.isFinite(v)).toBe(true);
      expect(m.ringScale).toBeGreaterThan(0);
      expect(m.ringScale).toBeLessThanOrEqual(1);
    }
  });

  it('metrics with 0 items do not divide by zero', () => {
    const m = wheelMetrics(1280, 720, 0);
    for (const v of Object.values(m)) expect(Number.isFinite(v)).toBe(true);
  });

  it('the ring closes: more items shrink ring cards, few items keep them full size', () => {
    expect(wheelMetrics(1280, 720, 1).ringScale).toBe(1);
    expect(wheelMetrics(1280, 720, 12).ringScale).toBeLessThan(wheelMetrics(1280, 720, 4).ringScale);
  });

  it('mobile cards use more of the width', () => {
    expect(wheelMetrics(390, 600, 6).cardW).toBeGreaterThan(390 * 0.34);
  });

  it.each([1, 4, 12])('every card has a finite pose on ring and drum (%i items)', (n) => {
    const m = wheelMetrics(1280, 720, n);
    for (const t of [0, 0.5, 1, 1 + (n - 1) / 2, n]) {
      for (let i = 0; i < n; i++) {
        const p = cardPose(i, t, n, m);
        expect(p.transform).not.toMatch(/NaN|Infinity/);
        expect(p.scale).toBeGreaterThan(0);
        expect([0, 1]).toContain(p.opacity);
      }
    }
  });

  it('on the drum the front card is centred and flat; far cards are culled', () => {
    const m = wheelMetrics(1280, 720, 12);
    const front = cardPose(3, 4, 12, m);
    expect(front.opacity).toBe(1);
    expect(front.transform).toContain('rotateX(0deg)');
    expect(front.transform).toContain('translateX(0px)');
    expect(cardPose(9, 4, 12, m).opacity).toBe(0);
    expect(front.z).toBeGreaterThan(cardPose(4, 4, 12, m).z);
  });

  it('on the ring every card is visible (none culled)', () => {
    const m = wheelMetrics(1280, 720, 12);
    for (let i = 0; i < 12; i++) expect(cardPose(i, 0, 12, m).opacity).toBe(1);
  });

  it('turn <-> front index round-trips and clamps', () => {
    expect(maxTurn(1)).toBe(1);
    expect(maxTurn(12)).toBe(12);
    expect(maxTurn(0)).toBe(0);
    for (const n of [1, 4, 12]) {
      for (let i = 0; i < n; i++) expect(frontIndex(turnForFront(i, n), n)).toBe(i);
    }
    expect(turnForFront(-1, 4)).toBe(1);
    expect(turnForFront(99, 4)).toBe(4);
    expect(frontIndex(0, 4)).toBe(0);
    expect(frontIndex(0.3, 4)).toBe(0);
    expect(frontIndex(99, 4)).toBe(3);
    expect(frontIndex(1, 0)).toBe(0);
  });

  it('settleTurn lands on an item, never between two, and stays in range', () => {
    expect(settleTurn(2.4, 4)).toBe(2);
    expect(settleTurn(2.6, 4)).toBe(3);
    expect(settleTurn(-3, 4)).toBe(0);
    expect(settleTurn(40, 4)).toBe(4);
    expect(settleTurn(0.3, 4)).toBe(0);
  });
});
