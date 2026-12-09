# Spec — Ciclo de vida y estados de los enlaces

**Versión:** 1.0 · **Fecha:** 04-dic-2026  
**Ámbito:** comportamiento implementado en `main` (commit `5a56449`)  
**Tipo:** spec técnica + operativa. Describe lo que el código hace hoy; no propone cambios.  
**Fuentes de verdad:** `lib/links/*`, `lib/projects/cleanup.ts`, `app/api/links/*`, `app/enlaces/page.tsx`, `components/links/*`, `components/editor/editor-shell.tsx`, migraciones `0004`, `0010`, `0013` y `0014`.

---

## 0. Resumen en 60 segundos

Un enlace tiene **dos relojes distintos** y no hay que mezclarlos:

1. **Enlace público** (`/v/{taller}/hecho-para-vos/{linkId}`; el formato viejo `/v/{linkId}` redirige): es lo que ve el cliente. Los enlaces nuevos viven **48 h** desde la publicación. Los enlaces publicados antes del cambio de TTL conservan su fecha vieja (hasta **30 días**). Al vencer, el cliente ve una página amable de “propuesta finalizada”; el diseño ya no se muestra.
2. **Respaldo editable del proyecto**: es la copia privada que permite abrir el proyecto en el editor, seguir editándolo y descargar la Ficha Técnica. Tiene un **tope global de 15 días desde la creación de cada enlace**. Dentro de ese tope: aprobado = 15 días desde la aprobación (en la práctica, el tope global lo recorta a creación + 15 días); rechazado o vencido = 7 días desde el rechazo/vencimiento; pendiente = 48 h + 7 días. Al limpiarse el respaldo **no se borra el enlace público**: el link sigue visible hasta su propia fecha de vencimiento.

Además:

- La **decisión del cliente es única e inmutable**: aprobar o rechazar, una sola vez.
- La **observación es única**: 1 a 280 code points, se puede enviar sola o antes/después de aprobar. Un rechazo consume la observación como motivo.
- **Copiar/Compartir** solo se habilitan si el link está vivo **y** el proyecto no está archivado. Un link aprobado o rechazado se puede seguir compartiendo mientras no venza.
- **Abrir vista del cliente** y **Abrir proyecto** siguen disponibles siempre; si el link venció o el proyecto se archivó, muestran el aviso correspondiente.
- **Eliminar enlace** está disponible siempre y borra también respuestas/aprobaciones y los assets públicos de esa versión.

---

## 1. Alcance

### 1.1 En alcance

| Superficie | Qué cubre |
| :--- | :--- |
| Publicación | `POST /api/links`, TTL, versionado, tope PRO, plan, proyecto archivado |
| «Mis enlaces» | `/enlaces`: estados, filtros, búsqueda, acciones, borrado, título |
| Editor | Modal de enlaces, versiones, tope activo, proyecto archivado, Ficha Técnica |
| Vista del cliente | `/v/[slug]/hecho-para-vos/[linkId]`: diseño, decisión, observación, vencimiento, errores |
| Retención | Cálculo del respaldo editable y limpieza perezosa |
| API | Contratos de publicación, listado, borrado, decisión y observación |

### 1.2 Fuera de alcance

- Internals del visor 3D y del compositor de grabado.
- Diseño visual de la Ficha Técnica y del PDF.
- Facturación, Mercado Pago, planes y paywall (solo se documenta el efecto `FREE ⇒ 402`).
- Plantillas de email y entrega real de Resend.
- Autenticación, RLS y grants (se documenta el efecto observable).

---

## 2. Glosario

| Término | Significado |
| :--- | :--- |
| **Link / enlace** | Fila de `links` con un `link_id` de 6 caracteres `[a-z0-9]`. Es una versión inmutable de un proyecto. |
| **Vista del cliente** | Página pública `/v/{taller}/hecho-para-vos/{linkId}`, sin sesión. El link es la credencial. |
| **Respaldo editable** | `projects.state` + original privado en `designs/{userId}/{projectId}.{ext}`. Permite abrir el editor y exportar la ficha. |
| **Proyecto archivado** | Proyecto cuyo respaldo editable ya se limpió (`editable_cleared_at` no nulo, `state` nulo). |
| **Enlace vivo / vigente** | `now < expires_at` y fecha parseable. |
| **Enlace vencido** | `now >= expires_at`, o `expires_at` inválida (fail-closed). |
| **Activo (tope PRO)** | Link vivo que todavía espera decisión del cliente. Una observación sola no lo libera. |
| **Decisión** | `approved` o `rejected`, única e inmutable por link. |
| **Observación** | Texto de 1 a 280 code points, único por link. Puede ser el motivo del rechazo. |
| **Canal** | `email` (aviso al taller) o `whatsapp` (texto pre-armado). |
| **Link legacy de vigencia** | Link creado antes de `950ee52`; conserva `expires_at` de hasta 30 días. |
| **Payload legacy** | Payload `schemaVersion <= 1` con textura inline. Se sintetiza una variante `A`; no admite decisión nueva, solo observación. |

---

## 3. Modelo de datos

### 3.1 Tablas

| Tabla | Rol | Campos relevantes |
| :--- | :--- | :--- |
| `links` | Versión publicada e inmutable | `link_id`, `project_id`, `user_id`, `version`, `title`, `payload`, `expires_at`, `created_at`, `created_by_pro` |
| `link_responses` | Respuesta del cliente, una por link | `link_id` (PK), `decision`, `decision_variant_id`, `decided_at`, `decision_channel`, `observation`, `observed_at`, `observation_channel`, `*_email_sent_at`, `*_email_error` |
| `link_approvals` | Aprobaciones legacy | `link_id`, `variant_id`, `approved_at` |
| `projects` | Proyecto editable e historial | `id`, `user_id`, `title`, `state`, `editable_cleared_at` |

Relaciones:

- `links.project_id → projects.id ON DELETE CASCADE`.
- `links.user_id → users.id ON DELETE CASCADE`.
- `link_approvals.link_id → links.link_id ON DELETE CASCADE`.
- `link_responses.link_id → links.link_id ON DELETE CASCADE`.

### 3.2 Storage

| Bucket | Visibilidad | Contenido | Se borra al… |
| :--- | :--- | :--- | :--- |
| `link-assets` | Público de lectura | Textura y logo congelados por versión (`{linkId}/…`) | Eliminar el link (best-effort) |
| `designs` | Privado | Original del proyecto (`{userId}/{projectId}.{ext}`) | Limpiar el respaldo editable del proyecto |

**Clave:** limpiar el respaldo **no** borra `link-assets`; por eso el enlace público puede seguir funcionando después del archivado.

---

## 4. Los dos relojes

### 4.1 Vigencia del enlace público

| Regla | Valor |
| :--- | :--- |
| TTL de un enlace nuevo | **48 h** desde la publicación (`LINK_TTL_HOURS = 48`) |
| Links legacy | Conservan su `expires_at` original, hasta **30 días** |
| Aviso “por vencer” | Últimas **6 h** (`LINK_WARN_HOURS = 6`) |
| Borde de vencimiento | `now >= expires_at` ⇒ vencido. Fecha inválida ⇒ vencido |
| Etiqueta de tiempo | Horas si faltan ≤48 h; días si faltan >48 h; `"vencido"` si ya pasó |
| Zona horaria de pantalla | `America/Argentina/Buenos_Aires`; el cálculo interno es UTC |

La vigencia pública **no se renueva** por una observación, una aprobación ni un rechazo. Solo una publicación nueva crea otro link con sus propias 48 h.

### 4.2 Respaldo editable

El deadline de un link se calcula así:

```text
stateDeadline =
  aprobado   → (max(decided_at, last_approved_at) || expires_at) + 15 días
  rechazado  → (decided_at || last_approved_at || expires_at) + 7 días
  pendiente  → expires_at + 7 días

backupDeadline(link) = min(stateDeadline, created_at + 15 días)
backupDeadline(proyecto) = max(backupDeadline de todos sus links)
```

