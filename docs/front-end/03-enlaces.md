# Mis enlaces

**Ruta:** `/enlaces`  
**Componentes:** `app/enlaces/page.tsx`, `components/links/links-manager.tsx`, `components/links/link-modal.tsx`  
**Estado del código:** `main` @ `f8435ba` (04-dic-2026) · **Auditoría:** 05-dic-2026

---

## 1. Entrada y acceso

`/enlaces` es un Server Component `force-dynamic` que exige sesión por partida doble:

1. El middleware redirige a `/auth` si no hay usuario.
2. La página vuelve a comprobar la sesión antes de consultar.

La lectura se hace con service-role y filtro explícito por `user_id`. El listado tiene un tope defensivo de 500 versiones y no tiene paginación ni una ruta de detalle `/enlaces/[id]`: el detalle operativo se reparte entre la fila, el modal de compartir y el visor público. Antes de renderizar se ejecuta una limpieza perezosa: los links vencidos sin aprobación se borran (fila + assets) y los respaldos editables vencidos se archivan; si falla, el listado sigue funcionando.

El header compartido recibe marca, logo y plan. **No recibe `priceText`, `onUnlockRequest` ni `demoUsed`**, así que un usuario free ve el chip “Demo · 1 diseño gratis” por defecto y no tiene CTA de upgrade en esta pantalla.

---

## 2. Composición de la página

### 2.1 Encabezado

| Elemento | Contenido |
| --- | --- |
| Título | “Mis enlaces” con ícono de cadena |
| Bajada | “Todas las propuestas que compartiste, con la respuesta de cada cliente en un solo lugar.” |
| Acción | “Nuevo diseño” → `/editor?nuevo=1` |

### 2.2 Estadísticas

Tres tarjetas en una grilla de tres columnas:

| Métrica | Cálculo |
| --- | --- |
| Enlaces | Total de filas cargadas |
| Activos (esperando respuesta) | `X/15`: solo vigentes o por vencer, sin decisión |
| Con observación | Cualquier fila con observación, aunque ya tenga decisión |

“Con observación” es transversal: puede solaparse con Aprobados. La grilla no cambia a una columna en mobile; en 320–360 px queda comprimida.

### 2.3 Avisos

| Aviso | Cuándo | Acción |
| --- | --- | --- |
| “No pudimos cargar todos tus enlaces” | Error de carga | “Recargar” |
| “No se pudo completar la acción” | Error de copiar, borrar o renombrar | “Cerrar”; el aviso queda sticky bajo el header |

El segundo aviso usa `Notice` con tono `danger`, `role="alert"` y sombra elevada.

### 2.4 Búsqueda, orden y filtros

- **Búsqueda:** cubre enlace, proyecto, modelo, variante, decisión, observación y fechas. Es tolerante a mayúsculas y espacios.
- **Orden:** “Más recientes”, “Vencen antes” o “Por proyecto”.
- **Filtros con contador:** Todos, Vigentes, Por vencer, Aprobados y Con observación.
- **Limpieza:** “Limpiar filtros” aparece solo si hay búsqueda o filtro activo.
- **Contador de resultados:** “N de M enlaces para “texto””.

La búsqueda y el orden se apilan en mobile. Los filtros usan `flex-wrap`.

### 2.5 Estados vacíos

| Caso | Copy | Acción |
| --- | --- | --- |
| Sin enlaces | “Todavía no compartiste ninguna propuesta” + explicación | “Ir al editor” |
| Sin coincidencias | “No hay enlaces que coincidan” + sugerencia | “Limpiar filtros” |

---

## 3. Tarjeta de enlace

Cada versión se muestra como una tarjeta `rounded-xl border-line bg-panel p-4`.

### 3.1 Identidad

| Elemento | Detalle |
| --- | --- |
| Badge de estado | Aprobado, Por vencer o Vigente (los vencidos sin aprobación ya no se listan) |
| Título | Nombre propio de la versión; editable inline |
| Enlace | `/v/{slug}/hecho-para-vos/{linkId}` en mono, abre el visor en otra pestaña |
| Versión | `vN` |
| Modelo | Etiqueta legible del producto congelado |
| Variante | Label publicado |
| Aprobaciones legacy | “N aprobación/es” en verde si existen |

**Precedencia del badge:** aprobado > por vencer > vigente. Un link aprobado se conserva como historial con badge **APROBADO** (sin el nombre de la opción). Los links vencidos sin aprobación se borran y no muestran ningún aviso de vencimiento en el panel.

### 3.2 Edición del nombre

