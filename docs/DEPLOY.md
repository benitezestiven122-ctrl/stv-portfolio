# Deploy en Cloudflare Pages (plan gratuito)

Sitio estatico (Astro `output: 'static'`) -> carpeta `dist/`, publicado como Worker con assets estaticos (`wrangler.toml`: `[assets] directory = "./dist"`, nombre `stv-motions`). Comando de deploy: `npx wrangler deploy` (no `wrangler pages deploy`).

Ya preparado en el repo:
- `wrangler.toml`: nombre `stv-motions`, assets en `./dist`, 404 propio (`not_found_handling = "404-page"`).
- `public/_redirects`: `/` -> `/es/` (301).
- `public/_headers`: cabeceras de seguridad y cache (`/_astro/*` inmutable).
- `src/pages/404.astro` -> `dist/404.html` (Pages lo sirve en rutas inexistentes).
- `robots.txt` y `sitemap-index.xml` generados con el dominio de `PUBLIC_SITE_URL`.

Limites del plan Free que cumple el build: 20.000 archivos (hay ~250), 25 MiB por archivo (el mayor < 5 MiB).

## Importante: las variables se leen al construir

Todas las variables (`PUBLIC_*`, `SANITY_*`) se incrustan en el HTML durante `npm run build`.
- Deploy manual (wrangler): las variables salen del archivo `.env` local. Las variables del dashboard de Cloudflare NO se aplican.
- Deploy por Git (Cloudflare construye): las variables salen de Pages > Settings > Variables and Secrets.

| Variable | Obligatoria | Valor |
|---|---|---|
| `PUBLIC_SITE_URL` | si | URL final sin barra final. Por defecto `https://stv-motions.pages.dev` |
| `PUBLIC_WEB3FORMS_KEY` | si, para el formulario | Access key de web3forms.com (es publica) |
| `PUBLIC_STUDIO_URL` | no | URL del Sanity Studio. Vacia = sin link "Editar" |
| `SANITY_PROJECT_ID` | no | Vacia = contenido placeholder |
| `SANITY_DATASET` | no | `production` |

## Opcion A: deploy manual con wrangler (recomendada para empezar)

Requisitos: cuenta Cloudflare gratuita, Node >= 22.

1. Crea `.env` (esta ignorado por git):
   ```
   Copy-Item .env.example .env
   ```
   Edita `.env`: pon tu `PUBLIC_WEB3FORMS_KEY` real y `PUBLIC_SITE_URL`. Deja vacio lo que no uses.
2. Verifica y construye:
   ```
   npm ci
   npx vitest run
   npm run build
   ```
3. Inicia sesion en Cloudflare (abre el navegador):
   ```
   npx wrangler login
   ```
4. Crea el proyecto (solo la primera vez):
   ```
   npx wrangler pages project create stv-motions --production-branch=main
   ```
   Si el nombre `stv-motions` esta ocupado, usa otro y cambialo tambien en `wrangler.toml`. La URL sera `https://<nombre>.pages.dev`; ponla en `PUBLIC_SITE_URL` y vuelve al paso 2.
5. Publica en produccion:
   ```
   npx wrangler deploy
   ```
   Con otra rama (`--branch=preview`) se publica una preview en `https://preview.<nombre>.pages.dev` sin tocar produccion.
6. Comprueba (seccion "Verificacion").

Cada actualizacion: repetir pasos 2 y 5.

## Opcion B: deploy automatico desde GitHub

1. Sube el repo a GitHub (repo privado vale). El repo aun no tiene remote:
   ```
   git remote add origin https://github.com/<usuario>/<repo>.git
   git push -u origin master
   ```
2. Cloudflare Dashboard > Workers & Pages > Create > Pages > Connect to Git > elige el repo.
3. Configuracion de build:
   - Framework preset: Astro
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Production branch: `master`
4. Settings > Variables and Secrets (Production y Preview): las variables de la tabla, mas `NODE_VERSION = 22`.
5. Save and Deploy. Cada push a `master` publica produccion; otras ramas, previews.

Nota: si ya creaste el proyecto con la Opcion A, no se puede convertir a Git. Crea uno nuevo con otro nombre o borra el anterior.

## Verificacion tras el deploy

- `https://<dominio>/` redirige a `/es/`; `/en/` carga.
- Una ruta inexistente muestra la pagina 404 propia.
- Intro 3D, carruseles y videos cargan sin errores en la consola del navegador.
- Formulario de contacto: envia un mensaje de prueba y confirma que llega al correo de Web3Forms.
- `https://<dominio>/robots.txt` y `/sitemap-index.xml` usan el dominio correcto.
- Cabeceras: `curl.exe -sI https://<dominio>/es/` muestra `x-content-type-options: nosniff`.

## Rollback

Dashboard > proyecto > Deployments > deploy anterior > "Rollback to this deployment".

## Rebuild al publicar en Sanity (solo Opcion B)

1. Cloudflare: Settings > Builds > Deploy hooks > crear hook (rama `master`) y copiar la URL.
2. Sanity (manage.sanity.io) > API > Webhooks > crear: URL = deploy hook, metodo POST, evento Create/Update/Delete, dataset `production`.

Con la Opcion A no hay rebuild automatico: tras publicar en Sanity, repetir build + deploy.

## Sanity Studio

Lo ejecuta el usuario (requiere su cuenta de Sanity):
```
cd studio
npx sanity login
npx sanity deploy
```
1. Elige un hostname: el studio queda en `https://<nombre>.sanity.studio`.
2. Pon esa URL en `PUBLIC_STUDIO_URL` y vuelve a construir y desplegar.
3. En manage.sanity.io > API > CORS origins añade el dominio final del sitio y `http://localhost:4321`.

El studio usa `SANITY_STUDIO_PROJECT_ID` y `SANITY_STUDIO_DATASET` en su propio entorno.

## Dominio propio gratis (DigitalPlat)

Presupuesto $0; pasos manuales del usuario:
1. Registra un dominio en https://dash.domain.digitalplat.org (por ejemplo `tunombre.dpdns.org`).
2. Cloudflare: Add a site > escribe el dominio > plan Free. Cloudflare muestra 2 nameservers.
3. En DigitalPlat, reemplaza los nameservers del dominio por los 2 de Cloudflare. Espera a que la zona quede Active.
4. Pages > tu proyecto > Custom domains > Set up a custom domain: añade el dominio (crea el CNAME).
5. Pon `PUBLIC_SITE_URL=https://tunombre.dpdns.org` (sin barra final): en `.env` (Opcion A) o en las variables de Pages (Opcion B). Vuelve a construir y desplegar.
6. Añade el dominio a los CORS origins de Sanity.

Comprobar localmente: con `PUBLIC_SITE_URL` en `.env`, `npm run build` y revisar `dist/robots.txt`, `dist/sitemap-index.xml` y el `canonical` de `dist/es/index.html`.