Reglas finas:

- Si `created_at` es inválido o falta, **no se aplica el tope** (compatibilidad).
- En aprobados, si no hay fecha de aprobación, se usa `expires_at` como fallback.
- En rechazados, si no hay `decided_at`, se usa la última aprobación legacy o `expires_at`.
- Un proyecto **sin links** es un borrador y no se limpia por esta regla.
- El respaldo es **del proyecto**, no del link: si un proyecto tiene varias versiones, se limpia cuando vence el plazo más lejano.
- Una observación sola **no cambia** el deadline: sigue siendo el de pendiente.
- **Etiqueta del respaldo:** horas si faltan menos de 48 h; días si faltan 48 h o más; `null` si el deadline ya pasó.
- **Aprobado y tope global:** como la aprobación siempre ocurre después de la creación, `aprobación + 15d` siempre es mayor que `creación + 15d`; con `created_at` válido, el deadline efectivo de un aprobado es exactamente `creación + 15d`.

### 4.3 Por qué a veces se ven 15 días y 30 días juntos

Es correcto que un link legacy muestre:

- **Enlace público:** vence en 30 días.
- **Respaldo editable del proyecto:** 15 días (o menos).

Son dos cosas distintas:

- El link público se publicó con la TTL vieja de 30 días.
- El respaldo editable se corta a los 15 días desde la creación.
- A los 15 días se limpia el proyecto editable.
- Del día 15 al 30 el cliente todavía puede ver el diseño.
- Después del día 30 ve el aviso de vencimiento.

Para un link nuevo, en cambio: enlace público 48 h; respaldo pendiente 9 días (48 h + 7 días), siempre por debajo del tope de 15.

### 4.4 Cuándo corre la limpieza

No hay `pg_cron` ni dominio garantizado. La limpieza es **perezosa**:

- Se ejecuta al abrir `/editor` y al abrir `/enlaces`, server-side, con service-role y filtro por dueño.
- Es idempotente: el `UPDATE` está condicionado a `editable_cleared_at IS NULL`.
- Es fail-soft: si falla una lectura/escritura, el proyecto queda intacto.
- Procesa hasta **200 proyectos** por pasada. La consulta no tiene `ORDER BY`: no garantiza atender primero a los más vencidos; los que quedan fuera se van atendiendo en visitas siguientes a medida que los seleccionados se archivan.

---

## 5. Estados

### 5.1 Prioridad del badge

`linkEditionState` y `linkManagementState` usan esta prioridad:

| Prioridad | Estado | Condición |
| :---: | :--- | :--- |
| 1 | **RECHAZADO** | `decision = rejected` |
| 2 | **APROBADO** | `decision = approved` o aprobación legacy |
| 3 | **VENCIDO** | sin decisión y `now >= expires_at` |
| 4 | **POR VENCER** | sin decisión y faltan ≤6 h |
| 5 | **VIGENTE** | sin decisión y faltan >6 h |

Consecuencia importante: un link aprobado que ya venció **sigue mostrando APROBADO**, no VENCIDO. La fila igual muestra la fecha de vencimiento y, si corresponde, `(vencido)`.

### 5.2 Tabla de estados

| Estado | Cómo se determina | Badge | Vista del cliente | Respaldo editable |
| :--- | :--- | :--- | :--- | :--- |
| **Vigente** | Sin decisión, faltan >6 h | `VIGENTE` | Diseño + formularios de decisión/observación | Pendiente: `expires + 7d`, con tope de 15d |
| **Por vencer** | Sin decisión, faltan ≤6 h | `POR VENCER` | Diseño + banner “Vence en X h” + formularios | Igual que vigente |
| **Vencido** | Sin decisión, `now >= expires` | `VENCIDO` | Aviso de propuesta finalizada; sin diseño | `expires + 7d`, con tope de 15d |
| **Aprobado** | `approved` o aprobación legacy | `APROBADO [Opción X]` | Diseño + tarjeta de aprobación; sin formulario de decisión | `creación + 15d` (el tope recorta la aprobación + 15d) |
| **Rechazado** | `rejected` | `RECHAZADO` | Diseño + tarjeta de rechazo con motivo; sin formulario de decisión | `rechazo + 7d`, con tope de 15d |
| **Con observación** | `observation` no nula (ortogonal) | No cambia el badge; chip `CON OBSERVACIÓN` en el editor | Tarjeta azul “TU OBSERVACIÓN” (salvo rechazado, donde va dentro de la tarjeta de rechazo); puede seguir sin decidir o ya decidido | No cambia el deadline |
| **Proyecto archivado** | `editable_cleared_at` no nulo | El badge del link, pero la fila avisa “Respaldo editable eliminado” | Si el link sigue vivo, el diseño se ve igual | No hay respaldo |
| **Link eliminado** | No existe la fila | No aparece en el panel | Página “No encontramos esta propuesta” | No aplica |
| **ID inválido** | `canonicalizeLinkId` devuelve `null` | No aparece | Misma página de “No encontramos” | No aplica |
| **Error de DB** | Falla la lectura del link | Banner si falla `links`, `projects` o `responses`; `link_approvals` es fail-soft | Página “La propuesta no se puede leer ahora” | No aplica |

### 5.3 “Con observación” no es un estado exclusivo

Una observación puede coexistir con:

- Vigente, por vencer o vencido.
- Aprobado (observación antes o después de aprobar).
- Rechazado (la observación es el motivo).

En «Mis enlaces», el filtro **Con observación** muestra cualquier fila con `observation`, sin importar su estado. En el editor, el chip `CON OBSERVACIÓN` se suma al badge de estado.

### 5.4 Diagrama de transiciones

```mermaid
stateDiagram-v2
    [*] --> Vigente: publicar (48 h)
    Vigente --> PorVencer: faltan ≤ 6 h
    Vigente --> Aprobado: cliente aprueba
    PorVencer --> Aprobado: cliente aprueba
    Vigente --> Rechazado: cliente rechaza
    PorVencer --> Rechazado: cliente rechaza
    Vigente --> Vencido: expires_at
    PorVencer --> Vencido: expires_at
    Aprobado --> AprobadoVencido: expires_at (badge sigue APROBADO)
    Rechazado --> RechazadoVencido: expires_at (badge sigue RECHAZADO)
    Vigente --> VigenteConObservacion: observación
    PorVencer --> PorVencerConObservacion: observación
    Aprobado --> AprobadoConObservacion: observación posterior
    Vigente --> Eliminado: eliminar
    Aprobado --> Eliminado: eliminar
    Vencido --> Eliminado: eliminar
    AprobadoVencido --> Eliminado: eliminar
```

> El diagrama muestra los estados visibles. “Con observación” es una bandera, no un estado excluyente. El archivado del proyecto es otra dimensión: puede ocurrir con el link vivo o vencido y no cambia el estado del link.

### 5.5 Transiciones y efectos

| Desde | Evento | Hacia | Efectos |
| :--- | :--- | :--- | :--- |
| — | Publicar | Vigente | Crea fila `links`, congela payload, sube assets, `expires_at = now + 48 h` |
| Vigente / Por vencer | Cliente aprueba | Aprobado | Escribe `link_responses` + `link_approvals` legacy; no cambia `expires_at` |
| Vigente / Por vencer | Cliente rechaza | Rechazado | Escribe decisión + observación obligatoria + canal; no cambia `expires_at` |
| Vigente / Por vencer | Cliente observa | Igual + observación | Escribe solo la observación; no cambia `expires_at` |
| Vigente / Por vencer | Llega `expires_at` | Vencido | La vista pública pasa a aviso; el panel muestra VENCIDO |
| Aprobado / Rechazado | Llega `expires_at` | Aprobado/Rechazado vencido | El badge sigue siendo APROBADO/RECHAZADO; copiar/compartir se bloquea |
| Cualquiera | Se limpia el respaldo | Proyecto archivado | `state = null`, `editable_cleared_at = now`, se borra el original; links y respuestas se conservan |
| Cualquiera | Eliminar link | Eliminado | Borra fila, respuestas, aprobaciones y assets de la versión; el proyecto no se borra |
| Cualquiera | Publicar otra versión | Nuevo link Vigente | El link anterior no cambia; se suma una versión nueva |

