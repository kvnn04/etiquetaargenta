# Editor y estudio 3D

**Ruta:** `/editor`  
**Archivos principales:** `app/(editor)/editor/page.tsx`, `components/editor/*`, `components/studio/*`, `components/thermo|imperial|box|matebox|board/*`  
**Estado del código:** `main` @ `f8435ba` (04-dic-2026) · **Auditoría:** 05-dic-2026

---

## 1. Entrada y layout

`/editor` es un Server Component `force-dynamic` que resuelve:

- `?paywall=1`: abre el paywall al entrar.
- `?project=<uuid>`: abre un proyecto propio validado por RLS y `user_id`.
- `?proyecto=no-disponible`: muestra aviso neutro.
- `?nuevo=1`: arranca un proyecto en blanco.

Sin sesión redirige a `/auth`. Una cuenta con `deleted_at` sale por `/api/auth/exit`. El plan se normaliza a `free` si no es `pro` o `pro_grace`. El perfil, el logo firmado y el plan alimentan el header.

Con `DEV_AUTH_BYPASS=1` monta el shell con perfil PRO y sin backend.

### 1.1 Estructura visual

| Zona | Desktop | Mobile |
| --- | --- | --- |
| Header | Sticky, 64 px, tabs y cuenta | Sticky arriba + barra inferior |
| Escena | Columna izquierda sticky (`top-20`, alto `100vh - 6rem`) | Arriba, mínimo 420 px |
| Panel | Columna derecha de 360 px | Debajo de la escena |
| Contenedor | `max-w-6xl`, grilla `lg:grid-cols-[1fr_360px]`, gap 24 px | Una columna |
| Footer | `LegalFooter` compacto + “MOCAP 3D · Simulador de mates” | Igual |

El panel derecho contiene el índice sticky y las tarjetas. El índice detecta la sección activa con `IntersectionObserver` (`rootMargin: -18% 0px -58% 0px`).

### 1.2 Proyecto inicial

1. Un `?project=` malformado o ajeno redirige con aviso neutro.
2. Si `editable_cleared_at` existe, el proyecto se marca archivado.
3. Sin parámetro se carga el último proyecto editable.
4. Se normaliza el estado y se firma el diseño original.
5. Si el respaldo editable ya se limpió, se muestra aviso con link a `/enlaces`.

---

## 2. Secciones y controles

Cinco secciones: Producto, Medidas, Materiales, Diseño y Exportar. “Medidas” solo existe para la familia `mate`; se oculta en thermo, box, board y matebox.

Cada tarjeta repite la anatomía: ícono + etiqueta de 11 px en mayúsculas + título + descripción.

### 2.1 Producto

| Elemento | Comportamiento |
| --- | --- |
| Chip de guardado | “Guardando…”, “Guardado HH:MM” o “Sincronizado” |
| Nombre del proyecto | `text`, `maxLength=80`, placeholder “Producto · dd/mm”; normaliza espacios; PATCH con debounce de 700 ms a `/api/projects/{id}/title`; default “Producto · DD/MM” |
| Selector | `radiogroup` por categorías; tarjetas `role="radio"` con `aria-checked`/`aria-disabled`; producto bloqueado con opacidad y candado, abre paywall al clic |
| Cambio de producto | Conserva color y diseño; la escala salta al default de la familia al cruzar de familia; el espejo se apaga en box/board/matebox |
| Aviso offline | Debajo del selector |

Los 13 productos del catálogo son `pro: false`; el candado de catálogo está latente.

### 2.2 Medidas (solo mates)

| Control | Detalle |
| --- | --- |
| Diámetro externo | 70–180 mm, default 123; input `text` con `inputMode=decimal`, steppers ±0.5, slider y flechas ↑/↓ |
| Diámetro interno | 50–150 mm, default 95; mismas interacciones |
| Chapa mínima | 4.0 mm; los rangos se re-mapean al vuelo y el valor se acota con aviso inline, nunca error rojo |
| Commit | Tipeo con debounce de 200 ms; steppers/blur/Enter inmediatos |
| Métricas | Círculo central y ancho de chapa |
| Guías | Tres botones `role=checkbox`: bordes, centro y ejes; persistidas, default true ×3 |

En escena, cambiar diámetros reconstruye la virola y las guías. La escala del diseño no se re-escala: solo se vuelve a chequear el desborde.

### 2.3 Materiales

Cambia por familia.

