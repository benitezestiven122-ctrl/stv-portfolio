import { describe, expect, test } from 'vitest';
import { primitiveFor } from '../../src/components/selector/primitives';

const SLUGS = ['3d', 'ilustracion', 'motion', 'vj', 'diseno-web', 'desarrollo-web'];

describe('primitiveFor', () => {
  test('returns a distinct kind for each of the 6 discipline slugs', () => {
    const kinds = SLUGS.map(primitiveFor);
    expect(new Set(kinds).size).toBe(6);
  });

  test('maps each slug to its themed object', () => {
    expect(primitiveFor('3d')).toBe('cube');
    expect(primitiveFor('ilustracion')).toBe('pencil');
    expect(primitiveFor('motion')).toBe('reel');
    expect(primitiveFor('vj')).toBe('mixer');
    expect(primitiveFor('diseno-web')).toBe('window');
    expect(primitiveFor('desarrollo-web')).toBe('braces');
  });

  test('unknown slug falls back to a known kind without throwing', () => {
    expect(SLUGS.map(primitiveFor)).toContain(primitiveFor('nope'));
  });
});
