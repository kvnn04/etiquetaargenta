# Cuenta, acceso y perfil

**Rutas:** `/auth`, `/auth/callback`, `/perfil`  
**Componentes:** `components/auth/auth-overlay.tsx`, `components/layout/app-header.tsx`, `components/profile/*`, `components/paywall/paywall-modal.tsx`, `components/session/plan-watcher.tsx`  
**Estado del código:** `main` @ `f8435ba` (04-dic-2026) · **Auditoría:** 05-dic-2026

---

## 1. Acceso (`/auth`)

### 1.1 Entrada y guardas

- `app/auth/page.tsx` valida la sesión en el servidor; si ya hay usuario, redirige a `/editor`.
- Acepta `?cuenta=eliminada` y `?cuenta=inhabilitada` y muestra un banner neutro.
- El middleware refuerza: visitante en `/editor`, `/perfil` o `/enlaces` → `/auth`; usuario logueado en `/auth` → `/editor`.
- El callback PKCE (`/auth/callback`) intercambia el código y redirige a `/editor`; si falla, vuelve a `/auth?error=oauth`.

### 1.2 Composición

Layout de dos columnas desde `lg`:

| Zona | Contenido |
| --- | --- |
| Izquierda (valor) | Fondo con radial dorado, logo “M”, titular serif y propuesta de valor |
| Derecha (formulario) | Columna de 520 px con la tarjeta de acceso |
| Mobile | Se oculta el panel de valor y aparece una tarjeta compacta con la marca |

El formulario es el único foco de la derecha. No hay header de app.

### 1.3 Modos y métodos

Tres modos: `signin`, `signup` y `recover`.

| Método | Campos | Comportamiento |
| --- | --- | --- |
| Google OAuth | — | Redirige al proveedor; usa una “G” dibujada, no el logo oficial |
| Email + contraseña | Email, contraseña | Login o registro según el modo |
| Recuperación | Email | Envía el correo de restablecimiento |

No hay magic link ni OTP. El registro pide solo email y contraseña; el nombre del taller lo deriva la base.

### 1.4 Validaciones y mensajes

- Email con regex simple.
- Contraseña mínima de 8 caracteres.
- Google: error genérico “Probá con tu email”.
- Registro: si Supabase responde “already”, cambia a login; si hay sesión, va al editor; si exige confirmación, deja aviso.
- Recuperación: mensaje neutro para no revelar si el email existe.
- Login: distingue credenciales inválidas, email no confirmado y error genérico.

**Hallazgo:** el error de contraseña corta se guarda en `passwordError` y solo pinta el borde rojo del input; el texto nunca se renderiza. El usuario ve un borde rojo sin explicación.

### 1.5 Estados de carga

`busy` y `googleBusy` deshabilitan ambos accesos y muestran un spinner. No hay overlay de página completa ni bloqueo de campos.

### 1.6 Redirecciones y recuperación

- El callback usa el origen canónico del sitio.
- El middleware borra el query al mandar a `/auth`, así que no se conserva la ruta original.
- El éxito siempre aterriza en `/editor`.
- **Recuperación incompleta:** `resetPasswordForEmail` apunta al callback y el callback manda al editor. No existe pantalla ni llamada para definir una contraseña nueva.
- **Error OAuth no visible:** el callback redirige a `?error=oauth`, pero `/auth` solo lee `cuenta`.

### 1.7 Bypass de desarrollo

Con `DEV_AUTH_BYPASS=1`:

- `/auth`, `/perfil` y `/enlaces` redirigen a `/editor`.
- El editor usa `userId="dev-local"` y un perfil PRO falso.
- No monta `PlanWatcher`.
- Persiste solo en `localStorage`.

No debe existir en producción.

### 1.8 Accesibilidad

- Inputs sin `<label>` asociada; se apoyan en placeholders.
- Sin `aria-invalid` ni `aria-describedby`.
- El error no tiene `role="alert"`.
- El pie menciona Términos y Privacidad sin enlaces.
- En mobile no hay `<h1>` visible: el único está en el panel oculto.
- Cambiar de modo conserva email y contraseña.
- Desde `recover`, el toggle inferior lleva a registro, no a login.

---

## 2. Header compartido

