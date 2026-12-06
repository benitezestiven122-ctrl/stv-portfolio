import { describe, expect, test } from 'vitest';
import { t, altLocalePath } from '../../src/i18n/ui';

describe('i18n UI translations', () => {
  test('t() translates cta.contact', () => {
    expect(t('es', 'cta.contact')).toBe('Contáctame');
    expect(t('en', 'cta.contact')).toBe('Contact me');
  });

  test('t() translates navigation items', () => {
    expect(t('es', 'nav.intro')).toBe('Intro');
    expect(t('en', 'nav.intro')).toBe('Intro');
    expect(t('es', 'nav.about')).toBe('Acerca de');
    expect(t('en', 'nav.about')).toBe('About');
  });

  test('altLocalePath switches es to en', () => {
    expect(altLocalePath('/es/motion/proyecto-1', 'en')).toBe('/en/motion/proyecto-1');
  });

  test('altLocalePath switches en to es', () => {
    expect(altLocalePath('/en/', 'es')).toBe('/es/');
  });
});