---

## 6. Matriz de acciones

### 6.1 Acciones del taller

| Estado | Ver vista cliente | Copiar | Compartir WhatsApp | Abrir proyecto | Editar título | Ficha Técnica | Eliminar | Publicar nueva versión |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Vigente | Sí | Sí | Sí | Sí | Sí | Sí | Sí | Sí, si hay cupo |
| Por vencer | Sí | Sí | Sí | Sí | Sí | Sí | Sí | Sí, si hay cupo |
| Vencido (sin decisión) | Sí, aviso | **No** | **No** | Sí, si hay respaldo | Sí | Sí, si hay respaldo; sin link activo | Sí | Sí, si hay cupo |
| Aprobado (vivo) | Sí | Sí | Sí | Sí | Sí | Sí | Sí | Sí, si hay cupo |
| Rechazado (vivo) | Sí | Sí | Sí | Sí | Sí | Sí | Sí | Sí, si hay cupo |
| Aprobado/Rechazado (vencido) | Sí, aviso | **No** | **No** | Sí, si hay respaldo | Sí | Sí, si hay respaldo; sin link activo | Sí | Sí, si hay cupo |
| Proyecto archivado + link vivo | Sí, diseño | **No** | **No** | Sí, aviso de archivado | Sí | **No** (sin respaldo) | Sí | **No** sobre ese proyecto (`PROJECT_ARCHIVED`) |
| Proyecto archivado + link vencido | Sí, aviso | **No** | **No** | Sí, aviso de archivado | Sí | **No** (sin respaldo) | Sí | **No** sobre ese proyecto |
| Link eliminado | No, 404 | No | No | No | No | No | No | Depende del proyecto |

Notas:

- **Copiar/Compartir** usan `linkShareable`: link vivo **y** proyecto no archivado. No miran la decisión: un aprobado o rechazado vivo se sigue compartiendo (decisión del titular, 03-dic-2026).
- **Abrir vista del cliente** nunca se deshabilita. Si el link venció, abre el aviso; si el proyecto está archivado pero el link vive, abre el diseño.
- **Abrir proyecto** nunca se deshabilita. Si el proyecto está archivado, el editor abre en blanco (sin `projectId`), muestra el cartel y no carga el estado del proyecto archivado.
- **Editar título** sigue disponible incluso con el proyecto archivado: el título es parte del registro histórico.
- **Ficha Técnica** solo se exporta desde el editor. Con el proyecto archivado no se carga su estado en el editor, así que no hay ficha de ese proyecto.
- **Publicar nueva versión** requiere plan PRO o `pro_grace`, proyecto con `state`, y menos de 15 links activos. En un proyecto archivado, un `POST /api/links` directo con su `projectId` responde `409 PROJECT_ARCHIVED`; desde el editor no hay `projectId` cargado para publicar sobre él.
- **Eliminar** siempre está disponible; no requiere que el link esté vivo.

### 6.2 Acciones del cliente

| Estado | Ver diseño | Aprobar / Rechazar | Observar | WhatsApp | Copiar código de aprobación |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Vigente | Sí | Sí, una vez | Sí, una vez | Sí, como canal de rechazo/observación (si hay número) | Solo si aprobó y no hay WhatsApp |
| Por vencer | Sí | Sí, una vez | Sí, una vez | Sí, como canal de rechazo/observación (si hay número) | Solo si aprobó y no hay WhatsApp |
| Vencido | **No**, aviso | **No** (410) | **No** (410) | Sí, CTA de contacto del aviso (si hay número) | No |
| Aprobado (vivo) | Sí | **No** (409) | Sí, una vez si no observó | Sí, botón “Contactar al taller” (si hay número) | Solo si no hay WhatsApp |
| Rechazado (vivo) | Sí | **No** (409) | **No** (la observación es el motivo) | Solo fallback si el email falló (si hay número) | No |
| Proyecto archivado + link vivo | Sí | Sí, una vez | Sí, una vez | Sí, como canal de rechazo/observación (si hay número) | Solo si aprobó y no hay WhatsApp |
| Proyecto archivado + link vencido | **No**, aviso | **No** | **No** | Sí, CTA del aviso (si hay número) | No |
| Link eliminado | **No**, 404 | **No** | **No** | No | No |

---

## 7. Superficie «Mis enlaces» (`/enlaces`)

### 7.1 Carga

1. Requiere sesión; sin sesión redirige a `/auth`.
2. Ejecuta `cleanupExpiredProjectBackups` antes de listar (fail-soft).
3. Lee hasta **500 links** del dueño, con service-role y filtro `user_id`.
4. Lee proyectos (`title`, `editable_cleared_at`), aprobaciones legacy y `link_responses`.
5. Calcula `backupUntil` por proyecto como el máximo de sus links.
6. Pasa `rows` + `nowMs` al componente cliente para evitar saltos de hidratación.

Si falla la lectura de `links`, `projects` o `link_responses`, muestra un banner “No pudimos cargar todos tus enlaces” y conserva lo que pudo leer. Un fallo de `link_approvals` solo se loguea (fail-soft): el badge legacy cae a “sin aprobaciones”.

### 7.2 Cabecera y métricas

- Título **Mis enlaces**.
- Métricas: total de enlaces, **activos esperando respuesta / 15**, y **con observación**.
- “Activo” = link vivo que todavía espera decisión. Aprobar o rechazar libera el cupo; una observación sola no.
- Las tres métricas se calculan sobre las filas listadas (máximo 500), no sobre el total real de la cuenta.

### 7.3 Búsqueda, filtros y orden

Búsqueda tolerante a mayúsculas/espacios sobre:

- `linkId`, `projectId`, título del proyecto y **nombre propio del enlace**.
- Modelo del producto y label de la variante.
- Decisión (`aprobado`, `rechazado`, `pendiente`).
- Observación.
- Versión (`v1`, `version 1`).
- Fechas formateadas de creación y vencimiento.

Filtros:

| Filtro | Qué muestra |
| :--- | :--- |
| Todos | Todo |
| Vigentes | Badge `vigente` |
| Por vencer | Badge `por_vencer` |
| Vencidos | Badge `vencido` (sin decisión) |
| Aprobados | Badge `aprobado` |
| Rechazados | Badge `rechazado` |
| Con observación | Cualquier fila con observación, sin importar el estado |

Orden:

- **Más recientes** (default): `created_at DESC`, desempate `linkId` ascendente.
- **Vencen antes**: `expires_at ASC`, desempate `linkId` ascendente.
- **Por proyecto**: título ascendente, luego creación descendente, luego `linkId`.

### 7.4 Fila

Cada fila muestra:

- Badge de estado + **nombre editable del enlace** + `#projectId` corto.
- Link `/v/{taller}/hecho-para-vos/{linkId}`, versión, modelo, variante y cantidad de aprobaciones legacy.
- El nombre del enlace es independiente del proyecto y de las demás versiones; el proyecto se conserva como agrupador (orden «Por proyecto»).
- `Creado … · Enlace público: vence … (tiempo restante)`. El tiempo restante se omite cuando el badge es VENCIDO; si el link está aprobado/rechazado pero ya venció, se muestra `(vencido)`.
- Mensaje de respaldo editable o de proyecto archivado.
- Decisión y fecha, si existe.
- Observación desplegable, si existe.

