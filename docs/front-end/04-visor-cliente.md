# Visor del cliente

**Ruta:** `/v/[slug]/hecho-para-vos/[linkId]` (los links viejos `/v/[linkId]` redirigen)  
**Componentes:** `app/v/[slug]/hecho-para-vos/[linkId]/page.tsx`, `app/v/[slug]/page.tsx` (legacy), `app/v/[slug]/not-found.tsx`, `components/links/client-viewer.tsx`, `components/links/viewer-scene.tsx`  
**Estado del código:** `main` @ `f8435ba` (04-dic-2026) · **Auditoría:** 05-dic-2026

---

## 1. Entrada pública

El visor es público a propósito: **abrir, ver y responder no requiere sesión ni pago**. El enlace es la credencial. La página:

- Canoniza el `linkId`; si el formato es inválido, no existe.
- Lee una sola fila de `links` con service-role.
- Usa `noindex, nofollow` y título “Propuesta 3D · MOCAP 3D”.
- Es `force-dynamic` y `runtime = 'nodejs'`; la vigencia se evalúa en vivo.
- Nunca cachea el contenido.

### 1.1 Casos de disponibilidad

| Caso | Resultado |
| --- | --- |
| Id inválido o inexistente | `notFound()` con “No encontramos esta propuesta” |
| Error de base | “La propuesta no se puede leer ahora” |
| Vencido o fecha inválida | “Esta propuesta finalizó su vigencia” |
| Vigente | Visor completo |

### 1.2 Pantallas amables

**No encontrada (`not-found.tsx`)**

- Fondo `#0b0b0d`, tarjeta centrada.
- Iniciales “MO”.
- Título “No encontramos esta propuesta”.
- Texto: el enlace puede estar mal escrito o la propuesta fue quitada; pedile al taller el enlace correcto.
- Firma “MOCAP 3D · Mate Personalizado”.
- Sin CTA: un id inexistente no sabe de qué taller es.

**No disponible** (payload dañado o sin variantes sanas)

- Título “Esta propuesta no está disponible”.
- Texto: el taller puede enviar un enlace nuevo.
- Si el payload trae WhatsApp del taller, botón “Contactar al taller”.
- Un error de lectura de la base usa otra pantalla: “La propuesta no se puede leer ahora”, con la marca genérica “MOCAP 3D · MATE PERSONALIZADO” y sin CTA porque no se pudo cargar el taller.

**Vencida**

- Marca del taller o “MOCAP 3D · MATE PERSONALIZADO”.
- Título “Esta propuesta finalizó su vigencia”.
- Texto: las propuestas duran 48 horas; pedí un enlace actualizado.
- Si hay WhatsApp: “Contactar al taller por WhatsApp” con mensaje pre-armado.
- Si no hay WhatsApp: invitación a contactar al taller.
- El contenido **jamás** se muestra vencido.

---

## 2. Composición del visor vigente

### 2.1 Estructura general

`main` ocupa `h-screen` y no tiene scroll general. Se divide en tres franjas:

| Franja | Contenido |
| --- | --- |
| Header | Logo o iniciales, nombre del taller, “Vista previa oficial” |
| Escena | 3D a pantalla completa, con hint de arrastre y estado de carga |
| Panel inferior | `max-h-[38vh]` con scroll propio: variantes legacy, acordeón, decisión y observación |

El header es de vidrio oscuro: `bg-black/40`, `backdrop-blur`, borde inferior. No hay navegación de app ni logo de MOCAP: manda la marca del taller.

### 2.2 Franja de vigencia

Debajo del header:

- “Vigencia de la propuesta: hasta el dd/mm, hh:mm.”
- En las últimas 6 h: “Vence en X h” en ámbar.
- Si falta más: recuerda que los enlaces nuevos duran 48 h y que una observación no renueva la vigencia.

La etiqueta fija es determinista para SSR; las horas restantes se calculan en el cliente y se actualizan cada 60 s. Lo que no se reevalúa sola es la habilitación de la decisión: si el enlace vence con la página abierta, el bloque sigue disponible hasta que el cliente intenta una acción y recibe el aviso de que ya no está vigente.

### 2.3 Escena 3D

