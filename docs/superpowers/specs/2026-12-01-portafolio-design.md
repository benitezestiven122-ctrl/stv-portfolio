# Portafolio STV Motions 2027 — Documento de diseño

Fecha: 2026-12-01 · Revisión 2 · Estado: borrador para aprobación

## 1. Intención y porqué

Sitio de portafolio personal de un creativo multidisciplinar (marca **STV / Stv Motions**). Disciplinas:
modelado, texturizado y animación 3D; ilustración y arte estático; animación 2D y motion graphics; VJ;
diseño web; desarrollo web.

Audiencia: **clientes directos (freelance)** y **clientes de proyectos web**. El autor está buscando empleo:
el sitio debe salir rápido.

Al terminar la visita, el cliente debe:
- Tener claro que el autor construye **propuestas creativas sólidas y estructuradas en múltiples medios**.
- Entender cómo sus productos y servicios **mejoran directamente la percepción de calidad** de su marca o producto
  (no solo estética: resuelven varios frentes).
- Quedarse con su **adaptabilidad y versatilidad**. Su foco pasional es lo audiovisual y el motion.
- Poder **contactarlo fácilmente por cualquier medio**.

## 2. Objetivos, no-objetivos, anti-objetivos

**Objetivos**
- Apertura impactante con estética de presentación de videojuego, ambientada en una estación retrofuturista.
- Los trabajos hablan por sí solos; la presentación personal es corta.
- Contacto como CTA principal, accesible desde cualquier pantalla.
- Medios y algunos títulos editables desde un CMS visual sin tocar código (ver sección 6).
- Bilingüe español / inglés.

**No-objetivos**
- Blog, tienda o área de clientes.
- Un único mundo 3D continuo (descartado, ver Enfoques).
- Que el CMS permita modificar animaciones, layouts o secciones elaboradas.

**Anti-objetivos** (fracaso aunque funcione)
- Que parezca un fan-made de GTA: del componente de intro se usa la mecánica, no su temática.
- Que en celular sea lento o inutilizable.
- Que el cliente no encuentre cómo contactar.
- Que cambiar una imagen, video o modelo exija editar código.
- Que una edición en el CMS rompa una animación.

## 3. Restricciones

- **Stack (usuario):** Astro + Three.js. Componentes React como islas (`@astrojs/react`), Tailwind CSS v4.
- **CMS visual (usuario)**, con alcance limitado (sección 6).
- **Mucho video:** alojado en YouTube, no en el repo.
- **Móvil:** versión ligera del 3D (menos efectos, misma experiencia).
- **Identidad existente** (carpeta `C:\camello\2026-02\PORTFOLIO2027\Stv Motions insumos`):
  - Logotipo `logotipo.png`: letras "STV" rojo oscuro cromado/inflado, contorno gris y sombra oscura.
  - Paleta: `#78c0e0` Sky Blue, `#449dd1` Blue Bell, `#192bc2` Persian Blue, `#160a1a` Coffee Bean (fondo),
    `#9c0d38` Dark Amaranth.
  - Tipografía: Sarpanch (Regular a Black), licencia OFL.
- **Contenido real al final:** trabajos, textos definitivos y links se cargan justo antes del despliegue.
  Todo se construye con **placeholders**.
- Desarrollo en PC con Windows.
- Accesibilidad: `prefers-reduced-motion`, navegación por teclado, textos alternativos.

## 4. Enfoques considerados

1. **Secciones independientes (ELEGIDO).** Cada sección es un componente con su propia animación; se activa
   solo en pantalla (IntersectionObserver + visibilidad de pestaña) y libera recursos al salir. Transiciones
   entre secciones disimulan los cortes. Modular, simple de aligerar en móvil, rápido de construir.
   Contra: se siente algo más como "pantallas" que como un mundo continuo.
2. **Un solo mundo 3D continuo.** Máxima inmersión; mucho más complejo y pesado en móvil. Descartado.
3. **Híbrido** (intro + selector continuos, despliegues como capas). Complejidad media. Descartado.

## 5. Experiencia

Una sola página principal, en este orden:

```
[NAVBAR fija]  logo STV · enlaces numerados · ES/EN · botón "Contáctame" (siempre visible)
[1. INTRO 3D]        estación VJ retrofuturista + logo STV + "MOTIONS"
[2. PRESENTACIÓN]    scroll inmersivo, corta
[3. SELECTOR]        menú retro dentro de una pantalla CRT, visuales ASCII, 6 disciplinas
     clic -> [4. DESPLIEGUE de la disciplina, según su grupo, con ambientación retrofuturista]
[5. CONTACTO]
```

### 5.1 Navbar y CTA de contacto persistente
- Basada en la navbar del componente de intro (panel biselado, enlaces numerados, menú móvil),
  reestilizada con la identidad STV.
- El botón "Play" del original pasa a ser **"Contáctame / Contact me"** y lleva a contacto.
- Forma de contactar o ir a contacto **en cada pantalla**, incluidos los despliegues abiertos. En móvil, barra
  inferior fija.

### 5.2 Intro 3D: estación VJ retrofuturista

**Concepto (usuario):** máquinas retrofuturistas en 3D que forman una estación de VJ / monitoreo gigantesca.
Las pantallas convergen hacia un punto donde hay una **silla muy pequeña** frente a la maquinaria, para
destacar la inmensidad de las máquinas.

**Referencias de estilo (adjuntas por el usuario):** monitores CRT apilados con visuales verdes y gráficos
vectoriales; muro de televisores con glitch y neones; consolas tipo arcade/estudio con pantallas, teclados,
faders; pantalla-acuario con peces voxel; consolas de control con monitores sobre brazos; estación con silla
pequeña bajo una nube de monitores flotantes (azules); sala de control con monitores apilados y cables.

**Props del escenario (usuario):**
1. **Muchos monitores CRT** con filtro CRT (curvatura, scanlines, viñeta, aberración), estática y visuales
   abstractas. **Algunas visuales cruzan varios monitores**: una misma imagen repartida entre pantallas
   distintas.
2. **Tableros / máquinas tipo controlador MIDI**: teclados, teclas, sliders, faders, pantallas de monitoreo,
   antenas, botones.
3. **Monitor gigante tipo acuario**: notablemente más grande que el resto, con visuales acuáticas.
4. **Caos de cables**: la composición está atravesada por cables y conexiones; la saturación de cables muestra la
   complejidad de las máquinas.
5. **Silla pequeña** en el punto donde convergen las pantallas.

**Título (usuario):** **logo STV** arriba y debajo **"MOTIONS"** tallado en 3D con Sarpanch (técnica SDF del
componente original). Fase 1: el logo es `logotipo.png` como plano (placeholder). Fase 3: modelo 3D del logo.

**Base técnica:** componente `Heatwave` (fuente completa en el adjunto "Intro ejemplo"; copiar a
`docs/reference/heatwave.tsx`). Se conserva: letras talladas por SDF, entrada animada de las letras, golpe de
letra al hacer clic, cámara que sigue al puntero, carga por tareas, pausa fuera de pantalla, reduced motion,
navbar y HUD. Se elimina: bahía, agua, cast de personajes, helicóptero, nivel de búsqueda, sirenas, dinero.

**Decisiones de Claude para la intro:**
- Las disciplinas **ya no aparecen en la intro** (usuario).
- La cámara entra con un travelling desde la silla hacia arriba, revelando la escala de la maquinaria.
- Las letras "MOTIONS" se encienden como si fueran una pantalla más (en lugar de salir del agua).
- Pantallas: un solo shader CRT compartido. Cada pantalla tiene un "canal" (estática, visual abstracta, ASCII,
  gráfico vectorial). Las visuales que cruzan monitores se muestrean en coordenadas de un plano común, así cada
  monitor muestra su parte de la misma imagen.
- Acuario: shader de cáusticas y agua; peces como partículas o sprites placeholder.
- Post-proceso: grano, viñeta, bloom suave en pantallas.
- Paleta de la escena: máquinas en tonos crema/gris como las referencias, pantallas en azules STV, acentos en
  amaranto; fondo Coffee Bean.
- **Fase 1:** escena **procedural** en three.js (monitores como cajas biseladas con pantalla, consolas con
  teclas/faders instanciados, cables como tubos sobre curvas aleatorias fusionados en una geometría, silla
  simple). **Fase 3:** se reemplaza por los modelos del usuario (GLB), manteniendo los shaders de pantalla.
- **Móvil:** menos monitores y cables, menor pixel ratio, sin bloom.