Mensaje de respaldo (proyecto no archivado):

> Respaldo editable del proyecto: X (hasta el …) · tope 15 días desde la creación de cada enlace. Es la copia privada para editar y descargar la ficha; el enlace público vence el … (o “venció” si ya expiró) y no se borra al limpiar el respaldo. Descargá la Ficha Técnica (PDF/PNG) desde el editor antes de que se limpie.

Ese mensaje solo se renderiza si `backupRemainingLabel` devuelve un valor. Si el plazo ya pasó y la limpieza todavía no archivó el proyecto (por ejemplo, porque falló), la fila no muestra mensaje de respaldo.

Mensaje de proyecto archivado:

> Respaldo editable del proyecto eliminado · se conserva el historial (título, enlaces y respuestas). El enlace público sigue vigente hasta … pero ya no se puede compartir.

Si el link ya venció, el segundo mensaje dice “El enlace público ya venció.”

### 7.5 Acciones de la fila

| Acción | Comportamiento |
| :--- | :--- |
| Abrir link `/v/{taller}/hecho-para-vos/{linkId}` | `target="_blank"`; si venció, título “Ver aviso de vencimiento” |
| Copiar | Copia la URL canónica; deshabilitado si `!linkShareable` |
| Compartir WhatsApp | Abre `wa.me/?text=…` con el nombre propio del enlace; deshabilitado si `!linkShareable` |
| Abrir proyecto | `/editor?project={projectId}`; si está archivado, el editor muestra el aviso |
| Editar nombre del enlace | Inline, máximo 80 caracteres; `PATCH /api/links/{id}/title`; disponible incluso archivado |
| Eliminar | Confirmación “¿Eliminar /v/{taller}/hecho-para-vos/{id} y sus respuestas?”; luego `DELETE /api/links/{id}` |

`Copiar`/`Compartir` deshabilitados se ven en gris, con `aria-disabled` y un `title` que explica el motivo:

- Link vencido: “El enlace venció: generá uno nuevo para compartir”.
- Proyecto archivado: “El respaldo del proyecto se limpió: no se puede compartir”.

### 7.6 Vacíos y errores

- Sin links: “Todavía no publicaste enlaces” + CTA al editor.
- Sin coincidencias: “No hay enlaces que coincidan” + limpiar filtros.
- Error de carga: banner ámbar con “Recargar”.
- Error de acción: banner rojo con el detalle (sesión vencida, portapapeles bloqueado, etc.).

---

## 8. Superficie editor

### 8.1 Publicación

- Requiere sesión y plan **PRO** o **pro_grace**. FREE ⇒ `402 PAYWALL_REQUIRED` con `capability: links.generate`.
- Valida `projectId` UUID y **exactamente una variante** (A/B/C desactivadas para links nuevos).
- Valida ownership del proyecto; proyecto ajeno/inexistente ⇒ `404 PROJECT_NOT_FOUND`.
- Proyecto archivado (`state` nulo) ⇒ `409 PROJECT_ARCHIVED`.
- Tope PRO: **15 links activos**. Si el conteo falla ⇒ `503 LINKS_UNAVAILABLE` (fail-closed). Si `count >= 15` ⇒ `409 ACTIVE_LINKS_LIMIT`.
- Genera `linkId` de 6 chars con reintentos de colisión; si se agota ⇒ `503 LINK_ID_EXHAUSTED`.
- Versión = `max(version) + 1` del proyecto.
- Título propio de la versión: el modal lo pide/confirma (máximo 80). Si no llega, el server usa el título del proyecto (v1) o «título · vN» (v2+). Editarlo después no toca `projects.title`.
- Congela branding, configuración y variante en el payload; sube textura y logo a `link-assets`.
- La textura es obligatoria: si falla la subida ⇒ `503 STORAGE_UNAVAILABLE`. El original y el logo son best-effort: si fallan, se loguea y el publish continúa (sin logo, el visor usa iniciales).
- `expires_at = now + 48 h`; inserta la fila y devuelve URL, mensaje de WhatsApp, `activeCount` y `activeLimit`.

El **payload** es inmutable: no hay update del contenido de una versión publicada. El único campo editable es `title` (metadata, fuera del payload). “Editar” el diseño de un link significa publicar otra versión.

### 8.2 Modal de enlaces

- Pide el **nombre de esta propuesta** (prefill: título del proyecto para v1; «título · vN» para v2+). Se puede editar después en «Mis enlaces».
- Muestra `Links activos esperando respuesta: X/15`.
- Si `X >= 15`, bloquea “Publicar versión nueva” y explica: esperar respuesta, eliminar un enlace o dejar vencer uno.
- Si el publish devuelve `PROJECT_ARCHIVED` (el proyecto se archivó mientras el editor estaba abierto), muestra el blocker “El respaldo editable de este proyecto ya se limpió…” y no publica.
- Lista hasta **100 versiones** del proyecto, la más nueva primero.
- Cada versión muestra su **nombre propio**, badge, `vence … (tiempo)`, aprobaciones legacy y, si existe, observación/decisión.
- Acciones por versión: **Copiar** y **Eliminar**.
- Al publicar, muestra la URL del link, “Copiar Enlace”, “Enviar por WhatsApp” y “Abrir vista del cliente”.

### 8.3 Proyecto archivado

Cuando `/editor?project={id}` apunta a un proyecto archivado:

- No se carga el `state` ni el diseño del proyecto archivado.
- El store se limpia (`restoreState(defaultSnapshot(), null)`) para que un autosave no reviva el proyecto.
- El editor abre en blanco, sin `projectId`, y muestra el cartel: el respaldo editable se limpió; el historial sigue en «Mis enlaces»; no se puede volver a editar; los enlaces publicados conservan su vigencia.
- El botón “Ver el historial en Mis enlaces” lleva a `/enlaces`.
- No se puede publicar una versión nueva **sobre ese proyecto**: un `POST /api/links` directo con su `projectId` responde `409 PROJECT_ARCHIVED`. Desde la UI no hay `projectId` cargado, así que el modal pide guardar el proyecto para poder publicar.

### 8.4 Ficha Técnica

- La Ficha Técnica se exporta desde el editor (PNG/PDF), no desde «Mis enlaces».
- Si hay un link vivo entre las 100 versiones más recientes, la ficha se liga al más nuevo no vencido.
- Si ningún link de esas 100 está vivo, la ficha sale **sin enlace activo** (honesto).
- Si el proyecto está archivado, su estado no se carga en el editor (abre en blanco con el aviso), así que no hay Ficha Técnica de ese proyecto.

### 8.5 Nuevo diseño

- El CTA “Nuevo diseño” de «Mis enlaces» abre `/editor?nuevo=1`.
- El server **no** carga el último proyecto: el editor arranca con un snapshot en blanco (`restoreState(defaultSnapshot(), null)`).
- El primer cambio crea un **proyecto nuevo** (título default «Producto · DD/MM») y sus links quedan separados de los anteriores.
- Sin `?nuevo=1`, el editor sigue restaurando el proyecto más reciente.

---

## 9. Superficie vista del cliente (`/v/[slug]/hecho-para-vos/[linkId]`)

### 9.1 Árbol de decisión del server

```text
linkId no canónico (no es 6 chars [a-z0-9]) → notFound()
                         ↓
        lectura de links por link_id (service-role)
                         ↓
        error de DB → UnavailableNotice (página amable)
        sin fila    → notFound() (“No encontramos esta propuesta”)
        expires inválida o now >= expires → ExpiredNotice
        link vivo   → buildPublicView(payload) + ClientViewer
```

- El `linkId` es case-insensitive y tolera URLs pegadas (`/v/3a8f9b`, `/v/taller/hecho-para-vos/3a8f9b`, `dominio.com/v/3a8f9b`).
- La página es `noindex, nofollow`: el link es privado por oscuridad, no por login.
- No muestra footer legal: el cliente final del taller no contrata el SaaS.