`components/layout/app-header.tsx` es el shell de Editor, Mis enlaces y Perfil.

### 2.1 Estructura

| Zona | Desktop | Mobile |
| --- | --- | --- |
| Marca | Logo firmado o iniciales + nombre del taller + “MOCAP 3D” | Logo + nombre |
| Destinos | Tabs Editor / Mis enlaces / Perfil, desde `md` | Barra inferior fija con tres tabs |
| Cuenta | Avatar con menú | Avatar compacto |
| Plan | Chip demo + “Pasar a PRO”, o aviso de gracia | Versión compacta |
| Comportamiento | Sticky, `h-16`, blur y borde inferior | Sticky arriba + barra inferior con safe area |

### 2.2 Estados de plan

| Plan | Qué muestra |
| --- | --- |
| Free | “Plan demo”; chip “Demo · 1 diseño usado / 1 diseño gratis” (oculto en `<sm`); CTA “Pasar a PRO · precio” si recibe `onUnlockRequest` |
| PRO | Sin chip ni CTA; menú con “Suscripción” |
| Gracia | Link ámbar “Actualizá tu pago · N días” a `/perfil#suscripcion` (oculto en `<sm`) |
| Pago pendiente | Etiqueta “Pago pendiente” en el menú |

### 2.3 Menú de cuenta

- Avatar o iniciales.
- Nombre y plan.
- Navegación a Perfil y Mis enlaces.
- “Suscripción” solo para `pro`/`pro_grace`.
- “Cerrar sesión” en rojo.
- Cierra al cambiar de ruta, click fuera o Escape.

No muestra email ni opciones de seguridad.

### 2.4 Hallazgos

- `/perfil` y `/enlaces` renderizan el header sin `priceText` ni `onUnlockRequest`: un usuario free no ve CTA PRO en esas pantallas.
- `demoUsed` por defecto es `false`: en Perfil y Mis enlaces el chip free siempre dice “1 diseño gratis”, aunque ya se haya usado.
- El menú `role="menu"` no implementa navegación con flechas ni `aria-controls`; el foco no se mueve al abrir.
- No hay skip link.
- El CTA del header repite hexadecimales del gradiente en lugar de usar tokens.

---

## 3. Perfil (`/perfil`)

### 3.1 Carga server-side

- Exige sesión; si `deleted_at` existe, va a `/api/auth/exit?motivo=inhabilitada`; si no hay fila, a `/editor`.
- Reconciliación del ciclo en modo `sync`; fuerza consulta a Mercado Pago al volver del checkout (`?pago=success|pending`).
- Lee suscripción y últimos 20 pagos con RLS del dueño.
- Resuelve URLs firmadas del logo por 1 hora.
- Deriva `emailVerified` desde `auth.users.email_confirmed_at`.

### 3.2 Orden de secciones

1. Encabezado “Tu cuenta / Perfil del taller”.
2. Indicador “Perfil configurado” (5 × 20 %).
3. Aviso legal no bloqueante si hay aceptación desactualizada.
4. Centro de Suscripción.
5. Logo del taller.
6. Nombre comercial.
7. WhatsApp.
8. Instagram.
9. Ubicación.
10. Email verificado.
11. “Tus derechos”.
12. Zona de peligro.
13. Footer legal compacto.

### 3.3 Campos y validaciones

| Campo | Reglas | Comportamiento |
| --- | --- | --- |
| Logo | PNG/JPG/SVG de entrada hasta 2 MB; se reencodea a WebP/PNG ≤512 px y ≤150 KB, thumb 144×144 | Drag & drop, reemplazar, quitar; el servidor revalida magia de bytes |
| Nombre comercial | `maxLength=60`, trim; vacío ⇒ `null` | Se usa en fichas y enlaces |
| WhatsApp | Prefijo de 10 opciones + dígitos; E.164 de 10–15 dígitos | Número inválido ⇒ aviso ámbar y guardado deshabilitado; aparece en la ficha |
| Instagram | Minúsculas sin `@`, `[a-z0-9._]{1,30}`, `maxLength=31` | En blur repone `@`; se usa en la ficha |
| Ubicación | `maxLength=80`, trim; vacío ⇒ `null` | “Solo visible para vos” |
| Email | Derivado de Auth | Solo lectura; no se puede cambiar ni reenviar verificación desde acá |

