# Deploy en Cloudflare Pages (plan gratuito)

## 1. Crear el proyecto
1. Cloudflare Dashboard > Workers & Pages > Create > Pages > Connect to Git.
2. Build command: `npm run build`. Output directory: `dist`. Node >= 22.23.4 (variable `NODE_VERSION`).

## 2. Variables de entorno (Production y Preview)
- `SANITY_PROJECT_ID`: id del proyecto Sanity (vacio = contenido placeholder).
- `SANITY_DATASET`: normalmente `production`.
- `PUBLIC_WEB3FORMS_KEY`: access key publica de Web3Forms.

El studio (`studio/`) usa `SANITY_STUDIO_PROJECT_ID` y `SANITY_STUDIO_DATASET` en su propio entorno.

## 3. Rebuild al publicar en Sanity
1. Cloudflare: Settings > Builds > Deploy hooks > crear hook (rama `main`/`master`) y copiar la URL.
2. Sanity (manage.sanity.io) > API > Webhooks > crear: URL = deploy hook, metodo POST, evento Create/Update/Delete, dataset `production`.

## 4. Deploy manual (lo ejecuta el usuario)
```
npm run build
npx wrangler login
npx wrangler pages deploy dist
```

## 5. Dominio / URL
`site` en `astro.config.mjs` y `public/robots.txt` usan el placeholder `https://stv-motions.pages.dev`. Cambialo al dominio real antes del deploy final (afecta canonical, OG y hreflang).
