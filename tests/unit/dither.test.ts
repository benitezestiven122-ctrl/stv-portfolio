import { describe, it, expect } from 'vitest';
import { bayer8, quantise, BAYER8_GLSL, BAYER8_GUARD } from '../../src/lib/dither/bayer.glsl';
import { DITHER_CELL, DITHER_CELL_LOW, DITHER_PAGE, DITHER_LIT } from '../../src/lib/dither/constants';
import { applyDitherEdge, edgeCoverage, ditherGrid } from '../../src/lib/dither/ditherEdge';

describe('dither', () => {
  it('bayer8: 64 unique thresholds in [0,1)', () => {
    const s = new Set<number>();
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const v = bayer8(x, y);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      s.add(v);
    }
    expect(s.size).toBe(64);
  });
  it('bayer8 tiles every 8', () => {
    expect(bayer8(9, 10)).toBe(bayer8(1, 2));
  });
  it('quantise steps', () => {
    expect(quantise(0, 0.5, 4, 1)).toBe(0);
    expect(quantise(1, 0.5, 4, 1)).toBe(1);
    expect(quantise(0.5, 0.9, 3, 1)).toBe(0.5);
  });
  it('constants', () => {
    expect(DITHER_CELL).toBe(3);
    expect(DITHER_CELL_LOW).toBe(2.5);
    expect(DITHER_PAGE).toBe('#160a1a');
    expect(DITHER_LIT).toBe('#78c0e0');
    expect(BAYER8_GLSL).toContain('bayer8');
  });
  it('edgeCoverage full at edges, zero in middle', () => {
    expect(edgeCoverage(0)).toBe(1);
    expect(edgeCoverage(1)).toBe(1);
    expect(edgeCoverage(0.5)).toBe(0);
  });
  it('applyDitherEdge wraps main for out vec4 and gl_FragColor', () => {
    const a = applyDitherEdge('#version 300 es\nprecision highp float;\nout vec4 o;\nvoid main(){ o=vec4(1.); }');
    expect(a).toContain('ditherEdgeInnerMain');
    expect(a.indexOf('#version')).toBe(0);
    expect(a).toContain('o = vec4(vec3(0.0863');
    const b = applyDitherEdge('void main(){ gl_FragColor=vec4(1.); }', { band: 0.3 });
    expect(b).toContain('gl_FragColor = vec4(vec3(');
    expect(b).toContain('0.3000');
  });
  it('ditherGrid converts CSS px to device-px cells', () => {
    expect(ditherGrid(1000, 500, 1, 3)).toEqual({ cols: 334, rows: 167 });
    expect(ditherGrid(1000, 500, 2, 3)).toEqual({ cols: 667, rows: 334 });
    expect(ditherGrid(390, 844, 3, 2.5)).toEqual({ cols: 468, rows: 1013 });
  });
  it('bayer helpers are include-guarded; double inclusion gives one definition', () => {
    expect(BAYER8_GLSL).toContain('#ifndef ' + BAYER8_GUARD);
    expect(BAYER8_GLSL).toContain('#endif');
    const src = '#version 300 es\nprecision highp float;\nout vec4 o;\n' + BAYER8_GLSL + '\nvoid main(){ o=vec4(bayer8(gl_FragCoord.xy)); }';
    const out = applyDitherEdge(src);
    expect(out.match(/float bayer2\(/g)).toHaveLength(1);
    expect(out.match(/#define bayer8/g)).toHaveLength(1);
  });
});