### 9.2 Link vivo: qué ve el cliente

- Marca del taller (logo o iniciales) y “Vista Previa Oficial”.
- Banner de vigencia: “Vigencia de la propuesta: hasta el …”. En las últimas 6 h: “Vence en X h” o “Vence en menos de 1 h”.
- Escena 3D del diseño congelado.
- Selector de variantes solo si el payload tiene más de una (links legacy A/B/C). Los links nuevos publican una sola.
- Acordeón por producto: mate → **Modelo / Virola (mm) / Cuerpo**; termo → **Modelo / Medidas / [Material] / Acabado** (Material en mate-termo y quencher); caja → **Modelo / Medidas / Acabado**; tabla → **Modelo / Medidas / Superficie de Grabado / Acabado**; matebox → **Modelo / Medidas / Modo / Acabado**.
- Formulario de decisión y observación.

### 9.3 Decisión

| Regla | Comportamiento |
| :--- | :--- |
| Cantidad | Una sola decisión por link |
| Inmutabilidad | Aprobar y luego rechazar (o viceversa) ⇒ `409 DECISION_TAKEN`; no se modifica nada |
| Variante | Debe existir en el payload congelado; si no ⇒ `400 variant_id` |
| Aprobación | No acepta observación ni canal; WhatsApp es solo CTA posterior |
| Rechazo | Exige `channel` (`email` o `whatsapp`) y motivo de 1..280 code points |
| Rechazo con observación existente | Reutiliza la observación; no crea otra |
| Reintento idéntico | `200 already` (idempotente), sin duplicar filas |
| Fallback email→WhatsApp (rechazo) | Si el reintento es el mismo rechazo/variante y el email del aviso no salió, un envío por WhatsApp se acepta: `200 already`, cambia el canal del aviso y limpia el error |
| Link vencido | `410 LINK_EXPIRED`; cero escrituras |
| Link inexistente/eliminado | `404 NOT_FOUND` |
| WhatsApp no configurado | `400 WHATSAPP_UNAVAILABLE`; cero escrituras |
| Falla la lectura del link | `503 LINK_UNAVAILABLE` |
| Falla la RPC o vuelve vacía | `503 UNAVAILABLE` |

La decisión **no cambia** `expires_at`: el link sigue vivo hasta su fecha original.

### 9.4 Observación

| Regla | Comportamiento |
| :--- | :--- |
| Cantidad | Una sola observación por link |
| Longitud | 1..280 code points (no UTF-16) |
| Normalización | `\r\n`/`\r` ⇒ `\n`; quita controles C0; colapsa 3+ saltos; trim |
| Momento | Antes o después de aprobar; aprobar no la consume |
| Rechazo | El motivo del rechazo ES la observación; no se puede enviar otra después |
| Reintento idéntico | `200 already` |
| Texto distinto | `409 OBSERVATION_TAKEN` |
| Fallback email→WhatsApp | Si el texto es idéntico, el canal guardado es `email` y el email no salió, un nuevo envío por `whatsapp` se acepta: `200 already`, cambia el canal a `whatsapp` y limpia el error de email |
| Link vencido | `410 LINK_EXPIRED`; cero escrituras |
| WhatsApp no configurado | `400 WHATSAPP_UNAVAILABLE`; cero escrituras |
| Falla la lectura del link | `503 LINK_UNAVAILABLE` |
| Falla la RPC o vuelve vacía | `503 UNAVAILABLE` |

La observación **no renueva** la vigencia del link.

### 9.5 Tarjetas de respuesta

| Situación | Qué muestra la vista del cliente |
| :--- | :--- |
| Aprobado con WhatsApp | Tarjeta verde `APROBADO · Opción X`, fecha y botón “Contactar al taller por WhatsApp” |
| Aprobado sin WhatsApp | Código `APROBADA-{VARIANTE}-{LINKID}` + “Copiar código de aprobación” + instrucción de contacto |
| Aprobado legacy | Misma tarjeta + “Aprobación registrada previamente” |
| Rechazado | Tarjeta roja `RECHAZADO`, fecha, motivo, canal de la observación y estado del email; si el email falló y hay WhatsApp, botón “Avisar por WhatsApp” |
| Observación sola | Tarjeta azul `TU OBSERVACIÓN`, texto, fecha, canal y estado del email; si el email falló y hay WhatsApp, botón “Enviar por WhatsApp” |
| Sin respuesta | Con una sola variante: “¡Aprobar este diseño!” y “Rechazar diseño”; con varias: “¡Aprobar Opción Seleccionada!”. Formulario de rechazo con motivo y canal |
| Link vencido | `ExpiredNotice`: “Esta propuesta finalizó su vigencia”, marca del taller y CTA de WhatsApp si hay número |

### 9.6 Errores en la vista del cliente

| Código | Mensaje / comportamiento |
| :--- | :--- |
| `410 LINK_EXPIRED` | Reemplaza el formulario por “Esta propuesta ya no está vigente — pedile al taller un enlace nuevo.” |
| `404 NOT_FOUND` | “Esta propuesta ya no existe — pedile al taller un enlace nuevo.” |
| `409 DECISION_TAKEN` | “Ya registramos tu decisión en este enlace.” + muestra la decisión existente |
| `409 OBSERVATION_TAKEN` | “Ya registramos una observación en este enlace.” + muestra la observación existente |
| `400 WHATSAPP_UNAVAILABLE` | “El taller no tiene WhatsApp configurado. Probá por email.” |
| `400` genérico | “Revisá el texto de la observación (1 a 280 caracteres).” |
| `503` / red | Decisión: “No pudimos registrar la acción. Reintentá.”; observación: “No pudimos enviar la observación. Reintentá.”; sin conexión: “No pudimos conectar con el taller. Reintentá en un momento.” Se reintenta con backoff 0/800/2400 ms solo para 5xx/red |

### 9.7 Link vencido, eliminado o con error

| Caso | Página |
| :--- | :--- |
| Vencido | `ExpiredNotice` con marca del taller y CTA de WhatsApp; **no** muestra el diseño |
| Eliminado | `not-found`: “No encontramos esta propuesta”; sin CTA porque no se conoce el taller |
| ID inválido | Misma `not-found` |
| Error de DB | `UnavailableNotice`: “La propuesta no se puede leer ahora”; tono amable, sin detalle técnico |
| Payload sin variantes | “Esta propuesta no está disponible” + CTA de WhatsApp si hay número |
| Todos los assets fallan | Al terminar la carga, si ningún asset de variante quedó sano: “Esta propuesta no está disponible” + CTA de WhatsApp; sin diseño ni formularios |
| Asset faltante con varias variantes | Esa variante aparece “(no disponible)” y no se puede seleccionar; las demás siguen operando |

---

## 10. Contratos API

### 10.1 `POST /api/links` — publicar

**Auth:** sesión por cookies.

| Caso | Status | Body |
| :--- | :---: | :--- |
| Sin sesión | 401 | `{ error: 'AUTH_REQUIRED' }` |
| FREE | 402 | `{ error: 'PAYWALL_REQUIRED', capability: 'links.generate' }` |
| `projectId` inválido | 400 | `{ error: 'BAD_REQUEST', reason: 'project_id' }` |
| Variantes ≠ 1 | 400 | `{ error: 'BAD_REQUEST', reason: 'variants', detail: 'single_variant' }` |
| `variantId` inválido | 400 | `{ error: 'BAD_REQUEST', reason: 'variant_id' }` |
| Variante no publicable (label/escala) | 400 | `{ error: 'BAD_REQUEST', reason: 'variants' }` |
| Textura faltante o >300 KB | 400 | `{ error: 'BAD_REQUEST', reason: 'texture', maxBytes }` |
| Original >10 MB | 400 | `{ error: 'BAD_REQUEST', reason: 'original', maxBytes }` |
| Proyecto ajeno/inexistente | 404 | `{ error: 'PROJECT_NOT_FOUND' }` |
| Proyecto archivado | 409 | `{ error: 'PROJECT_ARCHIVED' }` |
| Error contando activos | 503 | `{ error: 'LINKS_UNAVAILABLE' }` |
| 15 activos | 409 | `{ error: 'ACTIVE_LINKS_LIMIT', limit: 15, activeCount: 15 }` |
| Falla la subida de textura | 503 | `{ error: 'STORAGE_UNAVAILABLE' }` |
| Se agotan los `linkId` disponibles | 503 | `{ error: 'LINK_ID_EXHAUSTED' }` |
| Falla el insert del link | 503 | `{ error: 'LINK_UNAVAILABLE' }` |
| Éxito | 200 | `{ ok, linkId, version, expiresAt, url, message, whatsappHref, activeCount, activeLimit }` |

