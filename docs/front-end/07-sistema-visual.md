# Sistema visual y componentes base

**Estado del código:** `main` @ `f8435ba` (04-dic-2026) · **Auditoría:** 05-dic-2026  
**Fuentes:** `app/globals.css`, `components/ui/*`, `components/layout/app-header.tsx`, `components/legal/legal-form-ui.tsx`, `docs/ui-ux/02-sistema-visual.md`.

---

## 1. Dirección visual vigente

**Taller artesanal premium, nocturno y cálido.** Carbón casi negro, dorado como único acento de acción, crema para texto y una escena 3D que ocupa el centro. La interfaz no compite con el producto: lo enmarca.

Rasgos que sostienen la identidad:

- Fondo con dos gradientes radiales dorados muy suaves y fijos.
- Superficies en capas (`background`, `panel-soft`, `panel`, `panel-raised`).
- Bordes dorados translúcidos en lugar de grises.
- Tipografía de UI sans; serif editorial solo en bienvenida y paywall.
- Movimiento corto y funcional; el auto-giro 3D y el pulso de desborde son los únicos movimientos continuos de fondo (los spinners de carga son transitorios).

Rasgos que hoy introducen ruido:

- La tipografía declarada no se carga (ver §2).
- Conviven varios valores de radio y varios sistemas de foco.
- Las páginas legales tienen su propio ecosistema visual, con tamaños y colores distintos.
- Los componentes legales sufren un cascade de CSS que pisa utilidades de Tailwind (ver §10).

---

## 2. Tipografía

### 2.1 Familias

| Token | Valor | Uso |
| --- | --- | --- |
| `--font-sans` | `'Inter', system-ui, -apple-system, sans-serif` | Toda la UI |
| `--font-display` | `'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif` | Títulos de auth y paywall (`font-display`) |

**No hay carga de fuentes:** no existe `next/font`, `@font-face` ni import de Google Fonts en el repo. Si el sistema no tiene Inter, el navegador usa `system-ui` (Segoe UI en Windows, SF en macOS, Roboto en Android). La serif editorial depende de que el dispositivo tenga Iowan/Palatino; si no, cae a Georgia.

Consecuencia: la misma pantalla puede verse distinta en cada computadora, y la primera impresión no está garantizada.

### 2.2 Escala observada

| Rol | Clases frecuentes | Tamaño real |
| --- | --- | --- |
| Micro-etiqueta / ayuda | `text-[11px]` | 11 px |
| Metadato / badge | `text-xs` | 12 px |
| Cuerpo secundario | `text-sm` | 14 px |
| Cuerpo estándar | `text-base` | 16 px |
| Título de tarjeta | `text-lg` | 18 px |
| Título de modal | `text-xl` / `text-2xl` | 20 / 24 px |
| Título de página | `text-2xl` / `text-3xl` | 24 / 30 px |
| Hero de auth | `text-4xl` | 36 px |
| Número de resumen | `text-2xl` | 24 px |

La escala convive con `text-[11px]` en ayudas, badges y metadatos de varias pantallas (editor, legales, footer). La guía interna pide mínimo 12 px para ayuda y 14 px para cuerpo; la realidad tiene excepciones.

### 2.3 Jerarquía

- Títulos de página: `font-semibold`, crema, con eyebrow dorado en mayúsculas y tracking amplio.
- Títulos de tarjeta: `text-sm`/`text-base` semibold; algunos usan mayúsculas con `tracking-[.14em]`.
- Cuerpo: `leading-relaxed` (1.625) en párrafos; `leading-tight` en títulos.
- Números: precios y métricas usan `tabular-nums` en algunos lugares; no es global.
- Serif editorial: solo `auth-overlay.tsx` y `paywall-modal.tsx`. Las legales no la usan.

---

## 3. Color

### 3.1 Tokens

