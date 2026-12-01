import { describe, expect, test } from 'vitest';
import { detectQuality } from '../../src/lib/quality';

describe('quality detection', () => {
  test('detectQuality returns reduced when reducedMotion is true', () => {
    expect(detectQuality({ reducedMotion: true, coarsePointer: false, width: 1920 })).toBe('reduced');
  });

  test('detectQuality returns low when coarsePointer is true', () => {
    expect(detectQuality({ reducedMotion: false, coarsePointer: true, width: 390 })).toBe('low');
  });

  test('detectQuality returns low when deviceMemory is 2 or less', () => {
    expect(detectQuality({ reducedMotion: false, coarsePointer: false, width: 1440, deviceMemory: 2 })).toBe('low');
  });

  test('detectQuality returns high for capable devices', () => {
    expect(detectQuality({ reducedMotion: false, coarsePointer: false, width: 1440, deviceMemory: 8 })).toBe('high');
  });
});