Reutiliza la misma librería del editor, pero parametrizada por el payload congelado. No hay:

- Guías técnicas.
- Medidas en la escena.
- Sliders ni herramientas de edición.
- Marca de agua.
- Riesgo de desborde visible.

**Comportamiento:**

- Giro automático tenue de 0.5 RPM.
- Se pausa al apoyar el dedo o arrastrar y se reanuda al soltar.
- La tabla y la caja bolsa no giran solas para facilitar la lectura del grabado.
- Cámara fijada una vez por el payload, con distancia calculada por silueta y margen.
- Crossfade de variante de 300 ms.
- Fondo `#0b0b0d`, entorno de estudio, luz hemisférica cálida, dos direccionales (cálida y fría) y point light.
- Piso circular invisible del mismo color del fondo, sin sombra de contacto.
- Hint “Arrastrá para girar 360°”, “Arrastrá para explorar la tabla” o “Arrastrá para explorar la caja” hasta la primera interacción.
- Chip “Cargando diseño…” mientras el canvas de la variante activa no está listo.

### 2.4 Variantes

Los enlaces nuevos publican **una sola variante**. Solo los links legacy con A/B/C muestran el selector de chips:

- Cada chip muestra el id y el label.
- El activo va en dorado.
- Un asset caído se muestra “(no disponible)” y se deshabilita.
- Si la variante activa falla, el visor intenta pasar automáticamente a una sana.
- El label es el congelado en el payload; nunca se inventa “Opción A” si el taller lo renombró.

### 2.5 Acordeón de ficha

Solo muestra información comercial, nunca escala, rotación, margen ni herramientas. Los campos cambian por familia:

| Familia | Filas |
| --- | --- |
| Mate | Modelo; Virola (mm) con metal y Ø externo/interno; Cuerpo |
| Mate térmico | Modelo; Medidas (alto y Ø de cuerpo); Material “Acero inoxidable · cuerpo pintado”; Acabado |
| Termo / vaso / botella | Modelo; Medidas (capacidad, alto y Ø de cuerpo); Material cuando aplica; Acabado |
| Caja | Modelo; Medidas W×D×H; Acabado (cartón · tinte) |
| Tabla | Modelo; Medidas; Superficie de grabado; Acabado (madera · quemado) |
| Caja bolsa | Modelo; Medidas; Modo (grabado/sticker · intensidad); Acabado (color de caja · manija) |

Cada fila es un `<details>` cerrado por defecto, con chevron que rota al abrir.

---

## 3. Decisión del cliente

### 3.1 Reglas

- **Una decisión inmutable por enlace:** aprobar o rechazar, no ambas.
- Aprobar no acepta observación ni canal en el mismo POST.
- Rechazar exige un canal (`email` o `whatsapp`) y un motivo de 1–280 code points, nuevo o el ya observado.
- La decisión se registra **antes** de abrir WhatsApp.
- Si el email falla, la fila ya quedó guardada: se informa que está en el panel del taller y, si hay WhatsApp, se ofrece avisar por ese canal.
- Los links legacy con `link_approvals` se muestran aprobados y no admiten una decisión nueva; la observación sigue disponible una vez.

### 3.2 Estado inicial

Dos acciones:

| Acción | Estilo | Comportamiento |
| --- | --- | --- |
| “Aprobar este diseño” / “Aprobar la opción elegida” | Primario, `min-h-11` | Deshabilitado hasta que haya variante y canvas listos |
| “Rechazar diseño” | Outline con borde rosa | Abre el formulario de rechazo |

### 3.3 Rechazo

Formulario inline:

- Si ya existe una observación, se muestra como motivo y no se pide texto nuevo.
- Si no existe, textarea “Contale al taller por qué rechazás el diseño…” con contador `N/280`.
- Botones:
  - “Rechazar y enviar por email” (outline).
  - “Rechazar y enviar por WhatsApp” (primario, solo si hay WhatsApp).
  - “Cancelar” (ghost).
- Si ya existe una observación, los botones cambian a “Rechazar y avisar por email/WhatsApp”.
- El botón se deshabilita si el texto supera 280.
- El foco va al textarea si la validación falla.

### 3.4 Aprobación