| Token | Valor | Uso |
| --- | --- | --- |
| `--background` | `#090a0d` | Fondo de la app |
| `--panel` | `#131316` | Tarjetas |
| `--panel-soft` | `#0b0b0d` | Header, footer, superficies hundidas |
| `--panel-raised` | `#1a191c` | Hover, modales, elevación |
| `--line` | `rgba(201,170,118,.18)` | Bordes base |
| `--line-strong` | `rgba(201,170,118,.34)` | Bordes activos |
| `--gold` | `#c49a60` | Acento principal |
| `--gold-strong` | `#b88a4e` | CTA primario |
| `--gold-soft` | `#e7c58e` | Texto de acento y foco |
| `--cream` | `#f3eee5` | Texto principal |
| `--muted` | `#a8a29a` | Texto secundario |
| `--muted-strong` | `#c7c2ba` | Texto secundario de alta lectura |
| `--success` | `#34d399` | Éxito, pago activo, verificación |
| `--warning` | `#fbbf24` | Avisos |
| `--danger` | `#fb7185` | Errores y acciones destructivas |

### 3.2 Reglas de uso

- El dorado no se usa para párrafos largos.
- El verde no es CTA comercial; solo éxito, pago activo o verificación.
- Los deshabilitados bajan opacidad; no cambian a un gris ilegible.
- Los estados no dependen solo del color: suman texto o ícono.

### 3.3 Colores fuera de token

- El botón primario repite hexadecimales: `#c9a26a`, `#b88a4e`, `#1a1208`.
- Los formularios legales usan `sky/emerald/amber/rose/red` de Tailwind en paralelo a `success/warning/danger`.
- Los checkboxes legales repiten `#b88a4e`.
- El editor y los paneles usan `text-stone-*` de Tailwind, no `muted`/`muted-strong`.

---

## 4. Espaciado, radios y superficies

### 4.1 Espaciado

- Base de 4 px.
- Padding de tarjeta: 16 px mobile, 20 px desktop en la mayoría de las vistas.
- Separación entre tarjetas: 12–16 px.
- Ancho de lectura legal: 75ch (a 13 px, columna más angosta que el chrome de 896 px).
- Anchos de página: perfil `max-w-3xl`; legales `max-w-4xl`; enlaces y editor usan contenedores más anchos (ver docs de cada vista).

### 4.2 Radios

| Elemento | Radio observado |
| --- | --- |
| Botones e inputs | 8 px (`rounded-lg`) |
| Tarjetas de identidad / avisos | 12 px (`rounded-xl`) |
| Superficies `.surface` | 14 px |
| Tarjetas legales de formulario / éxito | 16 px (`rounded-2xl`) |
| Pills y chips | `rounded-full` |

No existe un token de radio. La guía interna pedía control 10 px, tarjeta 14 px y modal 20 px; la implementación no la sigue de forma estricta.

### 4.3 Superficies

| Receta | Implementación |
| --- | --- |
| Tarjeta estándar | `bg-panel`, borde `line`, sin sombra |
| Tarjeta destacada | borde dorado suave + gradiente radial sutil |
| Modal | `bg-panel-soft`, borde dorado, sombra amplia (`shadow-2xl shadow-black/60`) |
| Header | `bg-panel-soft/95`, blur y borde inferior |
| Fondo | `#090a0d` + dos radiales dorados fijos |

Sombras: el primario usa `shadow-lg shadow-amber-950/30`; `Notice` usa `shadow-sm shadow-black/10`; las tarjetas legales no tienen sombra. Esto genera dos familias de elevación (cálida y neutra).

---

## 5. Botones

`components/ui/button.tsx` — `cva` con cinco variantes y cuatro tamaños.

| Variante | Apariencia | Uso |
| --- | --- | --- |
| `primary` | Gradiente dorado, texto casi negro, sombra ámbar | Acción principal |
| `secondary` | Fondo blanco translúcido, borde blanco/10 | Acción por defecto |
| `outline` | Sin fondo, borde blanco/15; hover dorado | Acción secundaria |
| `ghost` | Sin fondo; hover suave | Acción terciaria |
| `subtleGold` | Fondo dorado/10, borde dorado/30 | Énfasis suave |

| Tamaño | Altura | Texto |
| --- | --- | --- |
| `sm` | 36 px | 14 px |
| `md` | 40 px | 16 px |
| `lg` | 44 px | 16 px |
| `icon` | 40 × 40 px | — |

