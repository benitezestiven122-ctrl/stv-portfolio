import { DataTexture, LinearFilter, RedFormat, UnsignedByteType } from 'three';

// Ported from docs/reference/heatwave.tsx (glyphField) without algorithm changes.
// The pure distance-field math is split out (signedFieldBytes) so it is testable without a canvas.

export type GlyphField = {
  texture: DataTexture;
  /** Field size in world units (ink + spread margin) */
  width: number;
  height: number;
  /** Spread distance in world units */
  spread: number;
  /** One pixel of the field, in world units */
  texel: number;
};

export const FONT_PX = 220;
export const SPREAD_PX = 22;
const INF = 1e20;

// Felzenszwalb's exact distance transform along one line: squared distance to the nearest zero
const transform1d = (f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) => {
  let k = 0;

  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;

  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);

    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }

    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }

  k = 0;

  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
};

// Squared distance from every pixel to the nearest pixel where `isTarget` holds
const distanceTo = (mask: Uint8Array, width: number, height: number, isTarget: (value: number) => boolean) => {
  const grid = new Float64Array(width * height);
  const size = Math.max(width, height);
  const f = new Float64Array(size);
  const d = new Float64Array(size);
  const v = new Int32Array(size);
  const z = new Float64Array(size + 1);

  for (let i = 0; i < grid.length; i++) grid[i] = isTarget(mask[i]) ? 0 : INF;

  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) f[y] = grid[y * width + x];
    transform1d(f, height, d, v, z);
    for (let y = 0; y < height; y++) grid[y * width + x] = d[y];
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) f[x] = grid[y * width + x];
    transform1d(f, width, d, v, z);
    for (let x = 0; x < width; x++) grid[y * width + x] = d[x];
  }

  return grid;
};

/** Binary mask (1 = ink) to a byte field: 128 on the edge, <128 inside, >128 outside (negative inside, as the heatwave shader expects). Rows flipped (v runs bottom to top). */
export function signedFieldBytes(mask: Uint8Array, width: number, height: number, spreadPx: number = SPREAD_PX): Uint8Array {
  const toInside = distanceTo(mask, width, height, (value) => value === 1);
  const toOutside = distanceTo(mask, width, height, (value) => value === 0);
  const data = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const signed = Math.sqrt(toInside[i]) - Math.sqrt(toOutside[i]);
      const value = Math.min(1, Math.max(0, 0.5 + signed / (spreadPx * 2)));

      data[(height - 1 - y) * width + x] = Math.round(value * 255);
    }
  }
  return data;
}

/**
 * One letter as a signed distance field, for the shader that carves it into a bevelled 3D solid: the glyph is drawn on
 * a canvas, then every pixel learns how far it is from the edge. Scaled so the ink stands `letterHeight` units tall.
 */
export function glyphField(char: string, font: string, letterHeight: number): GlyphField {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });

  if (!context) throw new Error('No 2D canvas');

  context.font = `400 ${FONT_PX}px ${font}`;

  const metrics = context.measureText(char);
  const inkWidth = Math.ceil(metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight);
  const inkHeight = Math.ceil(metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent);
  const width = inkWidth + SPREAD_PX * 2;
  const height = inkHeight + SPREAD_PX * 2;

  canvas.width = width;
  canvas.height = height;
  context.font = `400 ${FONT_PX}px ${font}`;
  context.fillStyle = '#fff';
  context.fillText(char, SPREAD_PX + metrics.actualBoundingBoxLeft, SPREAD_PX + metrics.actualBoundingBoxAscent);

  const pixels = context.getImageData(0, 0, width, height).data;
  const mask = new Uint8Array(width * height);

  for (let i = 0; i < mask.length; i++) mask[i] = pixels[i * 4 + 3] > 127 ? 1 : 0;

  const data = signedFieldBytes(mask, width, height);
  const texture = new DataTexture(data, width, height, RedFormat, UnsignedByteType);

  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;

  const scale = letterHeight / inkHeight;

  return { texture, width: width * scale, height: height * scale, spread: SPREAD_PX * scale, texel: scale };
}