**Hallazgo de copy:** el panel promete “hasta 2 MB”, pero el error de encoding habla de “máximo 512 px y 150 KB”. Falta separar archivo de entrada y salida optimizada.

### 3.4 Guardado

Cada tarjeta actualiza `users` directo desde el cliente con RLS. Muestra “Guardado” durante 1,6 s y hace `router.refresh()`. No hay autosave ni botón global. Los errores de Supabase se muestran crudos.

### 3.5 Completitud

`lib/profile.ts` suma 20 % por logo, WhatsApp, nombre, Instagram y ubicación. El copy prioriza WhatsApp y luego logo, nombre, Instagram y ubicación. Se calcula con el estado vivo del formulario, así que puede llegar a 100 % con campos aún no guardados.

### 3.6 Email verificado

Solo se muestra el estado. El reenvío existe únicamente en el paso de verificación del paywall. El checkout exige `email_confirmed_at`.

### 3.7 Derechos y baja

La tarjeta enlaza:

- Arrepentimiento (10 días, reembolso del ciclo).
- Baja de servicio (acceso hasta fin del ciclo).
- Derechos de datos (5 días hábiles).
- Términos, Privacidad y Defensa del Consumidor.
- AAIP.
- Eliminar cuenta.

El horario de atención sale de `LEGAL_ENTITY.hours`.

---

## 4. Suscripción

### 4.1 Modelo de plan

| Estado de suscripción | Plan resultante | UI |
| --- | --- | --- |
| `inactiva` | `free` | “Sin suscripción” |
| `activa` | `pro` | Badge verde “Activa” |
| `gracia` vigente | `pro_grace` | Badge ámbar “En gracia” |
| `programada_cierre` antes de `period_end` | `pro` | Badge celeste “Cierre programado” |
| `revocada` | `free` | Badge y banner según motivo |

### 4.2 Contenido de la tarjeta

- **Free / sin suscripción:** badge gris, bloque de verificación y mensaje “Activá PRO desde el editor”. No hay botón de checkout en Perfil.
- **PRO activo:** precio congelado, próximo cobro, “Cancelar suscripción” y acceso al Portal de Mercado Pago.
- **Gracia:** banner “Te quedan N días de gracia” con “Actualizar tarjeta en Mercado Pago”; el header muestra el aviso.
- **Cierre programado:** banner con la fecha de vuelta a demo. El copy dice “podés reactivarlo cuando quieras desde acá”, pero no hay botón y el checkout rechaza suscripciones vivas.
- **Revocada:** banner por contracargo, reembolso o cierre genérico. El acceso PRO queda cortado; proyectos y enlaces se conservan.
- **Reembolso parcial:** banner ámbar; el plan sigue hasta fin de ciclo.
- **Gracia vencida:** mensaje “La ventana de gracia ya venció”.

### 4.3 Checkout y retorno

- El paywall hace `POST /api/billing/checkout`.
- El servidor valida sesión, email confirmado, credenciales de Mercado Pago, precio `pro_monthly_ars` positivo en ARS, suscripción viva y evidencia legal.
- Devuelve `initPoint` con retorno a `/perfil?pago=success`.
- En Perfil, `success` muestra banner verde solo si el plan ya es PRO; si el webhook no llegó, queda “Estamos verificando tu pago con Mercado Pago…”.
- `failure` y `pending` tienen banners propios.

### 4.4 Verificación manual

“Verifico de nuevo” llama a `/api/billing/refresh`:

- Cooldown de 20 s.
- Mapea 401, 409, 429, 503 y 502.
- Muestra “Todavía no vemos el pago”, “Mercado Pago no responde” o “Encontramos tu pago…”.
- Tras dos fallos ofrece soporte por email/WhatsApp.
- “Última verificación” muestra solo fecha, no hora.

### 4.5 Historial de pagos

Tabla con fecha, monto, estado y constancia:

- Estados: aprobado, rechazado, reembolsado, reembolso parcial, contracargo.
- Muestra monto devuelto.
- PDF `/api/billing/receipt/{id}` salvo rechazados.
- Link a Mercado Pago si existe `receipt_url`.
- Sin paginación: el servidor trae hasta 20.
- Vacío con copy explicativo.