Comportamiento: `type="button"` por defecto, `active:scale(.98)`, transición de 150 ms, foco ring dorado 2 px con offset 2, deshabilitado con opacidad 50 y sin puntero. Fuera de `Button`, el footer legal dibuja sus propios CTA con `min-h-10`, mayúsculas y tracking amplio.

---

## 6. Inputs y formularios

### 6.1 Input global

`components/ui/input.tsx`:

- Altura 44 px, texto 16 px, radio 8 px.
- Fondo `bg-black/30`, borde `white/10`.
- Hover: borde `white/20`.
- Foco: borde dorado + ring `gold/15`.
- Variante `invalid`: borde y ring rojos.
- Placeholder `stone-500`.

No aplica `aria-invalid` automáticamente; cada formulario debe pasarlo.

### 6.2 Controles legales

`components/legal/legal-form-ui.tsx` define `legalInputClass`:

- Altura 40 px, texto 13 px, placeholder `stone-600`.
- Select, textarea y fecha no tienen variante de error visual.
- Conviven en la misma página con el `Input` global de 44/16.

### 6.3 Checkboxes

- Global: `accent-color: var(--gold-strong)`.
- Legales: checkbox nativo con clases propias y `accent-color: #b88a4e` repetido.

### 6.4 Labels, ayudas y errores

- En los formularios legales, label visible, ayuda y error debajo del campo. Auth y Perfil se apoyan en placeholders (ver `05-cuenta-y-acceso.md`).
- Error global con `role="alert"`; error de campo sin `aria-live` en los formularios legales.
- Asterisco de obligatorio solo visual (`aria-hidden`), sin `required` ni `aria-required` automático.
- Contadores de caracteres en varios formularios legales (privacidad, arrepentimiento, baja).

---

## 7. Avisos y feedback

### 7.1 `Notice`

`components/ui/notice.tsx`:

- Tonos `info`, `success`, `warning`, `danger`.
- Contenedor `rounded-xl`, borde y fondo translúcido, texto 16 px, título 18 px, ícono 20 px.
- `danger` usa `role="alert"`; el resto `role="status"`.
- Acepta acción a la derecha/debajo.
- Se usa en “Mis enlaces”; no en legales ni setup.

### 7.2 Otros sistemas de feedback

| Componente | Dónde | Escala |
| --- | --- | --- |
| `FormError` | Formularios legales | 11–13 px, rojo |
| `LegalSuccess` | Formularios legales | 11–13 px, verde |
| Banner de suscripción | Perfil | 14–16 px, tonos semánticos |
| Chip de guardado | Editor | 11–14 px |
| `role="status"` inline | Perfil | 16 px |

No hay toasts globales; cada superficie resuelve su feedback.

---

## 8. Iconografía

- `lucide-react` en toda la app.
- Tamaños dominantes: 16, 18, 20 y 24 px.
- Los íconos decorativos usan `aria-hidden`.
- Los botones de solo ícono dependen de `aria-label` o `title`; no hay un componente `IconButton` común.
- No se usan emojis como iconos.

---

## 9. Movimiento y foco

### 9.1 Movimiento

- Transiciones de 150–200 ms para color, borde, opacidad y sombra.
- `active:scale(.98)` en botones.
- Auto-giro 3D y pulso de desborde son los únicos movimientos continuos de fondo; los spinners y skeletons de carga aparecen solo mientras hay una operación.
- `prefers-reduced-motion` desactiva scroll suave, animaciones y transiciones CSS (0.01 ms); el auto-giro 3D no consulta esa preferencia.
- No hay librería de motion ni coreografías de entrada.

### 9.2 Foco

Conviven cuatro tratamientos:

1. Outline global de 2 px dorado con offset 2 y radio 4 (`globals.css`).
2. Ring dorado 2 px con offset 2 en `Button`.
3. Borde dorado + ring suave en `Input`.
4. Outline de 2 px con radio 2 en `.legal-prose`.

No es un sistema único, pero todos son visibles.

### 9.3 Accesibilidad

