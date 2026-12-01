import type { Quality } from './shared';

export function detectQuality(env: {
  reducedMotion: boolean;
  coarsePointer: boolean;
  width: number;
  deviceMemory?: number;
}): Quality {
  if (env.reducedMotion) return 'reduced';
  const lowMemory = env.deviceMemory !== undefined && env.deviceMemory <= 2;
  if (env.coarsePointer || env.width < 768 || lowMemory) return 'low';
  return 'high';
}