- Un solo enlace editable a la vez.
- `maxLength=80`; Enter guarda, Escape cancela.
- El nombre vacío se rechaza con “El nombre del enlace no puede quedar vacío.”
- `PATCH /api/links/{linkId}/title`.
- El cambio no afecta al proyecto ni a otras versiones.
- Errores: sesión vencida, fallo genérico o problema de conexión.

### 3.3 Fechas y retención

La fila muestra:

- “Creado dd/mm/aaaa, hh:mm · Vence dd/mm/aaaa, hh:mm (N h)” mientras espera respuesta.
- “Creado … · Aprobado dd/mm/aaaa” cuando ya hay aprobación.
- Si el proyecto conserva respaldo editable: “Quedan X días para editar este proyecto (hasta el …). Descargá la ficha antes de esa fecha.”
- Si el proyecto está archivado: “Proyecto archivado: se conserva el historial, pero ya no se puede compartir.”

**Reglas de tiempo:**

| Reloj | Regla |
| --- | --- |
| Vigencia pública | 48 h desde la publicación |
| Aviso de vencimiento | Últimas 6 h; badge “POR VENCER” |
| Link vencido sin aprobación | Se borra (fila + assets); no queda aviso en el panel |
| Respaldo aprobado | 15 días desde la aprobación |
| Respaldo con comentario o vencido | 7 días desde el comentario o el vencimiento |
| Tope global de respaldo | 15 días desde la creación del link |
| Cupo activo | 15 links pendientes y vigentes |

Una observación sola no libera cupo ni renueva la vigencia. Aprobar o rechazar sí libera cupo.

### 3.4 Acciones

| Acción | Comportamiento | Restricción |
| --- | --- | --- |
| Copiar | Copia la URL canónica; check verde durante 1,8 s | Deshabilitada si ya no está vigente o el proyecto está archivado |
| Abrir visor | Abre `/v/{slug}/hecho-para-vos/{linkId}` en otra pestaña | Solo se muestra mientras el enlace está vigente |
| WhatsApp | Abre `wa.me/?text=` con el mensaje pre-armado y el título | Deshabilitada si ya no está vigente o está archivado |
| Abrir proyecto | Va a `/editor?project={projectId}` | Siempre disponible; un archivado muestra su aviso |
| Eliminar | Confirmación inline | Siempre disponible |

Las acciones deshabilitadas usan `aria-disabled` y estilo apagado, pero **siguen siendo focusables** porque no usan `disabled`. Los iconos miden 16 px dentro de botones de 28–32 px, por debajo del objetivo táctil de 44 px.

Cuando el link temporal ya se borró pero el proyecto sigue editable, la página muestra una sección **“Proyectos editables sin enlace activo”** con el título, los días restantes y **“Abrir proyecto en el editor”**.

### 3.5 Observación

Si existe, se despliega en un `<details>`:

- Título “Motivo del rechazo” si la decisión es rechazo; “Observación del cliente” en el resto.
- Texto completo con saltos de línea.
- Fecha y hora.
- El panel no muestra el canal ni el estado del email; eso vive en el modal de enlace. El visor público tampoco los expone.

### 3.6 Borrado

Confirmación inline:

> “¿Eliminar /v/{slug}/hecho-para-vos/{linkId} y sus respuestas?”
>
> “Sí, eliminar” / “Cancelar”

Durante el borrado el botón pasa a “Eliminando…”. La API elimina la fila, sus respuestas por cascada y limpia Storage best-effort. Un fallo de Storage no impide que el enlace deje de resolver.

### 3.7 Datos congelados en el tiempo

La página recibe `nowMs` del render del servidor y **no lo actualiza con un intervalo**. Una pestaña abierta mucho tiempo conserva los badges y tiempos restantes del momento en que cargó. Lo mismo ocurre con el contador de activos.

---

## 4. Modal “Compartir con tu cliente”

Aunque se abre desde el editor, es el detalle operativo del enlace y comparte lenguaje con `/enlaces`.

### 4.1 Estructura

- `role="dialog"`, `aria-modal`, `aria-label="Compartir con tu cliente"`.
- `max-h-[85vh]` con scroll interno.
- Cierra con X, click en el backdrop y Escape.
- Error con `role="alert"`.

### 4.2 Estado inicial

| Elemento | Detalle |
| --- | --- |
| Explicación | Cada publicación crea una versión nueva vigente 48 h; las anteriores quedan intactas; una observación no renueva |
| Qué se publica | Copy según familia: mate (rotación, escala y espejo), caja/tabla (rotación y escala), caja bolsa (escala, posición, modo y acabado) |
| Contador | “Propuestas esperando respuesta” `X/15` |
| Límite | Bloqueo y aviso al llegar a 15 |
| Nombre | “Nombre de esta propuesta”, máximo 80, precarga `título · vN` |
| CTA | “Publicar versión nueva” |