### 4.6 Cancelación

Confirmación inline dentro de un diálogo `role="dialog"` con `aria-labelledby`:

- Cancela el débito, no reembolsa y mantiene PRO hasta `period_end`.
- Durante gracia, hasta el fin de la ventana.
- Errores 401, 409 (`SIN_PREAPPROVAL`, `TITULARIDAD_NO_VALIDADA`, `SIN_SUSCRIPCION`), 502 y 503 con mensajes honestos.
- Éxito con fecha o warning `LOCAL_SYNC_PENDING` y botón “Actualizar estado”.
- La API ignora cualquier `preapproval_id` del cliente.
- `useDialogFocus` mueve el foco al primer control, encierra Tab/Shift+Tab, cierra con Escape y restaura el foco al cerrar.

**Hallazgo:** no usa `role="alertdialog"` pese a ser una confirmación destructiva; el foco y el teclado sí quedan contenidos.

### 4.7 Reactivación y reembolsos

- “Reactivar PRO” solo aparece en `revocada` con motivo reembolso/cierre y navega a `/editor?paywall=1`.
- El checkout permite reactivar desde `inactiva` o `revocada` y cancela el preapproval viejo.
- La baja estándar no reembolsa.
- El reembolso total vive en el Botón de Arrepentimiento público: 10 días corridos, 100 % del último pago.

### 4.8 PlanWatcher

En Perfil y Editor escucha `UPDATE` de `public.users` y hace `router.refresh()`. Depende de Realtime; no hay polling de respaldo.

---

## 5. Eliminación de cuenta

### 5.1 Flujo

1. Se abre desde la Zona de peligro o desde “Eliminar mi cuenta” en derechos.
2. Paso 1: lista de consecuencias y palabra `ELIMINAR` para habilitar “Continuar”.
3. Paso 2: “Última confirmación”, “Eliminar definitivamente” y estado “Eliminando…”.
4. El cliente espera 400 ms y va a `/auth?cuenta=eliminada`.

### 5.2 Consecuencias declaradas

- Borrado inmediato de proyectos y diseños.
- Cuenta inhabilitada.
- Datos purgados a 30 días.
- Restauración por soporte dentro de esos 30 días desde el mismo email.

### 5.3 Implementación real

- `POST /api/profile/delete` marca `users.deleted_at`.
- Borra links y proyectos.
- Limpia Storage best-effort (`link-assets`, `designs`, `branding`).
- Cierra sesión.
- La restauración solo limpia `deleted_at`; **proyectos y diseños no se recuperan**.
- La purga final es un proceso ops manual/pg_cron, no una tarea automática de la app.

### 5.4 Hallazgos

- El componente está montado siempre y al cerrar no resetea `keyword` ni `confirmed`. Reabrir puede conservar “ELIMINAR” y saltar directo a la confirmación final.
- El redirect server-side usa `motivo=inhabilitada`, pero `/api/auth/exit` solo traduce `cuenta-eliminada`; el usuario que vuelve recibe el banner genérico, no el de los 30 días.
- No hay confirmación por email.
- La UI sugiere restauración de la cuenta, pero el contenido se borra de inmediato.

---

## 6. Paywall

### 6.1 Cuándo se abre

- CTA PRO del header del editor.
- Acciones bloqueadas: “Descargar foto HD”, “Generar ficha técnica”, “Compartir con tu cliente”.
- La ficha se abre para ambos planes; el paywall aparece ante el 402 del servidor.
- `?paywall=1` en el editor, usado por “Reactivar PRO” y preservado si el proyecto no está disponible.

### 6.2 Contenido

- Etiqueta “Plan PRO”.
- Título display “Llevá las ventas de tu taller al siguiente nivel”.
- Cuatro beneficios: “Sin marca de agua en tus renders”, “Enlaces ilimitados para WhatsApp”, “Fichas en HD (PNG / PDF)” y “Tu logo en la cabecera de la ficha”.
- Precio dinámico desde `/api/config/pricing`, mostrado como “$ / mes · ARS”.
- CTA “Pagar con Mercado Pago”, deshabilitado sin precio o sin aceptación legal.
- Checkbox legal explícito, nunca premarcado, con enlaces a Términos y Privacidad.
- Letra chica: suscripción mensual automática, impuestos incluidos, arrepentimiento de 10 días, baja sin login y posibilidad de pagar con otra cuenta de Mercado Pago.

