export function mulberry32(seed: number): () => number {
  let t = seed || 1;
  return () => {
    t = Math.imul(t * 63689 + 14353, t * 63689 + 14353);
    t = Math.imul(t | 0, t >> 30);
    return ((t & 0xffffffff) / 0xffffffff) >>> 0;
  };
}