### 10.2 `GET /api/links?projectId=…` — versiones del proyecto

**Auth:** sesión por cookies. **Máximo:** 100 versiones, `created_at DESC`.

| Caso | Status | Body |
| :--- | :---: | :--- |
| Sin sesión | 401 | `{ error: 'AUTH_REQUIRED' }` |
| `projectId` inválido | 400 | `{ error: 'BAD_REQUEST', reason: 'project_id' }` |
| Proyecto ajeno/inexistente | 404 | `{ error: 'PROJECT_NOT_FOUND' }` |
| Falla la lectura de `links` | 503 | `{ error: 'LINKS_UNAVAILABLE' }` |
| Falla `link_approvals` o `link_responses` | 200 | Fail-soft: se listan las versiones sin esos agregados |

Un proyecto archivado **sí** lista sus versiones: el modal conserva el historial. `activeCount` es `null` si el conteo falla; no bloquea el GET.

Devuelve `activeCount` (o `null` si no se pudo contar), `activeLimit: 15` y `versions[]` con:

`linkId`, `version`, `createdAt`, `expiresAt`, `approvalsCount`, `lastApprovedVariant`, `lastApprovedAt`, `decision`, `decisionVariantId`, `decidedAt`, `decisionChannel`, `decisionEmailSentAt`, `decisionEmailError`, `observation`, `observedAt`, `observationChannel`, `observationEmailSentAt`, `observationEmailError`.

Los agregados de aprobaciones se leen hasta 1000 filas; con más, `approvalsCount` puede quedar truncado.

### 10.3 `DELETE /api/links/[linkId]` — eliminar

| Caso | Status | Body |
| :--- | :---: | :--- |
| Sin sesión | 401 | `{ error: 'AUTH_REQUIRED' }` |
| `linkId` inválido | 400 | `{ error: 'BAD_REQUEST', reason: 'link_id' }` |
| No existe / no es del dueño | 404 | `{ error: 'NOT_FOUND' }` |
| Error de DB | 503 | `{ error: 'LINK_UNAVAILABLE' }` |
| Éxito | 200 | `{ ok: true, linkId, deletedAt }` |

Efectos: borra la fila, `link_responses` y `link_approvals` por cascada; intenta borrar `link-assets/{linkId}` (best-effort); **no** borra el original del proyecto.

### 10.4 `POST /api/links/[linkId]/decision` — decidir

**Auth:** pública, sin sesión. **Body:** `{ decision: 'approved' | 'rejected', variantId, observation?, channel? }`.

Orden de validación en la ruta: `linkId` → `decision` → `variantId` → observación (solo rechazo, normalizada) → canal → reglas aprobar/rechazar → RPC. La RPC vuelve a validar y es la última palabra.

| Caso | Status | Body |
| :--- | :---: | :--- |
| `linkId` inválido | 400 | `{ error: 'BAD_REQUEST', reason: 'link_id' }` |
| `decision` inválida | 400 | `{ error: 'BAD_REQUEST', reason: 'decision' }` |
| `variantId` inválido | 400 | `{ error: 'BAD_REQUEST', reason: 'variant_id' }` |
| Aprobación con observación | 400 | `{ error: 'BAD_REQUEST', reason: 'observation_not_allowed' }` |
| Aprobación con canal | 400 | `{ error: 'BAD_REQUEST', reason: 'channel' }` |
| Canal inválido | 400 | `{ error: 'BAD_REQUEST', reason: 'channel' }` |
| Observación inválida | 400 | `{ error: 'BAD_REQUEST', reason: 'observation' }` |
| Rechazo sin canal | 400 | `{ error: 'BAD_REQUEST', reason: 'channel' }` |
| Rechazo sin motivo | 400 | `{ error: 'BAD_REQUEST', reason: 'observation_required' }` |
| WhatsApp no configurado | 400 | `{ error: 'WHATSAPP_UNAVAILABLE' }` |
| Link inexistente | 404 | `{ error: 'NOT_FOUND' }` |
| Link vencido | 410 | `{ error: 'LINK_EXPIRED' }` |
| Ya decidido | 409 | `{ error: 'DECISION_TAKEN', decision, decisionVariantId, decidedAt, legacy? }` |
| Mismo rechazo, email falló y se elige WhatsApp | 200 | `{ ok, already: true, decisionChannel: 'whatsapp', whatsappHref, … }`; cambia el canal del aviso y limpia el error |
| Observación ya tomada | 409 | `{ error: 'OBSERVATION_TAKEN', observation, observedAt, observationChannel }` |
| Falla la lectura del link | 503 | `{ error: 'LINK_UNAVAILABLE' }` |
| Falla la RPC o vuelve vacía | 503 | `{ error: 'UNAVAILABLE' }` |
| Éxito | 200 | `{ ok, decision, decisionVariantId, decidedAt, decisionChannel, observation, observedAt, observationChannel, already?, emailSent?, emailError?, whatsappHref? }` |

### 10.5 `POST /api/links/[linkId]/observations` — observar

**Auth:** pública, sin sesión. **Body:** `{ message, channel }`.

Orden de validación en la ruta: `linkId` → mensaje normalizado (1..280) → canal → RPC.

| Caso | Status | Body |
| :--- | :---: | :--- |
| `linkId` inválido | 400 | `{ error: 'BAD_REQUEST', reason: 'link_id' }` |
| Mensaje vacío / >280 | 400 | `{ error: 'BAD_REQUEST', reason: 'observation' }` |
| Canal inválido | 400 | `{ error: 'BAD_REQUEST', reason: 'channel' }` |
| WhatsApp no configurado | 400 | `{ error: 'WHATSAPP_UNAVAILABLE' }` |
| Link inexistente | 404 | `{ error: 'NOT_FOUND' }` |
| Link vencido | 410 | `{ error: 'LINK_EXPIRED' }` |
| Observación ya tomada | 409 | `{ error: 'OBSERVATION_TAKEN', observation, observedAt, observationChannel }` |
| Mismo texto, email falló y se elige WhatsApp | 200 | `{ ok, already: true, observationChannel: 'whatsapp', whatsappHref, … }`; cambia el canal y limpia el error de email |
| Falla la lectura del link | 503 | `{ error: 'LINK_UNAVAILABLE' }` |
| Falla la RPC o vuelve vacía | 503 | `{ error: 'UNAVAILABLE' }` |
| Éxito | 200 | `{ ok, decision, decisionVariantId, decidedAt, decisionChannel, observation, observedAt, observationChannel, already?, emailSent?, emailError?, whatsappHref? }` |

### 10.6 `POST /api/links/[linkId]/approvals` — alias legacy

Alias transaccional de aprobación para clientes viejos. **Body:** `{ variantId }`. Internamente llama a `link_register_decision('approved')`.