### 6.3 Estados

`starting`, `redirecting`, `email`, `already_active`, `error`.

- El paso email permite reenviar y “Ya lo confirmé”.
- “Ya activo” refresca el estado.
- El error usa `role="alert"`.
- Los cambios de fase no tienen `aria-live`.

### 6.4 Cierre y responsive

- Cierra con X, click en backdrop y Escape.
- Al cerrar resetea fase, error, reenvío y aceptación.
- No hay botón “Cancelar” explícito.
- `max-w-md p-6` sin `max-h` ni `overflow-y-auto`: en pantallas bajas el CTA inferior puede quedar inaccesible porque el scroll del body está bloqueado.

### 6.5 Accesibilidad

- `role="dialog"`, `aria-modal`, `aria-labelledby`.
- Foco atrapado y retorno de foco.
- Cierre pequeño (por debajo del objetivo táctil recomendado).
- Textos de 11 px y `stone-500` en la letra chica.

---

## 7. Responsive y accesibilidad

- Header sticky de 64 px; tabs desde `md`; barra inferior hasta `md`.
- Perfil `max-w-3xl`, `px-4 py-8 pb-28`; WhatsApp pasa de columna a fila en `sm`; derechos en 1→3 columnas.
- Tabla de pagos con scroll horizontal.
- Auth divide en `lg`; el formulario ocupa 520 px.
- Paywall y DangerConfirm `max-w-md`.
- Foco visible global; trampa de foco en Paywall y DangerConfirm.
- Formularios de Auth y Perfil sin labels asociadas ni `aria-describedby`.
- Botones `sm` de 36 px, por debajo del objetivo táctil de 44 px.
- `prefers-reduced-motion` global.

---

## 8. Hallazgos priorizados (estado actual)

1. Recuperación de contraseña incompleta: no hay pantalla para definir la nueva contraseña.
2. Paywall puede cortarse en mobile por falta de scroll interno.
3. DangerConfirm conserva el estado al cerrar y puede saltar la primera confirmación.
4. “Cierre programado” promete reactivación desde la tarjeta, pero no hay CTA y el checkout bloquea suscripciones vivas.
5. El usuario free no tiene CTA PRO en Perfil ni en Mis enlaces, y el chip “1 diseño gratis” puede ser incorrecto en ambas.
6. El error de OAuth no se muestra.
7. El error de contraseña corta no se muestra.
8. No hay sección “Cuenta y seguridad” para email, contraseña o reenvío de verificación.
9. El mensaje de eliminación no coincide con lo que realmente se borra.
10. El banner de cuenta eliminada se pierde al volver a entrar.
11. Límite del logo poco claro (2 MB de entrada vs 512 px/150 KB de salida).
12. Header de cuenta sin email, sin navegación por flechas y sin skip link.
13. “Última verificación” sin hora y cooldown sin explicación.
14. Colores hardcodeados en Button y CTA del header que duplican tokens.
15. Card de suscripción con alta densidad de bordes, badges y microcopys.
16. Formularios sin labels visibles/asociadas y CTA pequeños en acciones destructivas.
17. El paywall promete “Enlaces ilimitados para WhatsApp”, pero el sistema limita a 15 enlaces activos a la vez.

---

## 9. Archivos de referencia

| Función | Archivo |
| --- | --- |
| Página de acceso | `app/auth/page.tsx` |
| Formulario de acceso | `components/auth/auth-overlay.tsx` |
| Callback | `app/auth/callback/route.ts` |
| Header | `components/layout/app-header.tsx` |
| Perfil server | `app/perfil/page.tsx` |
| Perfil cliente | `components/profile/profile-panel.tsx` |
| Suscripción | `components/profile/subscription-card.tsx` |
| Eliminación | `components/profile/danger-confirm.tsx`, `app/api/profile/delete/route.ts` |
| Paywall | `components/paywall/paywall-modal.tsx` |
| Plan en vivo | `components/session/plan-watcher.tsx` |
| Permisos | `lib/permissions.ts` |
| Precios y ciclo | `lib/payments/core.ts` |
