# Spec — Ciclo de vida y estados de los enlaces

**Versión:** 1.1 · **Fecha:** 09-dic-2026

**Ámbito:** comportamiento implementado en `main` (commit `011afdc`, actualización 09-dic-2026)

**Tipo:** spec técnica + operativa. Describe lo que el código hace hoy; no propone cambios.

**Fuentes de verdad:** `lib/links/*` (incl. `lib/links/cleanup.ts`), `lib/projects/cleanup.ts`, `app/api/links/*`, `app/enlaces/page.tsx`, `components/links/*`, `components/editor/editor-shell.tsx`, migraciones `0004`, `0010`, `0013`, `0014`, `0016`, `0017` y `0018`.

> **Actualización 09-dic-2026 — flujo simplificado.** El cliente solo puede
> **aprobar** o **comentar**; rechazar quedó como compatibilidad legacy y no se
> ofrece en la UI. El badge de un aprobado es **APROBADO** (sin «Opción X»). Un
> link que vence **sin aprobación** se borra (fila + assets) en la limpieza
> perezosa al abrir «Mis enlaces» o el editor: no queda fila VENCIDA ni aviso de
> vencimiento en el panel. Los aprobados se conservan como historial. El respaldo
> editable se ancla en `projects.backup_until` para sobrevivir al borrado del
> último link y se ofrece **«Abrir proyecto en el editor»**. Las menciones a
> rechazo/vencido en las tablas siguientes describen compatibilidad legacy o la
> vista pública antes de que la limpieza borre el link.

---

## 0. Resumen en 60 segundos

Un enlace tiene **dos relojes distintos** y no hay que mezclarlos:

1. **Enlace público** (`/v/{taller}/hecho-para-vos/{linkId}`; el formato viejo `/v/{linkId}` redirige): es lo que ve el cliente. Los enlaces nuevos viven **48 h** desde la publicación. Los enlaces publicados antes del cambio de TTL conservan su fecha vieja (hasta **30 días**). Al vencer, el cliente ve una página amable de “propuesta finalizada”; el diseño ya no se muestra.
2. **Respaldo editable del proyecto**: es la copia privada que permite abrir el proyecto en el editor, seguir editándolo y descargar la Ficha Técnica. Tiene un **tope global de 15 días desde la creación de cada enlace**. Dentro de ese tope: aprobado = 15 días desde la aprobación (en la práctica, el tope global lo recorta a creación + 15 días); pendiente/con observación = 7 días desde el vencimiento. Al limpiarse el respaldo **no se borra el enlace público**: el link sigue visible hasta su propia fecha de vencimiento.
3. **Link vencido sin aprobación**: se **borra** (fila + assets) en la limpieza perezosa al abrir «Mis enlaces» o el editor. No queda fila VENCIDA ni aviso en el panel. Los links **aprobados** que vencen se conservan como historial con badge **APROBADO**.

Además:

- La **decisión del cliente es aprobar o comentar**, única e inmutable por link. El rechazo existe solo en el backend legacy.
- La **observación/comentario es única**: 1 a 300 code points, se puede enviar sola o antes de aprobar.
- **Copiar/Compartir** solo se habilitan si el link está vivo **y** el proyecto no está archivado. Un link aprobado vivo se puede seguir compartiendo.
- **Abrir vista del cliente** solo se muestra mientras el link está vigente. **Abrir proyecto** sobrevive al borrado del link hasta el deadline del respaldo; si el proyecto se archivó, el editor muestra el aviso correspondiente.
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
| **Decisión** | `approved` o `rejected` (legacy); una sola vez por link. La UI nueva solo ofrece aprobar o comentar. |
| **Observación / comentario** | Texto de 1 a 300 code points, único por link. En el rechazo legacy es el motivo. |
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
| 1 | **RECHAZADO** (solo legacy) | `decision = rejected` |
| 2 | **APROBADO** | `decision = approved` o aprobación legacy |
| 3 | **VENCIDO** (solo lectura legacy) | sin decisión y `now >= expires_at` |
| 4 | **POR VENCER** | sin decisión y faltan ≤6 h |
| 5 | **VIGENTE** | sin decisión y faltan >6 h |

Consecuencia importante: un link aprobado que ya venció **sigue mostrando APROBADO**, no VENCIDO. Un link vencido **sin aprobación** no se lista: la limpieza perezosa lo borra y, como fallback, la página lo oculta aunque la limpieza falle.

### 5.2 Tabla de estados