| Familia | Controles |
| --- | --- |
| Mate | 3 presets de cuerpo (Algarrobo, Calabaza, Cuero Negro), 3 de virola (Alpaca, Acero, Bronce), HEX libre con selector nativo y “Restaurar”. Camionero, Imperial y Torpedo no muestran colores rápidos ni recientes (cuerpo y virola/banda). Indicador de quemado |
| Thermo | Paleta de 8 colores según geometría, HEX, reset y 3 acabados: Mate Rugoso, Satinado, Metálico. Sin colores recientes |
| Caja | 5 cartones, HEX, reset y tinte Auto / Dorado / Blanco / Original |
| Tabla | 5 maderas, quemado 35–100 % (default 85), X/Y −100…100 y “Centrar” |
| Caja bolsa | Modo Grabado Láser / Sticker Color, 6 cartones, 6 manijas, HEX libre en ambos, intensidad/opacidad 35–100 % y X/Y |

Un HEX inválido restaura el último válido.

### 2.4 Diseño

| Control | Detalle |
| --- | --- |
| Subir archivo | SVG, PNG y WebP; rasteriza a 2048² y congela `baseSideMm` según producto (extensión, tapa, área interior o área frontal) |
| Error de archivo | Conserva la última textura válida y muestra error inline |
| Vista cenital | Anillo del grabado en mates |
| Rotación | Slider 0–360° paso 0.5°, campo numérico que acepta coma/punto/° y presets 0/90/180/270; en thermo el arco se limita por la manija y los presets son borde/centro/borde |
| Imán | ±4° ON por defecto; se guarda en `localStorage`; “Reset” vuelve al centro/0° |
| Espejo | Disponible en mate y thermo; no en box/board/matebox |
| Offset vertical | Solo thermo: −100…100 paso 1 |
| Grabado invertido | Solo thermo |
| Escala | Mate 70–110 % paso 0.5; termo y vaso 10–100; mates térmicos y botellas 15–100; caja 20–100 default 85; tabla 10–100 default 45; caja bolsa 12–100 paso 1 default 50 |
| Desborde | Badge y banner distinguen ámbar de rojo severo a partir de 2 mm |
| Estado | “Midiendo trazado…”, “Sin diseño”, “Dentro…”, “Fuera…” |

### 2.5 Exportar

Tres acciones:

| Acción | Capacidad | Comportamiento |
| --- | --- | --- |
| Descargar foto HD | `export.hd` | Captura snapshot, evalúa desborde, pide ticket, confirma si hace falta y descarga |
| Generar ficha técnica | `export.hd` | Abre el modal de ficha para ambos planes; el permiso real lo decide el servidor |
| Compartir con tu cliente | `links.generate` | Abre el modal de publicación; primario |

En FREE se agrega candado y “Disponible en Plan PRO”. La ficha abre siempre el modal porque la grilla es vista previa; ante el 402 aparece el paywall.

---

## 3. Productos y visibilidad

| Familia | Productos | Medidas | Materiales | Escena |
| --- | --- | --- | --- | --- |
| Mate | Camionero, Imperial | Sí | ColorPicker | Rotación 360°, espejo, anillo cenital, auto-giro |
| Mate térmico | Mate Recto Térmico, Mate Térmico de Acero Inoxidable | No | ThermoColor | Arco limitado, offset vertical, espejo, auto-giro |
| Termo | Matero Media Manija, Matero System | No | ThermoColor | Ídem; paleta y arco según geometría |
| Vaso | Quencher 40 oz | No | ThermoColor | Ídem; la manija bloquea el costado |
| Botella | Bowling 500 ml, Deportiva 500 ml | No | ThermoColor | Frente fijo, presets de borde |
| Caja | Presentación Matera | No | BoxColor | Rotación 2D, sin espejo, “Ver estampado” |
| Tabla | Tabla de Asado | No | BoardWood | Rotación 2D, X/Y, sin espejo, sin giro |
| Caja bolsa | 15×15×15, 21×21×12 | No | MateBox | Sin rotación ni espejo; X/Y en Materiales; sin giro |

La visibilidad de Medidas se decide por familia, no por `id`.

---

## 4. Flujos

### 4.1 Autosave y guardado

- No hay botón “Guardar”: autosave con debounce de 2000 ms, last-write-wins.
- Cada cambio marca `dirty`; el hook serializa el snapshot y hace upsert en `projects.state`.
- Si falla, guarda el borrador en `localStorage` (`mocap:project-draft`), muestra el banner offline y reintenta con backoff 1/2/4/8/16/30 s.
- Al volver `online`, fuerza un intento.
- Un proyecto nuevo se inserta con título default; luego el PATCH de título usa el id.
- El borrador local solo pisa si es del mismo proyecto y más nuevo.
- Al abrir se compara contra el servidor.

### 4.2 Proyecto nuevo

`?nuevo=1` restaura el snapshot por defecto y limpia título/proyecto. El primer autosave crea el proyecto y reemplaza la URL por `/editor?project=<id>`, de modo que un refresh reabre lo creado.

### 4.3 Abrir proyecto