### 5.3 Presentación personal (scroll inmersivo)
- Referencia: scroll-expansion-hero (un video/imagen se expande con el scroll hasta llenar la pantalla y debajo
  aparece contenido). Se reconstruye para Astro.
- Contenido corto: quién es, enfoque (audiovisual/motion como pasión, soluciones en varios frentes), propuestas
  creativas estructuradas en múltiples medios. Placeholder hasta el final.

### 5.4 Selector de disciplinas: menú retro dentro de un CRT
- La metáfora de **selector de personaje** se mantiene, **recontextualizada** (usuario): la selección ocurre
  dentro de un **menú / sub-UI retrofuturista en una pantalla CRT**, con **visuales estilo ASCII**.
- Cada disciplina está representada por un **objeto 3D** propio (usuario). El objeto de la opción resaltada se
  muestra girando, renderizado en ASCII dentro del CRT (decisión de Claude: `AsciiEffect` de three o shader
  ASCII).
- Cada opción trae nombre, leyenda corta, "stats" (herramientas, años) y "habilidades especiales" = servicios y
  qué mejora para la marca del cliente.
- Navegación con ratón, teclado (flechas + Enter) y toque.
- Entrada a la sección: secuencia de **arranque del CRT** (encendido, texto de boot, menú) (decisión de Claude;
  sustituye la entrada morph del documento anterior).
- Lógica sin cambios: cada opción es clicable y abre los trabajos de esa disciplina.
- Fase 1: objetos 3D placeholder primitivos (un objeto distinto por disciplina).

### 5.5 Despliegues por grupo (3 patrones)
Lo importante de las referencias son sus **animaciones de entrada y de loop**.

| Grupo | Disciplinas | Patrón | Referencia |
|---|---|---|---|
| Audiovisual | 3D, 2D/Motion, VJ | Corredor infinito: dos paredes en perspectiva con piezas que vuelan hacia la cámara en loop | Endless |
| Arte estático | Ilustración | Rueda: anillo de piezas que se abre en tambor 3D con scroll o arrastre | works-wheel (fuente pública) |
| Web | Diseño web, Desarrollo web | Anillo: cards que se ensamblan en anillo, la cámara entra, se gira arrastrando | halo-ring-hero |

**Ambientación (usuario):** cada grupo se ambienta con **props de fondo de la estética retrofuturista** de la
intro, y las cards llevan un **filtro** (por ejemplo CRT/scanlines en el corredor). Decisión de Claude:
- Audiovisual: fondo de racks de monitores y cables; cards con filtro CRT.
- Arte estático: mesa de luz / escáner retro; cards con filtro de fósforo y grano.
- Web: terminales y servidores retro; cards como ventanas de terminal.

**Detalle de proyecto:**
- Al clicar un proyecto: vista de detalle. Varias imágenes en **carrusel con disolución por ruido**
  (referencia morph-gallery). Video desde YouTube.
- En el corredor las piezas son **imágenes fijas**; el video se reproduce al abrir el proyecto (Claude).
- **Rutas propias** por disciplina y proyecto (`/es/3d/proyecto-x`, `/en/3d/project-x`), mostradas como capa
  sobre la página con View Transitions de Astro; el botón atrás cierra la capa (Claude).
- Cards de proyecto con título y leyenda.

### 5.6 Contacto
- Sección final y destino de todos los CTA.
- Formulario (nombre, email, mensaje) que envía al correo del autor.
- Enlaces: email, redes, LinkedIn, Workana. Placeholders hasta el final.

## 6. Qué se edita en el CMS (usuario)
Solo **medios** y **algunos títulos**. Las animaciones, layouts y secciones elaboradas viven en código y el CMS
no puede tocarlas.

Editable:
- **Imágenes** (cards de proyecto, galerías, posters).
- **Videos** (ID o URL de YouTube).
- **Modelos 3D** (.glb): objetos de disciplina, logo 3D y, en Fase 3, piezas de la estación.
- **Títulos de sección** y los títulos/leyendas de proyectos, en ES y EN.
- Lista de proyectos por disciplina (agregar, quitar, ordenar) y links de contacto.

No editable desde el CMS: shaders, animaciones, composición de la intro, estructura del selector, patrón de
cada grupo.

Si un medio falta o tiene un formato inválido, el componente muestra su placeholder en vez de romperse.