Tarjeta verde:

- “APROBADO · {label}”.
- Fecha y hora.
- “Aprobación registrada previamente” si es legacy.
- Si hay WhatsApp: “Contactar al taller por WhatsApp” con mensaje que nombra la opción aprobada.
- Si no hay WhatsApp: código `APROBADA-{VARIANTE}-{LINKID}` y “Copiar código de aprobación”, más una instrucción para contactar al taller.

### 3.5 Rechazo registrado

Tarjeta rosa:

- “RECHAZADO”.
- Fecha.
- Motivo en bloque de texto.
- “Observación: Email/WhatsApp” y estado del email.
- “Aviso de rechazo” si el canal de la decisión difiere del canal de la observación.
- Si el email falló y hay WhatsApp: “Avisar por WhatsApp”.

### 3.6 Observación sola

Puede enviarse antes o después de aprobar, mientras no haya rechazo.

- Botón “¿Querés dejar una observación?” con chevron.
- Textarea “Contale al taller qué te gustaría cambiar…” con contador `N/280`.
- “Enviar por email” (outline) y “Enviar por WhatsApp” (primario, si hay).
- Una sola observación por enlace; el mismo texto es idempotente.
- Si ya existe, se muestra en tarjeta sky con fecha, canal y estado del email.
- Si el email falló y hay WhatsApp: “Enviar por WhatsApp”.

### 3.7 Canales y estados del email

| Canal | Comportamiento |
| --- | --- |
| Email | Envía aviso al taller; si falta email o falla el envío, la fila queda guardada y se ofrece WhatsApp |
| WhatsApp | Guarda primero y luego abre `wa.me` con el texto pre-armado |

Etiquetas del email: “Email enviado”, “El email no salió” o “Email pendiente”. En WhatsApp no se agrega estado de email; el canal se muestra como “WhatsApp”.

### 3.8 Errores y reintentos

Los POST reintentan solo red o 5xx, con backoff `[0, 800, 2400]` ms. Los 4xx no se reintentan.

| Situación | Mensaje |
| --- | --- |
| 410 | “Esta propuesta ya no está vigente — pedile al taller un enlace nuevo.” |
| 404 | “Esta propuesta ya no existe — pedile al taller un enlace nuevo.” |
| 409 decisión tomada | “Ya registramos tu decisión en este enlace.” |
| 409 observación tomada | “Ya registramos una observación en este enlace.” |
| 400 WhatsApp no disponible | “El taller no tiene WhatsApp configurado. Probá por email.” |
| 400 observación | “Revisá el texto de la observación (1 a 280 caracteres).” |
| Red | “No pudimos conectar con el taller. Reintentá en un momento.” |
| Genérico de decisión | “No pudimos registrar la acción. Reintentá.” |
| Genérico de observación | “No pudimos enviar la observación. Reintentá.” |

---

## 4. Estados persistentes

| Estado | Qué ve el cliente |
| --- | --- |
| Sin decisión ni observación | Aprobar / Rechazar + observación opcional |
| Aprobado | Tarjeta verde con label, fecha y contacto/código |
| Rechazado | Tarjeta rosa con motivo, fecha, canal y estado del email |
| Aprobado + observación | Tarjeta verde + tarjeta sky con la observación |
| Legacy aprobado | Tarjeta verde con “Aprobación registrada previamente”; sin nueva decisión |
| Vencido durante la sesión | Aviso ámbar “Esta propuesta ya no está vigente” después de intentar una acción; la franja de vigencia se actualiza cada 60 s |

**Hallazgo:** cuando el cliente intenta una acción después de que el link venció, el bloque de decisión pasa a “ya no está vigente”, pero **el formulario de observación sigue visible** y puede intentar enviarse. La acción devuelve 410 y muestra el error, pero la UI no oculta el formulario.

---

## 5. Datos que ve el cliente

El payload congela:

- Nombre y logo del taller.
- WhatsApp e Instagram.
- Producto, familia, diámetros, materiales y colores.
- Configuración por familia (termo, caja, tabla, caja bolsa).
- Variante: label, asset, escala, rotación, espejo y `tintApplies` en caja.

El visor **no muestra**:

- Escala, rotación ni margen.
- Riesgo de desborde.
- Medidas internas del editor.
- Herramientas, sliders ni carga de archivos.
- Marca de agua.
- El handle de Instagram, aunque viaja en el payload.

---

## 6. Responsive y accesibilidad

### 6.1 Fortalezas

- La escena es flexible y el panel inferior tiene scroll propio.
- Los botones de decisión usan `min-h-11` (44 px).
- Los textareas tienen label `sr-only`.
- Contadores y errores usan `aria-live`.
- Chips de variante con `aria-pressed`; rechazo con `aria-expanded`.
- Foco global dorado.
- `prefers-reduced-motion` desactiva animaciones CSS.

### 6.2 Brechas

- **No hay `<h1>` en el visor vigente:** el nombre del taller y “Vista previa oficial” son párrafos. Las pantallas amables de vencido, no disponible y error sí usan `<h1>`.
- **Canvas sin nombre accesible:** la escena no es focusable ni tiene instrucciones para teclado; la órbita solo responde a puntero.
- **Giro 3D ignora `prefers-reduced-motion`:** el CSS no detiene `useFrame`; el auto-giro sigue activo.
- **Cambio de estado sin `aria-live`:** pasar de “Aprobar/Rechazar” a la tarjeta de resultado no se anuncia.
- **Texto de 11 px** en franja de vigencia, chips, acordeón, tarjetas de estado y contadores; `stone-500` sobre `#0b0b0d` ronda 4:1, por debajo de AA para texto normal.
- **Chips de variante de ~30 px** y botones de texto pequeños.
- **`h-screen` y `max-h-[38vh]`** no usan `dvh` ni safe-area; en mobile con barra del navegador puede recortarse.
- **Sin sombra de contacto:** el producto puede “flotar” sobre el fondo.
- **Instagram congelado pero no visible.**

---

## 7. Sistema visual observado

- Dark editorial: casi negro `#090a0d`, panel `#131316`, crema `#f3eee5`, oro `#c49a60`, líneas doradas translúcidas.
- Header de vidrio, franja dorada de vigencia, panel inferior de vidrio y acordeones.
- Tarjetas de estado con tinte semántico: verde, rosa, sky, ámbar.
- CTA principal con gradiente dorado y texto oscuro.
- La serif editorial (`font-display`) no se usa en el visor.
- El fondo del visor usa `#0b0b0d` directo en vez del token `panel-soft`.

---

## 8. Hallazgos priorizados (estado actual)

1. Falta `<h1>` en el visor vigente y nombre accesible de la escena 3D.
2. El bloque de decisión y el formulario de observación no se bloquean solos al vencer: el aviso aparece recién después de intentar.
3. El auto-giro no respeta `prefers-reduced-motion`.
4. Texto de 11 px y contraste justo en metadatos.
5. Chips y acciones por debajo de 44 px.
6. `h-screen`/`vh` en mobile en lugar de `dvh` y safe-area.
7. Cambio de estado sin anuncio `aria-live`.
8. Sin sombra de contacto en la escena.
9. El handle de Instagram se congela pero no se muestra.
10. No hay aviso previo de que la decisión es irreversible; el visor solo muestra el estado una vez registrada.

---

## 9. Archivos de referencia

| Función | Archivo |
| --- | --- |
| Página pública | `app/v/[slug]/hecho-para-vos/[linkId]/page.tsx` |
| Redirección legacy `/v/{id}` | `app/v/[slug]/page.tsx` |
| No encontrado | `app/v/[slug]/not-found.tsx` |
| Visor cliente | `components/links/client-viewer.tsx` |
| Escena 3D | `components/links/viewer-scene.tsx` |
| Normalización del payload | `lib/links/view-shape.ts` |
| Decisión y observación | `lib/links/response-service.ts`, `lib/links/responses.ts` |
| Estados y WhatsApp | `lib/links/states.ts` |
| Vigencia y retención | `lib/links/retention.ts` |
| API de decisión | `app/api/links/[linkId]/decision/route.ts` |
| API de observación | `app/api/links/[linkId]/observations/route.ts` |
| API legacy | `app/api/links/[linkId]/approvals/route.ts` |