| Estado | Cómo se determina | Badge | Vista del cliente | Respaldo editable |
| :--- | :--- | :--- | :--- | :--- |
| **Vigente** | Sin decisión, faltan >6 h | `VIGENTE` | Diseño + formularios de decisión/observación | Pendiente: `expires + 7d`, con tope de 15d |
| **Por vencer** | Sin decisión, faltan ≤6 h | `POR VENCER` | Diseño + banner “Vence en X h” + formularios | Igual que vigente |
| **Vencido sin aprobación** | Sin decisión, `now >= expires` | No se lista: la limpieza borra fila + assets | Aviso de propuesta finalizada si se abre antes de la limpieza; sin diseño | `expires + 7d` mientras exista; al borrarse el link se conserva `projects.backup_until` |
| **Aprobado** | `approved` o aprobación legacy | `APROBADO` (sin variante) | Diseño + confirmación “Aprobado”; sin formulario de decisión | `creación + 15d` (el tope recorta la aprobación + 15d) |
| **Rechazado** (solo legacy) | `rejected` | `RECHAZADO` | Diseño + confirmación “Rechazado”; sin formulario de decisión | `rechazo + 7d`, con tope de 15d; al vencer se borra por no estar aprobado |
| **Con observación** | `observation` no nula (ortogonal) | No cambia el badge; chip `CON OBSERVACIÓN` en el editor | Confirmación “Observación enviada” (no se repite si la decisión es rechazo); puede seguir sin decidir o ya decidido | No cambia el deadline |
| **Proyecto archivado** | `editable_cleared_at` no nulo | El badge del link, pero la fila avisa “Respaldo editable eliminado” | Si el link sigue vivo, el diseño se ve igual | No hay respaldo |
| **Link eliminado** | No existe la fila | No aparece en el panel | Página “No encontramos esta propuesta” | No aplica |
| **ID inválido** | `canonicalizeLinkId` devuelve `null` | No aparece | Misma página de “No encontramos” | No aplica |
| **Error de DB** | Falla la lectura del link | Banner si falla `links`, `projects` o `responses`; `link_approvals` es fail-soft | Página “La propuesta no se puede leer ahora” | No aplica |

### 5.3 “Con observación” no es un estado exclusivo

Una observación puede coexistir con:

- Vigente o por vencer.
- Aprobado (observación antes de aprobar).
- Rechazado legacy (la observación es el motivo).

En «Mis enlaces», el filtro **Con observación** muestra cualquier fila con `observation`, sin importar su estado. En el editor, el chip `CON OBSERVACIÓN` se suma al badge de estado.

### 5.4 Diagrama de transiciones

```mermaid
stateDiagram-v2
    [*] --> Vigente: publicar (48 h)
    Vigente --> PorVencer: faltan ≤ 6 h
    Vigente --> Aprobado: cliente aprueba
    PorVencer --> Aprobado: cliente aprueba
    Vigente --> ConObservacion: cliente comenta (sigue sin decidir)
    PorVencer --> ConObservacion: cliente comenta (sigue sin decidir)
    ConObservacion --> Aprobado: cliente aprueba después
    Vigente --> Eliminado: expires_at sin aprobación (limpieza)
    PorVencer --> Eliminado: expires_at sin aprobación (limpieza)
    ConObservacion --> Eliminado: expires_at sin aprobación (limpieza)
    Aprobado --> AprobadoVencido: expires_at (badge sigue APROBADO, historial)
    Vigente --> Eliminado: eliminar
    Aprobado --> Eliminado: eliminar
    AprobadoVencido --> Eliminado: eliminar
```

> El diagrama muestra el flujo actual. El **rechazo** solo existe como compatibilidad legacy: si un link legacy rechazado vence, la limpieza lo borra (no está aprobado). “Con observación” es una bandera, no un estado excluyente. El archivado del proyecto es otra dimensión.

### 5.5 Transiciones y efectos

| Desde | Evento | Hacia | Efectos |
| :--- | :--- | :--- | :--- |
| — | Publicar | Vigente | Crea fila `links`, congela payload, sube assets, `expires_at = now + 48 h` |
| Vigente / Por vencer | Cliente aprueba | Aprobado | Escribe `link_responses` + `link_approvals` legacy; no cambia `expires_at` |
| Vigente / Por vencer | Cliente comenta | Igual + observación | Escribe solo la observación; no cambia `expires_at`; puede aprobar después |
| Vigente / Por vencer / Con observación | Llega `expires_at` sin aprobación | Eliminado | La limpieza perezosa borra la fila + `link-assets`; antes de borrar persiste `projects.backup_until` |
| Aprobado | Llega `expires_at` | Aprobado vencido | El badge sigue siendo APROBADO; copiar/compartir se bloquea; queda como historial |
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
| Vencido sin aprobación | No se lista (se borra) | **No** | **No** | Proyecto sigue editable hasta `backup_until` | — | — | — | Sí, si hay cupo |
| Aprobado (vivo) | Sí | Sí | Sí | Sí | Sí | Sí | Sí | Sí, si hay cupo |
| Rechazado legacy (vivo) | Sí | Sí | Sí | Sí | Sí | Sí | Sí | Sí, si hay cupo |
| Aprobado (vencido) | No (historial) | **No** | **No** | Sí, si hay respaldo | Sí | Sí, si hay respaldo; sin link activo | Sí | Sí, si hay cupo |
| Proyecto archivado + link vivo | Sí, diseño | **No** | **No** | Sí, aviso de archivado | Sí | **No** (sin respaldo) | Sí | **No** sobre ese proyecto (`PROJECT_ARCHIVED`) |
| Proyecto archivado + link vencido | Sí, aviso | **No** | **No** | Sí, aviso de archivado | Sí | **No** (sin respaldo) | Sí | **No** sobre ese proyecto |
| Link eliminado | No, 404 | No | No | No | No | No | No | Depende del proyecto |