## 7. Rendimiento y móvil
- Solo un contexto WebGL activo a la vez; cada sección se pausa fuera de pantalla y libera recursos al salir.
- Intro: geometría instanciada y cables fusionados; un solo material de pantalla.
- Móvil: menos objetos, menor pixel ratio, sin bloom.
- `prefers-reduced-motion`: escenas quietas y transiciones mínimas.

## 8. Presupuesto y servicios
- **Presupuesto: $0/mes** (usuario).
- Video: **YouTube** no listado; la marca de agua es aceptable (usuario).
- CMS: **Sanity** plan gratis (Claude).
- Hosting: **Cloudflare Pages** plan gratis, permite uso comercial (Claude).
- Sitio estático generado en build desde Sanity; webhook de Sanity al deploy hook de Cloudflare (Claude).
- Formulario: **Web3Forms** gratis, sin backend (Claude).
- Componentes de 21st **reconstruidos** con la identidad STV, salvo works-wheel cuya fuente pública se usa como
  base (usuario).

## 9. Fases de lanzamiento
Por fases y con flujo multiagente (usuario).

- **Fase 1 — Lanzable:** proyecto Astro + Tailwind + Sanity + i18n; navbar con CTA persistente; intro con
  estación procedural, logo PNG + "MOTIONS", pantallas CRT, acuario, cables, silla, versión móvil y reduced
  motion; presentación con scroll-expansion; selector CRT con menú ASCII y objetos placeholder; despliegue
  genérico (cuadrícula + detalle); contacto; rutas propias; deploy en Cloudflare Pages. Todo con placeholders.
- **Fase 2 — Despliegues inmersivos:** los 3 patrones con su ambientación y filtros; carrusel con disolución
  por ruido; transiciones entre secciones.
- **Fase 3 — Assets finales:** modelos 3D del usuario en la intro, el selector y los fondos; logo 3D; ajuste
  fino móvil.
- **Antes del despliegue final:** cargar trabajos reales, textos y links confirmados.

## 10. Assets 3D por elaborar (usuario)
Formato recomendado: `.glb` con compresión Draco, texturas en `.webp`/KTX2, origen en la base del objeto,
escala en metros, materiales PBR simples. Las pantallas de los monitores deben ser una malla separada llamada
`screen_*` para que el código les aplique el shader CRT. Mientras no existan, hay placeholders procedurales.

**Estación VJ de la intro**
1. **Monitores CRT** en 5-8 variantes de tamaño y forma (TV de tubo, monitor de PC, pantallas en brazo,
   pantallas dobles). Pantalla como malla `screen_*`.
2. **Consolas tipo controlador MIDI** en 3-4 variantes: teclado, teclas, sliders, faders, perillas, botones,
   pantallas de monitoreo, antenas.
3. **Monitor acuario gigante**: carcasa grande con pantalla `screen_aquarium`.
4. **Cables**: 4-6 tramos modelados (gruesos, finos, en haz) y conectores; el código también genera cables
   procedurales para saturar la composición.
5. **Silla** pequeña (silla de oficina o de operador).
6. **Elementos de estructura**: racks, soportes, tuberías, base o plataforma.
7. (Opcional) La estación ya compuesta como una escena; si no, el código la arma con las piezas.

**Marca**
8. **Logo STV en 3D** (< 2 MB).

**Selector**
9. **6 objetos de disciplina**, uno por disciplina (3D, Ilustración, 2D/Motion, VJ, Diseño web, Dev web),
   legibles en silueta porque se ven en ASCII. Low-poly está bien.

**Ambientación de los despliegues**
10. **Props de fondo** por grupo: audiovisual (racks de monitores), arte estático (mesa de luz / escáner),
    web (terminales / servidores).

**No 3D, pero necesarios**
11. Reel corto para la presentación (15-30 s en YouTube + poster).
12. Imagen OG 1200×630 y favicon desde el logo.
13. Trabajos reales, textos y links (al final).

## 11. Queda a criterio del constructor
- Estructura de carpetas, nombres de componentes y librería de animación por sección.
- Detalle de las transiciones entre secciones.
- Umbrales exactos de la versión ligera móvil.
- Diseño concreto de las visuales abstractas de las pantallas, dentro de la paleta STV.
- Licencia de cada componente de 21st (verificar al incorporarlo).