| Caso | Status | Body |
| :--- | :---: | :--- |
| `linkId` inválido | 400 | `{ error: 'BAD_REQUEST', reason: 'link_id' }` |
| `variantId` inválido | 400 | `{ error: 'BAD_REQUEST', reason: 'variant_id' }` |
| Link inexistente | 404 | `{ error: 'NOT_FOUND' }` |
| Link vencido | 410 | `{ error: 'LINK_EXPIRED' }` |
| Ya decidido | 409 | `{ error: 'DECISION_TAKEN', … }` |
| Falla la RPC | 503 | `{ error: 'APPROVAL_UNAVAILABLE' }` |
| Primera aprobación | 201 | `{ ok, linkId, variantId, approvedAt }` |
| Reintento idéntico | 200 | `{ ok, linkId, variantId, approvedAt, already: true }` |

Mantiene el contrato legacy `APPROVAL_UNAVAILABLE` para 503.

---

## 11. Retención: cálculo, limpieza y efectos

### 11.1 Cálculo

```text
// lib/links/retention.ts
stateDeadline =
  aprobado   → (max(lastApprovedAt, decidedAt) || expiresAt) + 15d
  rechazado  → (decidedAt || lastApprovedAt || expiresAt) + 7d
  pendiente  → expiresAt + 7d

backupDeadline(link) = min(stateDeadline, createdAt + 15d)
backupDeadline(proyecto) = max(backupDeadline de cada link)
```

- **Aprobado y tope global:** con `createdAt` válido, el deadline efectivo de un aprobado es `createdAt + 15d`, porque la aprobación siempre ocurre después de la creación y el `min` recorta el plazo.

Casos de fecha inválida:

- `createdAt` inválido/ausente ⇒ no se aplica el tope de 15 días.
- `expiresAt` inválido ⇒ se usa 0; el link se considera vencido.
- `decidedAt` inválido ⇒ se usa el fallback correspondiente.

### 11.2 Qué se borra y qué se conserva

| Elemento | Al limpiar el respaldo |
| :--- | :--- |
| `projects.state` | Se pone `null` |
| `projects.editable_cleared_at` | Se setea la fecha |
| `projects.title` | **Se conserva** |
| Fila del proyecto | **Se conserva** |
| `designs/{userId}/{projectId}.{ext}` | Se borra (best-effort) |
| `links` | **Se conservan** |
| `link_responses` | **Se conservan** |
| `link_approvals` | **Se conservan** |
| `link-assets` | **Se conservan** |

### 11.3 Ejemplos

| Escenario | Creación | Vence link | Decisión | Deadline respaldo | Link público hasta |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Nuevo pendiente | 01/12 10:00 | 03/12 10:00 | — | 10/12 10:00 (9 días) | 03/12 10:00 |
| Nuevo aprobado | 01/12 10:00 | 03/12 10:00 | 01/12 15:00 | 16/12 10:00 (tope 15d) | 03/12 10:00 |
| Nuevo rechazado | 01/12 10:00 | 03/12 10:00 | 01/12 15:00 | 08/12 15:00 (7d) | 03/12 10:00 |
| Nuevo con observación | 01/12 10:00 | 03/12 10:00 | — | 10/12 10:00 (sin cambios) | 03/12 10:00 |
| Legacy pendiente | 20/11 10:00 | 20/12 10:00 | — | 05/12 10:00 (tope 15d) | 20/12 10:00 |
| Legacy aprobado | 20/11 10:00 | 20/12 10:00 | 25/11 10:00 | 05/12 10:00 (tope 15d) | 20/12 10:00 |
| Legacy rechazado | 20/11 10:00 | 20/12 10:00 | 25/11 10:00 | 02/12 10:00 (7d) | 20/12 10:00 |

> En el legacy, el respaldo se limpia **antes** que el link público. Es intencional: el tope de 15 días protege el respaldo editable, no acorta el enlace ya compartido.

### 11.4 Proyecto con varias versiones

- El respaldo es uno solo por proyecto.
- `backupUntil` = máximo de los deadlines de sus links.
- Si una versión aprobada tiene un plazo más largo, el proyecto entero se conserva hasta ese plazo.
- Si se elimina la versión que sostenía el plazo más largo, la próxima limpieza recalcula y puede archivar el proyecto antes.
- Si se eliminan **todas** las versiones, el proyecto queda sin links: la regla de retención no lo limpia (es un borrador).

---

## 12. Casos de borde

| Caso | Comportamiento |
| :--- | :--- |
| **Link legacy de 30 días** | El link público vive hasta su `expires_at` viejo; el respaldo se corta a los 15 días desde la creación. Copiar/Compartir se bloquea cuando la limpieza perezosa archiva el proyecto (al abrir `/enlaces` o `/editor`); si el proyecto aún no se limpió, el link sigue compartible hasta vencer. |
| **Aprobado + vencido** | Badge APROBADO; copiar/compartir bloqueados; abrir cliente muestra el aviso; abrir proyecto sigue disponible si hay respaldo; ficha disponible sin link activo si el proyecto no está archivado. |
| **Rechazado + vencido** | Igual que aprobado, con badge RECHAZADO. |
| **Proyecto archivado + link vivo** | El cliente sigue viendo el diseño y puede decidir/observar; el taller no puede copiar/compartir ni editar el diseño (sí el título); abrir proyecto muestra el cartel; el link sigue contando como activo si está pendiente. |
| **Proyecto archivado + link vencido** | El cliente ve el aviso; el taller puede ver el aviso del cliente, editar título y eliminar. No puede copiar/compartir ni editar el diseño. |
| **Eliminar el último link** | El proyecto queda con `state` y sin links; no se limpia por retención; se puede volver a publicar (versión 1). |
| **Eliminar un link con decisiones** | Se borran `link_responses` y `link_approvals` por cascada; el link público deja de existir (404). |
| **Observación después de aprobar** | Permitida una vez; no cambia la decisión ni la vigencia. |
| **Observación antes de rechazar** | El rechazo reutiliza esa observación como motivo; no se duplica. |
| **Rechazo sin motivo** | `400 observation_required`; no se escribe nada. |
| **Email del taller falla** | La fila queda guardada; se devuelve `emailSent: false` + `emailError`; la UI muestra el estado y ofrece WhatsApp si hay número. |
| **WhatsApp no configurado** | La UI oculta los botones de WhatsApp; si se fuerza el API, `400 WHATSAPP_UNAVAILABLE` y cero escrituras. |
| **Fecha inválida** | El link se trata como vencido (fail-closed) para copiar/compartir y para la vista pública. |
| **Link eliminado con la página abierta** | La próxima acción devuelve 404; la página puede seguir mostrando el diseño hasta recargar. |
| **Link vence con la página abierta** | La próxima acción devuelve 410; la UI muestra “Esta propuesta ya no está vigente”; al recargar aparece el aviso. |
| **Doble decisión desde dos pestañas** | La primera gana; la segunda recibe `409 DECISION_TAKEN` y muestra la decisión existente. |
| **Doble observación** | La primera gana; la segunda recibe `409 OBSERVATION_TAKEN` y muestra la existente. |
| **Falla la lectura de respuestas en la vista pública** | `link_responses` y `link_approvals` son fail-soft: el visor puede arrancar como “sin respuesta”. Al decidir, la RPC detecta la decisión existente y devuelve `409 DECISION_TAKEN`; la UI muestra la decisión real. |
| **Payload legacy sin aprobación** | La UI puede mostrar el CTA de aprobar, pero el server rechaza la decisión nueva (`variant_id`); la observación sí funciona. |
| **Asset de variante faltante** | Con varias variantes, la rota se marca “(no disponible)” y las demás siguen operando. Si es la única o fallan todas, al terminar la carga la página pasa a “Esta propuesta no está disponible” con CTA de WhatsApp, sin formularios. |
| **Más de 500 links** | «Mis enlaces» lista hasta 500; no hay paginación. El resto no aparece hasta eliminar algunos. Archivar un proyecto no los quita de la lista. |
| **Más de 100 versiones** | El modal del editor lista hasta 100 por proyecto; las más viejas no se muestran. La ficha también busca el link activo en esas 100: un link vivo más viejo no se adjunta. |
| **Más de 5000 aprobaciones legacy** | «Mis enlaces» lee hasta 5000 filas de `link_approvals`; con más, los conteos por link pueden quedar truncados. |
| **Más de 200 proyectos para limpiar** | La limpieza procesa hasta 200 por pasada, sin orden explícito; el resto se atiende en visitas siguientes a medida que los seleccionados se archivan. |
| **Título de proyecto archivado** | Se puede editar: es parte del registro histórico; la API no toca `state` ni links. |
| **Publicar en proyecto archivado** | Un `POST /api/links` directo con su `projectId` responde `409 PROJECT_ARCHIVED`. El editor abre el proyecto archivado en blanco con el aviso, sin cargar su estado ni ofrecer publicar sobre él. |
| **Publicar en FREE** | `402 PAYWALL_REQUIRED`; el server decide, no el cliente. |
| **Publicar en 15/15** | `409 ACTIVE_LINKS_LIMIT`; el modal deshabilita el botón antes de intentar. |
| **Link con ID en mayúsculas o URL pegada** | Se canonicaliza a minúsculas y se acepta si quedan 6 chars `[a-z0-9]`. |
| **Proyecto ajeno** | 404, sin revelar existencia. |