Notas:

- **Copiar/Compartir** usan `linkShareable`: link vivo **y** proyecto no archivado. No miran la decisión: un aprobado vivo se sigue compartiendo (decisión del titular, 03-dic-2026).
- **Abrir vista del cliente** solo se muestra mientras el link está vivo. Un link aprobado vencido es historial y no ofrece abrir el visor.
- **Abrir proyecto** sobrevive al borrado del link: si el proyecto conserva `state` y `backup_until` futuro, «Mis enlaces» muestra la sección **“Proyectos editables sin enlace activo”** con el botón **“Abrir proyecto en el editor”**.
- **Editar título** sigue disponible incluso con el proyecto archivado: el título es parte del registro histórico.
- **Ficha Técnica** solo se exporta desde el editor. Con el proyecto archivado no se carga su estado en el editor, así que no hay ficha de ese proyecto.
- **Publicar nueva versión** requiere plan PRO o `pro_grace`, proyecto con `state`, y menos de 15 links activos. En un proyecto archivado, un `POST /api/links` directo con su `projectId` responde `409 PROJECT_ARCHIVED`; desde el editor no hay `projectId` cargado para publicar sobre él.
- **Eliminar** siempre está disponible; no requiere que el link esté vivo.

### 6.2 Acciones del cliente

| Estado | Ver diseño | Aprobar / Comentar | WhatsApp |
| :--- | :---: | :---: | :---: |
| Vigente | Sí | Sí, aprobar o comentar | Sí, canal de comentario (si hay número) |
| Por vencer | Sí | Sí, aprobar o comentar | Sí, canal de comentario (si hay número) |
| Con observación (sin aprobar) | Sí | Sí, aprobar; el comentario es único | Sí, canal de comentario (si hay número) |
| Vencido | **No**, aviso si aún no se limpió | **No** (410) | Sí, CTA de contacto del aviso (si hay número) |
| Aprobado (vivo) | Sí | **No** (409); comentario ya no | No |
| Rechazado legacy (vivo) | Sí | **No** (409) | No |
| Proyecto archivado + link vivo | Sí | Sí, una vez | Sí, una vez | Sí, canal de rechazo/observación (si hay número) |
| Proyecto archivado + link vencido | **No**, aviso | **No** | **No** | Sí, CTA del aviso (si hay número) |
| Link eliminado | **No**, 404 | **No** | **No** | No |

---

## 7. Superficie «Mis enlaces» (`/enlaces`)

### 7.1 Carga

1. Requiere sesión; sin sesión redirige a `/auth`.
2. Ejecuta `cleanupExpiredLinks` (borra links vencidos sin aprobación y ancla `projects.backup_until`) y luego `cleanupExpiredProjectBackups` (fail-soft).
3. Lee hasta **500 links** del dueño, con service-role y filtro `user_id`.
4. Lee proyectos (`title`, `editable_cleared_at`), `backup_until`, aprobaciones legacy y `link_responses`.
5. Oculta como fallback cualquier link vencido sin aprobación que la limpieza no haya podido borrar.
6. Calcula `backupUntil` por proyecto como el máximo entre `backup_until` persistido y el deadline de sus links.
7. Pasa `rows` + `nowMs` al componente cliente para evitar saltos de hidratación, más los proyectos editables sin link activo.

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
| Aprobados | Badge `aprobado` (incluye aprobados vencidos) |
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
- `Creado … · Aprobado …` si está aprobado; `Creado … · Vence … (tiempo restante)` mientras espera respuesta. Un aprobado vencido no muestra aviso de vencimiento.
- Mensaje de respaldo editable o de proyecto archivado.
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
| Abrir link `/v/{taller}/hecho-para-vos/{linkId}` | `target="_blank"`; solo se muestra si el link sigue vigente |
| Copiar | Copia la URL canónica; deshabilitado si `!linkShareable` |
| Compartir WhatsApp | Abre `wa.me/?text=…` con el nombre propio del enlace; deshabilitado si `!linkShareable` |
| Abrir proyecto | `/editor?project={projectId}`; sigue disponible aunque el link se haya borrado; si está archivado, el editor muestra el aviso |
| Editar nombre del enlace | Inline, máximo 80 caracteres; `PATCH /api/links/{id}/title`; disponible incluso archivado |
| Eliminar | Confirmación “¿Eliminar /v/{taller}/hecho-para-vos/{id} y sus respuestas?”; luego `DELETE /api/links/{id}` |