El nombre se puede editar después desde “Mis enlaces” sin afectar a otras versiones. Si el taller lo borra, el servidor decide el default con la versión real.

### 4.3 Validaciones antes de publicar

| Caso | Mensaje |
| --- | --- |
| Proyecto sin guardar | “Guardá el proyecto para poder publicar.” |
| Sin diseño | “Cargá el diseño del grabado para congelar la versión (vive en la pestaña Diseño).” |
| Límite de 15 | “Alcanzaste el máximo de 15 enlaces activos…” |
| Desborde | Confirmación “Publicar de todas formas” / “Volver a ajustar” |
| Textura >300 KB | “El diseño es demasiado denso…” |
| Original >10 MB | “No se pudo congelar el archivo original…” |
| 402 | Abre el paywall |
| Sesión vencida | “La sesión venció: iniciá sesión de nuevo.” |
| Proyecto archivado | “El respaldo editable de este proyecto ya se limpió…” |
| Red | “No pudimos conectar. Revisá tu conexión y reintentá.” |

### 4.4 Resultado

- “Enlace listo · versión N · título”.
- URL corta en mono.
- “Copiar enlace” con feedback “¡Copiado!”.
- “Enviar por WhatsApp” en primario.
- Mensaje pre-armado visible.
- Vigencia y fecha de vencimiento.
- “Publicar otra versión” y “Abrir vista del cliente”.
- Enlace al pie: “Ver todas mis propuestas” → `/enlaces`.

WhatsApp abre el selector de contactos (`wa.me/?text=`), sin destinatario. El número del Perfil es el destino de la aprobación del cliente, no el destinatario del envío.

### 4.5 Lista de versiones

Cada versión muestra:

- Número, título, `/v/{slug}/hecho-para-vos/{id}`.
- Badge de estado y chip “CON OBSERVACIÓN”.
- Vencimiento y tiempo restante.
- Aprobaciones legacy (`N ✓`).
- Copiar y eliminar con confirmación.
- Observación desplegable con fecha, canal y estado del email.
- Decisión con fecha.

El borrado libera cupo si la versión esperaba respuesta. La lista se actualiza localmente al publicar o eliminar, sin recargar la página.

---

## 5. Sistema visual observado

- Fondo carbón, tarjetas `bg-panel`, bordes dorados translúcidos, CTA primario con gradiente dorado.
- Títulos en sans; `font-display` no se usa en esta vista.
- Badges con colores semánticos: dorado (aprobado), esmeralda (vigente), ámbar (por vencer).
- El header sticky y la barra inferior mobile son los mismos del editor y Perfil.
- La página reserva `pb-28` en mobile para no quedar tapada por la barra inferior.

### Inconsistencias detectadas

1. **`bg-surface` no existe como token.** Se usa cinco veces en `link-modal.tsx`; Tailwind no genera la utilidad y esos bloques quedan transparentes. Es el defecto visual más concreto del modal.
2. **Objetivos táctiles chicos:** acciones de 28–32 px, chips de filtro de ~36 px e iconos de 12–16 px.
3. **Grilla de estadísticas fija en tres columnas:** se comprime en mobile.
4. **Sin `loading.tsx` ni `error.tsx`:** la página es dinámica, limpia respaldos y hace varias consultas antes de pintar; no hay skeleton ni boundary propio.
5. **Tiempos congelados:** no hay intervalo que actualice badges ni cupos.
6. **Densidad de la fila:** fechas, decisión, backup, cinco acciones y observación compiten en la misma tarjeta.
7. **Jerarquía tipográfica:** conviven 11, 12, 14, 16 y 24 px; los metadatos no siguen una escala única.
8. **CTA PRO ausente:** el header de `/enlaces` no recibe `onUnlockRequest`.
9. **Copiar en la lista de versiones del modal no da feedback.**
10. **Colores hardcodeados:** el CTA del header y el botón primario repiten hexadecimales en vez de usar tokens.

---

## 6. Archivos de referencia

| Función | Archivo |
| --- | --- |
| Página y datos | `app/enlaces/page.tsx` |
| Vista cliente | `components/links/links-manager.tsx` |
| Modal de publicación | `components/links/link-modal.tsx` |
| Estados y badges | `lib/links/states.ts` |
| Búsqueda, filtros y orden | `lib/links/management.ts` |
| Retención y cupo | `lib/links/retention.ts` |
| Título de versión | `lib/links/title.ts` |
| API de publicación | `app/api/links/route.ts` |
| API de borrado | `app/api/links/[linkId]/route.ts` |
| Header | `components/layout/app-header.tsx` |
