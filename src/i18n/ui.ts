import type { Locale } from '../lib/shared';

export type UiKey =
  | 'cta.contact' | 'nav.intro' | 'nav.about' | 'nav.disciplines' | 'nav.contact'
  | 'selector.boot' | 'selector.hint'
  | 'contact.send' | 'contact.ok' | 'contact.error' | 'contact.mailto'
  | 'contact.name' | 'contact.email' | 'contact.message' | 'contact.invalid' | 'contact.sending'
  | 'project.back' | 'gallery.label' | 'gallery.prev' | 'gallery.next'
  | 'hook.title' | 'hook.body'
  | 'footer.edit' | 'footer.rights';

const translations: Record<Locale, Record<UiKey, string>> = {
  es: {
    'cta.contact': 'Contáctame',
    'nav.intro': 'Intro',
    'nav.about': 'Acerca de',
    'nav.disciplines': 'Disciplinas',
    'nav.contact': 'Contacto',
    'selector.boot': 'Arrancar',
    'selector.hint': 'Usar arriba/abajo para navegar, Enter para seleccionar',
    'contact.send': 'Enviar',
    'contact.ok': '¡Enviado!',
    'contact.error': 'Error al enviar',
    'contact.mailto': 'mailto:',
    'contact.name': 'Nombre',
    'contact.email': 'Email',
    'contact.message': 'Mensaje',
    'contact.invalid': 'Completa nombre, email válido y mensaje',
    'contact.sending': 'Enviando...',
    'project.back': 'Volver',
    'gallery.label': 'Galería del proyecto',
    'gallery.prev': 'Imagen anterior',
    'gallery.next': 'Imagen siguiente',
    'hook.title': 'Creativo multidisciplinario.',
    'footer.edit': 'Editar',
    'footer.rights': 'Todos los derechos reservados.',
    'hook.body': 'Combino software y técnicas análogas para crear productos, servicios y experiencias únicas, a la medida y de calidad profesional.'
  },
  en: {
    'cta.contact': 'Contact me',
    'nav.intro': 'Intro',
    'nav.about': 'About',
    'nav.disciplines': 'Disciplines',
    'nav.contact': 'Contact',
    'selector.boot': 'Boot',
    'selector.hint': 'Use up/down to navigate, Enter to select',
    'contact.send': 'Send',
    'contact.ok': 'Sent!',
    'contact.error': 'Send error',
    'contact.mailto': 'mailto:',
    'contact.name': 'Name',
    'contact.email': 'Email',
    'contact.message': 'Message',
    'contact.invalid': 'Fill in name, a valid email and message',
    'contact.sending': 'Sending...',
    'project.back': 'Back',
    'gallery.label': 'Project gallery',
    'gallery.prev': 'Previous image',
    'gallery.next': 'Next image',
    'hook.title': 'Multidisciplinary creative.',
    'footer.edit': 'Edit',
    'footer.rights': 'All rights reserved.',
    'hook.body': 'I combine software and analog techniques to create unique products, services and experiences — tailored and professional-grade.'
  }
};

export function t(locale: Locale, key: UiKey): string {
  return translations[locale][key] ?? key;
}

export function altLocalePath(path: string, to: Locale): string {
  const from = path.replace(/\/$/, '').split('/');
  const current = from[1] === 'en' ? 'en' : 'es';

  if (to === current) {
    return path.replace(/\/$/, '') + '/';
  }

  return path.replace(`/${current}/`, `/${to}/`);
}