`Copiar`/`Compartir` deshabilitados se ven en gris, con `aria-disabled` y un `title` que explica el motivo:

- Link ya no vigente: “El enlace ya no está disponible para compartir”.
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
- Sin ficha técnica ni acordeón: el cliente no ve medidas ni datos comerciales del producto.
- Formulario de decisión y observación.

### 9.3 Decisión

| Regla | Comportamiento |
| :--- | :--- |
| Cantidad | Una sola decisión por link |
| Inmutabilidad | Aprobar y luego rechazar (o viceversa) ⇒ `409 DECISION_TAKEN`; no se modifica nada |
| Variante | Debe existir en el payload congelado; si no ⇒ `400 variant_id` |
| Aprobación | No acepta observación ni canal; WhatsApp es solo CTA posterior |
| Rechazo (legacy) | Exige `channel` (`email` o `whatsapp`) y motivo de 1..300 code points |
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
| Longitud | 1..300 code points (no UTF-16) |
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

### 9.5 Confirmaciones de respuesta

| Situación | Qué muestra la vista del cliente |
| :--- | :--- |
| Aprobado | Confirmación “Aprobado”, sin fecha, canal, estado del email ni código |
| Aprobado legacy | La misma confirmación “Aprobado” |
| Rechazado | Confirmación “Rechazado”, sin motivo, fecha ni canal |
| Observación sola | Confirmación “Observación enviada”, sin texto, fecha ni canal |
| Sin respuesta | Con una sola variante: “Aprobar este diseño” y “Rechazar diseño”; con varias: “Aprobar la opción elegida”. Formulario de rechazo con motivo y canal |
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
  rechazado  → (decidedAt || lastApprovedAt || expiresAt) + 7d   // legacy
  pendiente  → expiresAt + 7d

backupDeadline(link) = min(stateDeadline, createdAt + 15d)
backupDeadline(proyecto) = max(backupDeadline de cada link, projects.backup_until)
```

- **Aprobado y tope global:** con `createdAt` válido, el deadline efectivo de un aprobado es `createdAt + 15d`, porque la aprobación siempre ocurre después de la creación y el `min` recorta el plazo.
- **Link vencido sin aprobación:** la limpieza perezosa persiste el deadline del proyecto en `projects.backup_until` **antes** de borrar la fila y sus assets, para que el respaldo editable sobreviva a la desaparición del último link.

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
| `links` | Los aprobados se conservan; los vencidos sin aprobación ya se borraron |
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
- Si se eliminan **todas** las versiones, el proyecto conserva su `backup_until` (si la limpieza llegó a anclarlo) y se puede abrir desde **“Proyectos editables sin enlace activo”** hasta ese deadline. Si se borró manualmente sin ancla, la retención no lo limpia (es un borrador).

---

## 12. Casos de borde

| Caso | Comportamiento |
| :--- | :--- |
| **Link legacy de 30 días** | El link público vive hasta su `expires_at` viejo; el respaldo se corta a los 15 días desde la creación. Copiar/Compartir se bloquea cuando la limpieza perezosa archiva el proyecto (al abrir `/enlaces` o `/editor`); si el proyecto aún no se limpió, el link sigue compartible hasta vencer. |
| **Aprobado + vencido** | Badge APROBADO; copiar/compartir bloqueados; queda como historial; abrir proyecto sigue disponible si hay respaldo; ficha disponible sin link activo si el proyecto no está archivado. |
| **Rechazado legacy + vencido** | Se borra en la limpieza perezosa: no estaba aprobado. Antes de borrar se ancla el respaldo del proyecto. |
| **Link vencido sin aprobación** | Se borra (fila + `link-assets`) al abrir «Mis enlaces» o el editor. Si la limpieza falla, la página igual lo oculta: nunca se muestra ni deja aviso de vencimiento. |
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
| `tests/unit/links-responses.test.ts` | 300 code points, normalización, decisión/comentario, textos |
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
| 09-dic-2026 | El cliente solo **aprueba o comenta**; rechazar queda como compatibilidad legacy. El badge de un aprobado es **APROBADO** sin variante. |
| 09-dic-2026 | Un link vencido **sin aprobación se borra** (fila + assets) en la limpieza perezosa; no queda aviso de vencimiento ni filtro Vencidos/Rechazados. |
| 09-dic-2026 | El respaldo editable se ancla en `projects.backup_until` antes de borrar el último link; «Mis enlaces» ofrece **«Abrir proyecto en el editor»** hasta ese deadline. |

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
