import { describe, it, expect } from 'vitest';
import { createFpsMeter } from '../../src/components/intro/fpsMeter';

describe('fpsMeter', () => {
  it('is 0 with <2 frames', () => {
    const m = createFpsMeter();
    expect(m.fps()).toBe(0);
    expect(m.tick(0)).toBe(0);
  });
  it('averages steady 60fps', () => {
    const m = createFpsMeter();
    let f = 0;
    for (let i = 0; i < 100; i++) f = m.tick(i * (1000 / 60));
    expect(f).toBeCloseTo(60, 0);
  });
  it('forgets frames outside the window', () => {
    const m = createFpsMeter(1000);
    for (let i = 0; i < 60; i++) m.tick(i * 10); // 100fps burst
    let f = 0;
    for (let i = 0; i < 100; i++) f = m.tick(600 + i * 50); // then 20fps
    expect(f).toBeCloseTo(20, 0);
  });
});