- `?project=` viene de “Mis enlaces”; se valida ownership y se carga ese proyecto, no el último.
- Si el respaldo editable ya se limpió, aviso sky con link a `/enlaces`.
- Si el id es inválido o ajeno, aviso ámbar y se abre el último.
- El diseño persistido se restaura aparte por URL firmada.

### 4.4 Exportar foto HD

1. Captura un snapshot.
2. Evalúa desborde.
3. Pide ticket.
4. Confirma si hace falta.
5. Descarga.

### 4.5 Ficha técnica

- Captura un snapshot inmutable al abrir o actualizar.
- Renderiza una grilla de hasta 9 tarjetas.
- Exporta PNG 2× (mínimo 2160, ≤5 MB) o PDF A4 envolviendo el mismo PNG.
- En Imperial y Camionero se oculta la tarjeta “Margen”.
- Observaciones de 280 caracteres con contador.
- Estados: “sin capturar”, “Preparando la vista HD…”.
- En FREE, el primer ticket devuelve 402 y abre el paywall.

### 4.6 Compartir y publicar

Requisitos:

- Proyecto guardado.
- Diseño cargado.
- Si faltan, se bloquea con mensaje.

Proceso:

1. Codifica la textura ≤300 KB y el original ≤10 MB.
2. Publica una variante con título propio (máx. 80).
3. Recibe `linkId`, `version` y `expiresAt`.
4. El servidor revalida plan y ownership, congela el `mateConfig` desde `projects.state` y rechaza:
   - FREE con 402.
   - Proyecto archivado con 409.
   - Tope de 15 activos con 409.

Resultado:

- Copiar enlace.
- Abrir WhatsApp.
- Abrir la vista del cliente.
- Publicar otra versión.

### 4.7 Versiones

- Cada publicación crea una versión inmutable vigente 48 h.
- A las ≤6 h pasa a “POR VENCER”.
- El panel lista versiones nuevas primero.
- Badges: VIGENTE, POR VENCER, VENCIDO, APROBADO, RECHAZADO.
- Muestra observación y decisión.
- Tope de 15 links activos.
- No hay historial de versiones del proyecto ni rollback; el versionado visible es el de enlaces comerciales.
- Descargas disponibles: Foto HD, PNG de ficha y PDF A4. No hay descarga del modelo 3D ni del estado del proyecto.

---

## 5. Planes, gates y paywall

### 5.1 Matriz

| Capacidad | Free | PRO / gracia |
| --- | --- | --- |
| Modelo, colores, medidas, diseño | Sí | Sí |
| Cargar / reemplazar diseño | Sí | Sí |
| Guardar proyecto | Sí | Sí |
| Ver ficha | Sí | Sí |
| Foto HD / Ficha PNG / PDF | No | Sí |
| Generar enlaces | No | Sí |
| Render sin marca de agua | No | Sí |
| Logo del taller en outputs | No | Sí |
| Productos PRO del catálogo | No | Sí |

El cliente solo decora: el ticket y los links revalidan el plan en el servidor. Sin fila en `users` se cae a free. El JWT es cache no autoritativa.

### 5.2 Modo demo

- El render lleva una banda “MODO DEMO · Suscribite para descargar en HD” cocida en el canvas WebGL, con opacidad 0.3.
- El shell bloquea `contextmenu` y `dragstart`.
- El header muestra “Demo · 1 diseño usado/gratis” según haya asset.
- No hay countdown ni urgencia artificial.

### 5.3 Disparadores del paywall

- CTA PRO del header.
- Candados de exportación.
- Producto bloqueado.
- 402 de ficha o link.
- `?paywall=1`.

`pro_grace` ve “Actualizá tu pago · N días” con link a `/perfil#suscripcion`. `PlanWatcher` refresca el árbol cuando cambia `users.plan` por Realtime.

---

## 6. Modales, avisos y estados

### 6.1 Pila de overlays

Ficha → Enlace → confirmación de desborde → Paywall. Todos usan `z-50`; el orden del DOM decide. Ficha, Enlace y Paywall tienen `role="dialog"`, `aria-modal` y label.

### 6.2 Ficha

- Snapshot inmutable.
- Badge “Actualizado a las HH:MM”.
- Botón Actualizar.
- Hasta 9 tarjetas.
- Observaciones de 280 caracteres.
- Chip “sin capturar”.
- Export PNG/PDF.
- Errores, flash y `posHint`.
- Candados en FREE.
- Confirm de desborde propio.

### 6.3 Enlace

- Error y blocker inline.
- Resultado con enlace y WhatsApp.
- Lista de versiones con carga y vacío (“Cargando versiones…”, “Todavía no publicaste enlaces.”).
- Borrado con confirmación inline.
- Tope activo.
- Confirm de desborde reusable: “Publicar de todas formas / Volver a ajustar”.

### 6.4 Avisos de la shell

