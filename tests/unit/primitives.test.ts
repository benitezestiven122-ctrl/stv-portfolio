import { describe, expect, test } from 'vitest';
import { primitiveFor } from '../../src/components/selector/primitives';

const SLUGS = ['motion', 'vj', 'ilustracion', 'desarrollo'];

describe('primitiveFor', () => {
  test('returns a distinct kind for each of the 4 discipline slugs', () => {
    const kinds = SLUGS.map(primitiveFor);
    expect(new Set(kinds).size).toBe(4);
  });

  test('maps each slug to its themed object', () => {
    expect(primitiveFor('ilustracion')).toBe('pencil');
    expect(primitiveFor('motion')).toBe('reel');
    expect(primitiveFor('vj')).toBe('mixer');
    expect(primitiveFor('desarrollo')).toBe('braces');
  });

  test('unknown slug falls back to a known kind without throwing', () => {
    expect(SLUGS.map(primitiveFor)).toContain(primitiveFor('nope'));
  });
});
