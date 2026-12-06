import { test, expect } from '@playwright/test';

const SUBMIT = 'https://api.web3forms.com/submit';

async function fill(page: import('@playwright/test').Page, email: string) {
  await page.goto('/es/#contacto');
  await page.locator('#contacto astro-island:not([ssr])').waitFor({ state: 'attached' });
  const form = page.locator('#contacto form');
  await form.locator('[name=name]').fill('Ana');
  await form.locator('[name=email]').fill(email);
  await form.locator('[name=message]').fill('Hola');
  return form;
}

test('envio valido muestra contact.ok', async ({ page }) => {
  await page.route(SUBMIT, (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true}' })
  );
  const form = await fill(page, 'ana@example.com');
  await form.locator('button[type=submit]').click();
  await expect(page.locator('#contacto [role=status]')).toHaveText('¡Enviado!');
});

test('respuesta 500 muestra contact.error y mailto', async ({ page }) => {
  await page.route(SUBMIT, (r) =>
    r.fulfill({ status: 500, contentType: 'application/json', body: '{"success":false}' })
  );
  const form = await fill(page, 'ana@example.com');
  await form.locator('button[type=submit]').click();
  const status = page.locator('#contacto [role=status]');
  await expect(status).toContainText('Error al enviar');
  await expect(status.locator('a[href^="mailto:"]')).toBeVisible();
});

test('email invalido bloquea el envio con mensaje', async ({ page }) => {
  let called = false;
  await page.route(SUBMIT, (r) => {
    called = true;
    return r.fulfill({ status: 200, body: '{}' });
  });
  const form = await fill(page, 'no-es-email');
  await form.locator('button[type=submit]').click();
  await expect(page.locator('#contacto [role=alert]')).toBeVisible();
  expect(called).toBe(false);
});

test('sin JS el form hace POST nativo a Web3Forms y mailto visible', async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto('http://localhost:4321/es/');
  const form = page.locator('#contacto form');
  await expect(form).toHaveAttribute('method', /post/i);
  await expect(form).toHaveAttribute('action', SUBMIT);
  await expect(page.locator('#contacto a[href^="mailto:"]').first()).toBeVisible();
  await ctx.close();
});

test('enlaces a email, redes, LinkedIn y Workana', async ({ page }) => {
  await page.goto('/es/');
  const c = page.locator('#contacto');
  await expect(c.locator('a[href^="mailto:"]').first()).toBeVisible();
  for (const name of ['Instagram', 'LinkedIn', 'Workana']) {
    await expect(c.getByRole('link', { name })).toBeVisible();
  }
});

test('CTA de la home apunta a #contacto', async ({ page }) => {
  await page.goto('/es/');
  const href = await page.locator('[data-cta="contact"]').getAttribute('href');
  expect(href).toBe('#contacto');
});

for (const empty of ['name', 'message'] as const) {
  test(`${empty} vacio bloquea el envio con mensaje`, async ({ page }) => {
    let called = false;
    await page.route(SUBMIT, (r) => {
      called = true;
      return r.fulfill({ status: 200, body: '{}' });
    });
    const form = await fill(page, 'ana@example.com');
    await form.locator(`[name=${empty}]`).fill('');
    await form.locator('button[type=submit]').click();
    await expect(page.locator('#contacto [role=alert]')).toBeVisible();
    expect(called).toBe(false);
  });
}

test('CTA en detalle de proyecto va a /es/#contacto y aterriza en la seccion', async ({ page }) => {
  await page.goto('/es/motion/proyecto-1/');
  const cta = page.locator('[data-cta="contact"]');
  await expect(cta).toHaveAttribute('href', '/es/#contacto');
  await cta.click();
  await expect(page).toHaveURL(/\/es\/#contacto$/);
  await expect(page.locator('#contacto')).toBeInViewport();
});