- Skip link en legales.
- `aria-current="page"` en navegación activa.
- Modales con `role="dialog"`, `aria-modal`, Escape, foco atrapado y scroll bloqueado (`useDialogFocus`).
- `aria-live`/`role` en avisos principales.
- Área táctil: los CTA principales llegan a 40–44 px; acciones de “Mis enlaces”, chips de variante, filtros, botones `sm` y cierres de modales quedan entre 24 y 36 px.
- Contraste: crema sobre carbón y dorado suave sobre carbón son altos; `stone-600` aparece solo en placeholders y deshabilitados.

---

## 10. Responsive

Breakpoints de Tailwind (sin personalización): `sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536.

Patrones:

- Header: tabs en desktop; barra inferior fija en mobile.
- Editor: panel apilado con índice sticky; escena 3D arriba; controles debajo en mobile.
- Perfil: una columna. Enlaces: una columna con estadísticas en grilla de tres columnas también en mobile.
- Visor cliente: estructura vertical fija con header, escena flexible y panel inferior con scroll propio, tanto en desktop como en mobile.
- Legales: una columna de lectura; el chrome usa 4xl.
- Modales: ancho máximo con padding; ficha y enlace tienen scroll interno, el paywall no. En mobile ocupan casi todo el ancho.

No hay un viewport meta explícito en `app/layout.tsx`; Next lo inyecta por defecto.

---

## 11. Impresión

`@media print` en `globals.css`:

- Pasa a fondo blanco y texto negro.
- Oculta `header nav`, `footer` y `.no-print`.
- Elimina el ancho máximo de `.legal-prose`.
- Agrega la URL después de cada enlace.

Limitación observada: el header legal no contiene `<nav>`, así que la marca y “Volver al simulador” se imprimen; el footer legal completo se oculta. No hay botón “Imprimir” visible.

---

## 12. Copy y formatos

- Español rioplatense, voseo, sentence case.
- Prohibido exponer specs, reglas, tablas, migraciones, variables de entorno o códigos HTTP.
- Glosario: Plan demo, diseños, enlaces, publicar, versión.
- Precios en ARS; fechas `dd/mm/aaaa` o “5 de diciembre de 2026”; horas de Argentina.
- Errores: qué pasó + qué hacer + qué no se perdió.
- Acciones con verbo: “Descargar foto”, “Compartir enlace”, “Guardar cambios”.

---

## 13. Inconsistencias detectadas

Estas observaciones son descriptivas; no se modificó ningún archivo.

1. **Fuentes no cargadas:** Inter y la serif editorial dependen del sistema.
2. **Cascade legal:** `.legal-prose p/ul/ol/strong/a` pisa utilidades de Tailwind dentro de formularios y éxito; los errores pierden rojo y los tamaños se homogeneizan a 13 px (`app/globals.css:120-186`).
3. **Doble escala de formularios:** 44 px/16 px global vs 40 px/13 px legal.
4. **Cuatro valores de radio:** 8, 12, 14 y 16 px sin token.
5. **Dos familias de sombra:** cálida en CTA, neutra en avisos.
6. **Colores semánticos duplicados:** tokens `success/warning/danger` y paletas Tailwind.
7. **Cuatro focos distintos:** outline global, ring de botón, ring de input y outline legal.
8. **Micro-tipografía:** `text-[11px]` en legales, footer y ayudas del editor.
9. **Header legal:** no se oculta al imprimir; no hay navegación entre páginas legales.
10. **Footer legal:** CTA dibujados a mano, `min-h-10`, mayúsculas; en el editor queda anidado dentro de otro `<footer>`.
11. **Setup:** sin metadata/noindex ni footer; el diagnóstico interno aparece en cualquier entorno que no sea `production`.
12. **Identidad de marca:** conviven “MOCAP”, “MOCAP 3D”, “Simulador Mates” y “Simulador de mates” en títulos y metadata.

---

## 14. Capas que se repiten en la implementación

- Tipografía: tokens declarados, fuentes no cargadas y escala fragmentada.
- Formularios: dos escalas (global y legal) y cascade legal sobre las utilidades.
- Superficies: radios, sombras y focos sin token único.
- Color: tokens y paletas Tailwind en paralelo.
- Chrome legal: header, footer e impresión con reglas propias.

Este documento no propone cambios ni implementa ninguno; solo describe el estado actual.
