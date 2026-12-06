/** GLSL helper chain: `float bayer8(vec2)` returns a threshold in [0,1). */
/** Include-guarded (STV_BAYER8) so it can be concatenated more than once. */
export const BAYER8_GUARD = 'STV_BAYER8';
export const BAYER8_GLSL = /* glsl */ `
#ifndef STV_BAYER8
#define STV_BAYER8
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
#define bayer4(a) (bayer2(0.5 * (a)) * 0.25 + bayer2(a))
#define bayer8(a) (bayer4(0.5 * (a)) * 0.25 + bayer2(a))
#endif
`;

/**
 * GLSL `quantise` from DitherHelix. Needs `uniform vec3 uBackground, uAccent`
 * declared by the consumer. Mono blend fixed at 1 (pure tone scale).
 */
export const QUANTISE_GLSL = /* glsl */ `
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 toneScale(float t) {
  return t < 0.5
    ? mix(uBackground, uAccent, t * 2.0)
    : mix(uAccent, uBackground, (t - 0.5) * 2.0);
}
vec3 quantise(vec3 c, float threshold, float levels, float gamma) {
  float steps = max(levels - 1.0, 1.0);
  return toneScale(floor(pow(clamp(luma(c), 0.0, 1.0), gamma) * steps + threshold) / steps);
}
`;

// ---- JS mirrors (unit-tested; also used by the canvas implementations) ----
const fract = (v: number) => v - Math.floor(v);
export function bayer2(x: number, y: number): number {
  x = Math.floor(x);
  y = Math.floor(y);
  return fract(x / 2 + y * y * 0.75);
}
export function bayer4(x: number, y: number): number {
  return bayer2(0.5 * x, 0.5 * y) * 0.25 + bayer2(x, y);
}
export function bayer8(x: number, y: number): number {
  return bayer4(0.5 * x, 0.5 * y) * 0.25 + bayer2(x, y);
}
export function quantise(luma: number, threshold: number, levels: number, gamma: number): number {
  const steps = Math.max(levels - 1, 1);
  const l = Math.min(1, Math.max(0, luma));
  return Math.floor(Math.pow(l, gamma) * steps + threshold) / steps;
}