---

## 13. Inconsistencias conocidas (comportamiento actual)

Estas no son reglas de la spec: son detalles del código actual que conviene revisar si se quiere una experiencia 100% coherente.

1. **El aviso de vencimiento dice “48 horas” también para links legacy de 30 días.** `ExpiredNotice` usa un texto fijo de 48 h; un link viejo puede haber vivido 30 días.
2. **El mensaje de WhatsApp dice “El enlace estará vigente 48 horas” también para links legacy.** `whatsappShareText` es fijo.
3. **El modal del editor permite copiar un link vencido.** En «Mis enlaces» copiar/compartir se bloquean por `linkShareable`; en la lista de versiones del editor el botón de copiar no consulta el vencimiento.
4. **El modal del editor no muestra el respaldo editable.** Solo muestra la vigencia del link; el tope de 15 días se ve en «Mis enlaces».
5. **El tope de activos cuenta links pendientes de proyectos archivados.** Si un proyecto legacy se archiva a los 15 días pero su link sigue pendiente hasta los 30, ese link ocupa un cupo activo aunque el proyecto ya no se pueda editar.
6. **No hay rate limit propio en decisión/observación.** La protección es la unicidad por link y la validación de vigencia; no hay límite de intentos por IP.
7. **La ficha no se descarga desde «Mis enlaces».** Solo desde el editor; si el proyecto se archivó, su estado no se carga y no hay ficha de ese proyecto.
8. **El texto de “Respaldo editable del proyecto” es compartido por todas las filas del proyecto.** El plazo puede estar gobernado por otro link del mismo proyecto, no por la fila que se está mirando.
9. **Un payload legacy sin aprobación muestra el CTA de aprobar, pero el POST responde `400 variant_id`.** El visor sintetiza la variante `A`, pero `linkVariantExists` rechaza cualquier payload legacy; la UI traduce ese 400 como error genérico de observación (“Revisá el texto…”).

---

## 14. Pruebas y trazabilidad

### 14.1 Unitarios

| Archivo | Qué cubre |
| :--- | :--- |
| `tests/unit/links-retention.test.ts` | Tope de 15 días, deadlines por estado, proyecto, etiquetas |
| `tests/unit/links-management.test.ts` | Estados, prioridad, filtros, `linkExpired`, `linkShareable` |
| `tests/unit/links-core.test.ts` | Identidad, payload, TTL, share |
| `tests/unit/links-responses.test.ts` | 280 code points, normalización, decisión/observación, textos |
| `tests/unit/links-mail.test.ts` | Avisos de decisión/observación |
| `tests/unit/links-view.test.ts` | `buildPublicView`, legacy, variantes |
| `tests/unit/links-thermo.test.ts` | Productos termo en links |

### 14.2 QA de integración

- `tests/qa/link-responses.qa.test.ts` — 12 escenarios contra Supabase TEST (decisión, observación, emails capturados, vencido, borrado, legacy, seguridad).
- Resultado documentado en `docs/qa-posicion-14.md`.

### 14.3 Comandos

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
```

### 14.4 Migraciones relacionadas

| Migración | Rol |
| :--- | :--- |
| `0004_shareable_links.sql` | Tabla `links`, `link_approvals`, Storage, TTL original de 30 días |
| `0010_link_responses.sql` | `link_responses` + RPCs de decisión/observación |
| `0013_project_retention.sql` | `editable_cleared_at` y contrato de retención |
| `0014_link_titles.sql` | `links.title` (nombre propio de cada versión) + backfill |

> `0013` y `0014` se aplican **a mano** en el SQL Editor de Supabase (no hay `DATABASE_URL`).
>
> **Estado de despliegue de `0014`:** mientras no esté aplicada, el `SELECT` de «Mis enlaces» y del panel de versiones falla porque `links.title` no existe. Aplicarla antes de desplegar este código.
>
> **Estado de despliegue:** mientras `0013` no esté aplicada, las consultas a `projects.editable_cleared_at` fallan. Efectos observables: «Mis enlaces» muestra el banner de error y pierde títulos/archivado; el editor no encuentra el proyecto pedido (redirige a `proyecto=no-disponible`); la limpieza perezosa no corre. Publicar, decidir, observar y eliminar siguen operativos porque no leen esa columna.

---

## 15. Decisiones registradas

| Fecha | Decisión |
| :--- | :--- |
| 03-dic-2026 | Los links nuevos viven **48 h**; los legacy conservan su fecha (hasta 30 días). |
| 03-dic-2026 | El respaldo editable tiene **tope global de 15 días desde la creación**. |
| 03-dic-2026 | Aprobado: 15 días desde la aprobación, con tope global de 15 días desde la creación (en la práctica, creación + 15 días); rechazado/vencido: 7 días; pendiente: 48 h + 7 días. |
| 03-dic-2026 | Copiar/Compartir se bloquean si el link venció o el proyecto está archivado. |
| 03-dic-2026 | Copiar/Compartir **siguen habilitados** en aprobados/rechazados mientras el link esté vivo y el proyecto no esté archivado. |
| 03-dic-2026 | Abrir cliente y Abrir proyecto siguen disponibles; muestran avisos si corresponde. |
| 03-dic-2026 | El respaldo del proyecto es compartido por sus links y se limpia con el plazo más lejano. |
| 03-dic-2026 | Al limpiar el respaldo se conservan título, links, respuestas, aprobaciones y assets públicos. |
| 04-dic-2026 | Cada **enlace** tiene su propio nombre editable (independiente del proyecto y de las otras versiones); se define al publicar y se puede cambiar desde «Mis enlaces». |
| 04-dic-2026 | «Nuevo diseño» crea un **proyecto nuevo** (`/editor?nuevo=1`) en vez de reusar el último. |

---

## 16. Preguntas abiertas (para una próxima iteración)

1. ¿El aviso de vencimiento debe decir la vigencia real del link (48 h vs. 30 días legacy) en vez del texto fijo de 48 h?
2. ¿El botón Copiar del modal del editor debe bloquearse para links vencidos, igual que en «Mis enlaces»?
3. ¿El tope de 15 activos debe ignorar links de proyectos archivados?
4. ¿Hace falta un rate limit para decisión/observación públicas?
5. ¿La ficha técnica debería poder descargarse desde «Mis enlaces» para proyectos archivados?
6. ¿Los links legacy de 30 días deberían conservar el respaldo hasta su vencimiento, en vez del tope de 15 días?

---

*Fin de la spec.*
