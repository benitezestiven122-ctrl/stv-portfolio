import React, { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n/ui';
import type { Locale } from '../../lib/shared';

const ENDPOINT = 'https://api.web3forms.com/submit';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type State = 'idle' | 'invalid' | 'sending' | 'ok' | 'error';

export default function ContactForm({ locale, email, accessKey }: { locale: Locale; email: string; accessKey: string }) {
  const [state, setState] = useState<State>('idle');
  const formRef = useRef<HTMLFormElement>(null);

  // Only once hydrated: take over validation. Without JS the native form still posts.
  useEffect(() => {
    formRef.current?.setAttribute('novalidate', '');
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const filled = (k: string) => String(data.get(k) ?? '').trim() !== '';
    if (!filled('name') || !filled('message') || !EMAIL_RE.test(String(data.get('email') ?? ''))) {
      setState('invalid');
      return;
    }
    setState('sending');
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: data
      });
      if (!res.ok) throw new Error(String(res.status));
      setState('ok');
      form.reset();
    } catch {
      setState('error');
    }
  }

  return (
    <form ref={formRef} className="stv-form" method="POST" action={ENDPOINT} onSubmit={onSubmit}>
      <input type="hidden" name="access_key" value={accessKey} />
      <input type="checkbox" name="botcheck" className="stv-form__honey" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <label>{t(locale, 'contact.name')}<input name="name" required autoComplete="name" /></label>
      <label>{t(locale, 'contact.email')}<input name="email" type="email" required autoComplete="email" aria-invalid={state === 'invalid'} /></label>
      <label>{t(locale, 'contact.message')}<textarea name="message" rows={5} required /></label>
      <button type="submit" disabled={state === 'sending'}>{t(locale, 'contact.send')}</button>
      {state === 'invalid' && <p role="alert" className="stv-form__alert">{t(locale, 'contact.invalid')}</p>}
      <p role="status" className="stv-form__status">
        {state === 'sending' && t(locale, 'contact.sending')}
        {state === 'ok' && t(locale, 'contact.ok')}
        {state === 'error' && (
          <>
            {t(locale, 'contact.error')} <a href={`${t(locale, 'contact.mailto')}${email}`}>{email}</a>
          </>
        )}
      </p>
    </form>
  );
}
