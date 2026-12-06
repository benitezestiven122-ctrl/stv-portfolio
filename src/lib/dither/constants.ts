/** Dither cell size in device pixels (original reference: 7.5). */
export const DITHER_CELL = 3;
/** Cell size when quality is `low`. */
export const DITHER_CELL_LOW = 2.5;
export const DITHER_PAGE = '#160a1a';
export const DITHER_LIT = '#78c0e0';

export function ditherCell(quality: 'high' | 'low' | 'reduced'): number {
  return quality === 'low' ? DITHER_CELL_LOW : DITHER_CELL;
}