- Proyecto no disponible (ámbar).
- Proyecto archivado (sky).
- Error al restaurar diseño.
- Borrador offline.
- Perfil incompleto.
- Error de título.
- Éxito/error de Foto HD.
- `Notice` con `role=status` o `alert`.

### 6.5 Estados vacíos y de carga

“Sin diseño”, “Midiendo trazado…”, “Procesando…”, “Preparando la vista HD…”, “Buscando precio…”, “Abriendo Mercado Pago…”, “Cargando versiones…”.

---

## 7. Accesibilidad y teclado

- Foco visible global dorado.
- Botones con ring y `active:scale(.98)`.
- `useDialogFocus` encierra Tab/Shift+Tab, cierra con Escape, restaura foco, bloquea scroll y apila diálogos.
- Selector de producto: `radiogroup`/`radio` con `aria-checked`/`aria-disabled`.
- Guías: `role=checkbox`.
- Sliders, steppers y HEX con `aria-label`.
- Banner de desborde con `aria-live="polite"`.
- Enter confirma en título, ángulo y escala; ↑/↓ ajustan diámetros.
- `prefers-reduced-motion` desactiva animaciones CSS.

**Brechas:**

- El canvas 3D no es focusable ni tiene órbita por teclado.
- Varios controles de 28 px y iconos de 12 px quedan chicos.
- El auto-giro 3D no consulta `prefers-reduced-motion`.

---

## 8. Patrones visuales

- Paleta casi negra, panel, línea dorada, oro y crema.
- Tipografía sans Inter/system y display serif para títulos de paywall.
- Fondo con dos radiales dorados fijos.
- Superficies `.surface`/`.surface-raised` a 14 px.
- Scroll fino.
- Botón primario con gradiente oro y texto marrón; secundario, outline, ghost y subtleGold.
- Tarjetas con `p-4`, borde `line`, radio `xl` y encabezados de 11 px con tracking amplio.
- Header, índice y escena sticky con `backdrop-blur`.
- Mobile reemplaza tabs por barra inferior.
- No hay tema claro; el único modo claro es impresión legal.

---

## 9. Hallazgos observados

1. **Metadatos diminutos:** etiquetas de 11 px en `stone-500` sobre panel oscuro; el modal de enlaces usa 16 px. No hay una escala única.
2. **Jerarquía del confirm de desborde:** “Exportar de todas formas” es outline y “Volver a ajustar” es ghost; la acción segura parece secundaria.
3. **Escena 3D no accesible:** canvas sin foco, sin instrucciones y sin órbita por teclado.
4. **Objetivos táctiles:** copiar/eliminar versión usa iconos de 12 px sin padding; quitar diseño 12 px; swatches de 28 px.
5. **Estado de guardado poco honesto:** “Sincronizado” si no hay `lastSavedAt`; mezcla `dirty` con `titleSaving`; no hay aviso `beforeunload` con cambios pendientes.
6. **Materiales inconsistentes:** Mate tiene colores rápidos, recientes y reset; las otras familias no replican el patrón.
7. **Catálogo largo:** 13 productos en 6 grupos siempre expandidos; sin búsqueda, colapso ni recientes.
8. **Marca de agua demo:** banda que cruza el 78 % del ancho al 30 % de opacidad; puede tapar el grabado.
9. **Feedback de exportación:** la ficha solo dice “Preparando la vista HD…”; sin skeleton ni progreso.
10. **Sección Exportar:** los tres CTA comparten tamaño; el candado es mínimo y no hay precio inline.
11. **Reduced motion:** solo afecta CSS; el auto-giro 3D sigue activo.
12. **Duplicación de copy:** “Guardando…” aparece en el chip y en el título; estados de guardado y título compiten.

---

## 10. Archivos de referencia

| Función | Archivo |
| --- | --- |
| Página y datos | `app/(editor)/editor/page.tsx` |
| Shell | `components/editor/editor-shell.tsx` |
| Header | `components/editor/top-bar.tsx`, `components/layout/app-header.tsx` |
| Índice | `components/editor/panel-nav.tsx` |
| Selector | `components/studio/product-selector.tsx` |
| Medidas | `components/studio/dimensions-card.tsx` |
| Materiales | `components/studio/color-picker-card.tsx`, `thermo-color-card.tsx`, `box-color-card.tsx`, `board-wood-card.tsx`, `matebox-card.tsx` |
| Diseño | `components/studio/design-card.tsx`, `engraving-preview.tsx` |
| Escena | `components/studio/studio-scene.tsx`, `components/thermo|imperial|box|matebox|board/*` |
| Ficha | `components/quote/quote-modal.tsx` |
| Enlace | `components/links/link-modal.tsx` |
| Estado | `lib/store/editor.ts` |
| Autosave | `lib/projects/use-autosave.ts`, `lib/projects/persistence.ts` |
| Permisos | `lib/permissions.ts` |
