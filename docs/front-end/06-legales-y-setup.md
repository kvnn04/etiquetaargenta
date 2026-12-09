# Legales, setup y estados públicos

**Rutas:** `/terminos`, `/privacidad`, `/arrepentimiento`, `/baja`, `/baja/confirmar`, `/setup`, `/v/[slug]/hecho-para-vos/[linkId]` no encontrado  
**Componentes:** `components/legal/*`  
**Estado del código:** `main` @ `f8435ba` (04-dic-2026) · **Auditoría:** 05-dic-2026

---

## 1. Arquitectura legal

### 1.1 Layout público

`app/(legal)/layout.tsx` envuelve las cinco páginas:

- Columna `min-h-screen`.
- Skip link a `#contenido-legal`.
- Header con marca “M” + “MOCAP 3D” y enlace “Volver al simulador”.
- `main` de `max-w-4xl` con `px-5 py-9`.
- Franja informativa sobre atención electrónica (lunes a viernes, 9:00–18:00, mínimo 8 h por día hábil).
- `LegalFooter variant="prominent"`.

No hay navegación cruzada entre páginas legales ni tabla de contenidos. El header solo permite volver al editor. Los enlaces legales viven en el footer.

### 1.2 Publicidad y middleware

- Las cinco rutas son públicas: el middleware solo exige sesión para `/editor`, `/perfil` y `/enlaces`.
- Sí corre refresh de sesión en todas las rutas.
- Si faltan variables públicas de Supabase, **todo** redirige a `/setup`, incluidas las legales.
- El comentario del layout “sin middleware de sesión” es inexacto: no hay gating, pero sí middleware.

### 1.3 Metadatos

- `legalMetadata()` genera título `${title} · Simulador Mates`, description, `robots: index/follow` y canonical solo si existe `NEXT_PUBLIC_SITE_URL`.
- `/baja/confirmar` es la única de las páginas legales con `noindex`.
- No hay Open Graph, Twitter card, `metadataBase`, iconos ni viewport explícito.
- Conviven “Simulador Mates”, “MOCAP”, “MOCAP 3D” y “Simulador de mates”.

### 1.4 Impresión

`@media print` en `app/globals.css`:

- Pasa a fondo blanco y texto negro.
- Oculta `header nav`, `footer` y `.no-print`.
- Elimina el ancho máximo de `.legal-prose`.
- Agrega la URL después de cada enlace.

**Hallazgo:** el header legal no contiene `<nav>`, así que la marca y “Volver al simulador” se imprimen; el footer legal completo se oculta. No hay botón “Imprimir” visible.

### 1.5 Contenido dinámico

- Las cinco páginas son `force-dynamic`.
- Términos, Privacidad y Arrepentimiento leen el precio de `pricing_config`.
- Si no hay credenciales, el precio no se inventa: se usa copy condicional.
- Versión legal vigente: `23 de noviembre de 2026`.
- `LegalMeta` se renderiza solo en Términos y Privacidad; Arrepentimiento y Baja no muestran versión/fecha.

---

## 2. `/terminos`

**Objetivo:** condiciones contractuales completas.

- Artículo con 16 secciones.
- Identidad compacta del proveedor.
- Precio dinámico con fallback.
- Enlaces a Privacidad, Baja, Arrepentimiento, formulario de derechos, Defensa del Consumidor y AAIP.
- Nota legal de versión.

No tiene formulario ni estados de error.

**Hallazgo de copy:** incluye la frase “La versión publicable se revisa con asesoría legal antes del go-live”, visible para el visitante. La misma nota aparece al cierre de Privacidad.

---

## 3. `/privacidad`

**Objetivo:** política de datos y ejercicio de derechos (Ley 25.326).

- Once secciones.
- Identidad compacta.
- Formulario embebido en `#derechos` / `#formulario-derechos`.

### 3.1 Formulario de derechos

| Campo | Reglas |
| --- | --- |
| Email | Obligatorio, máximo 254 |
| Derecho | Select obligatorio: acceso, rectificación, supresión u oposición |
| Mensaje | Obligatorio, máximo 2.000 caracteres, con contador |
| Honeypot | Oculto, `aria-hidden`, `tabIndex=-1` |

- Cliente sin validación nativa (`noValidate`).
- Servidor valida email, derecho dentro del enum y mensaje obligatorio.
- Mapea errores 400 por campo, 429 por rate limit y errores de red.
- Éxito: tarjeta con código `PRIV-…`, aviso si falló el email, respuesta en 5 días hábiles y explicación especial para supresión.

**Hallazgo de copy:** dice “No hace falta contar el motivo de tu baja” en un formulario de derechos, no de baja.

---

## 4. `/arrepentimiento`

**Objetivo:** botón público de arrepentimiento, sin login ni motivo.

- Explica el 100 % y los 10 días corridos.
- Formulario, identidad, pasos, alcance/precio y vías alternativas.

### 4.1 Formulario

| Campo | Reglas |
| --- | --- |
| Nombre y apellido | Obligatorio, 2–120 |
| Email | Obligatorio |
| Fecha de compra | Obligatoria, `max` = hoy en zona Argentina |
| ID de pago | Opcional, 1–18 dígitos |
| Motivo | Opcional, máximo 2.000 |
| Declaración | Checkbox obligatorio, **desmarcado** |

- Cliente solo exige la declaración.
- Servidor valida nombre, email, fecha real no futura, pago, mensaje y declaración.
- La ventana de 10 días se calcula en calendario argentino; fuera de ventana la solicitud se acepta igual.

**Tensión de copy:** la página dice que la solicitud se registra aunque la fecha quede fuera de plazo, pero el checkbox obligatorio declara “esta solicitud se hace dentro de los 10 días corridos”. Quien está fuera de ventana debe declarar algo falso para enviar.

### 4.2 Éxito

Cinco ramas: `processed`, `sync_pending`, `failed`, `scheduled`, `not_applicable`.

Cada una muestra título, código `ARR-…`, monto en ARS, fin de ciclo y explicación de reembolso. Errores 400/429/red con `FormError`. Enlaces a Términos, Baja y Defensa del Consumidor.

---

## 5. `/baja`

**Objetivo:** solicitar baja sin login ni justificación, con doble opt-in.

- Explica que el POST **no cancela**.
- Se envía un enlace de 24 h.
- El acceso sigue hasta el fin del ciclo.

### 5.1 Formulario

| Campo | Reglas |
| --- | --- |
| Email | Obligatorio |
| ID de pago | Opcional |
| ID de suscripción / preapproval | Opcional, máximo 100 |
| Motivo | Opcional, máximo 2.000 |
| Confirmación | Checkbox obligatorio, desmarcado |

- Cliente solo exige la confirmación.
- Servidor valida email, identificadores y motivo.

### 5.2 Éxito

- Código `BAJA-…`.
- Email con enlace.
- Vencimiento en formato es-AR.
- Aviso “Todavía no cancelamos nada”.
- Instrucción de spam/reenvío.
- Enlace al Portal de Mercado Pago.
- Errores 400/429/red.
- Enlaces a formulario de derechos y Arrepentimiento.

---

## 6. `/baja/confirmar`

**Objetivo:** confirmación explícita desde el email, sin cancelar al abrir la página.

- Lee `token` de `searchParams` y hace `peekBajaByToken()`.

### 6.1 Estados

| Estado | UI |
| --- | --- |
| Token inválido o fallo de DB | Tarjeta ámbar “El enlace no es válido”; sin `role="alert"`; no distingue token inválido de fallo de base |
| Token válido | `BajaConfirm` con código, email enmascarado, vencimiento y estado; debajo, “Qué pasa al confirmar” |
| Inicial | H1 “Confirmá la baja del servicio” |
| Resultado | Baja confirmada, cola manual o error 410; ya confirmada; vencida |

- El POST devuelve 200/202 y mensajes de baja confirmada, cola manual o error 410.

**Hallazgo de outline:** solo la rama inicial tiene `<h1>`. En resultado, “ya confirmada” y “vencida”, el `<h1>` desaparece y la página conserva un `<h2>`, dejando el documento sin encabezado principal.

**Hallazgo de interacción:** el código de resultado no ofrece “Copiar código”, a diferencia de `LegalSuccess`.

---

## 7. `/setup`

Pantalla de emergencia cuando faltan variables públicas de Supabase.

### 7.1 Producción

- Tarjeta centrada con badge “M”.
- Título “Estamos poniendo a punto el simulador”.
- Mensaje para volver en unos minutos.
- Referencia al “canal de soporte de tu taller”, sin enlace ni footer legal.
- No muestra variables ni detalles técnicos.

### 7.2 Desarrollo

- Eyebrow “Solo desarrollo”.
- H1 e instrucciones para copiar `.env.local.example`.
- Tabla de variables requeridas/opcionales con estado “configurada ✓”/“falta”.
- Pasos de Supabase.
- Migraciones `0001_auth_skeleton.sql` y `0005_subscriptions.sql`.
- Reinicio y enlace a `/auth` si las variables públicas están presentes.

Comprueba URL/anon key, service role, `MP_ACCESS_TOKEN + MP_WEBHOOK_SECRET`, MP public key, Resend, `EMAIL_FROM` y soporte. No comprueba `LEGAL_ENTITY_*`, `NEXT_PUBLIC_SITE_URL` ni el estado de precios legales.

**Hallazgo:** `isDev = NODE_ENV !== 'production'`; cualquier preview/staging muestra el diagnóstico interno. No exporta metadata ni `robots: noindex`; en producción hereda el título raíz y puede indexarse.

---

## 8. Visor no encontrado

`app/v/[slug]/not-found.tsx` cubre enlaces inexistentes o con id inválido con un mensaje amable y sin detalles internos. Los enlaces vencidos y los errores de lectura tienen pantallas propias dentro de `app/v/[slug]/hecho-para-vos/[linkId]/page.tsx`; `/v/[slug]` queda como redirección compatible. Se documenta en detalle en `04-visor-cliente.md`.

---

## 9. Componentes legales

| Componente | Rol |
| --- | --- |
| `legal-footer.tsx` | Enlaces a Términos/Privacidad/Defensa del Consumidor + CTA de Arrepentimiento y Baja |
| `legal-identity.tsx` | Identidad del proveedor y datos fiscales |
| `legal-meta.tsx` | Versión y fecha de los documentos |
| `legal-form-ui.tsx` | Campos, labels, hints, errores, éxito y código copiable |
| `privacy-form.tsx` | Formulario de derechos |
| `withdrawal-form.tsx` | Formulario de arrepentimiento |
| `baja-form.tsx` | Solicitud de baja |
| `baja-confirm.tsx` | Confirmación con token |

### 9.1 Footer legal

- Enlaces Términos, Privacidad y Defensa del Consumidor.
- Dos CTA dibujados a mano: Arrepentimiento y Baja.
- Usa `min-h-10`, mayúsculas y tracking amplio.
- En el editor queda anidado dentro de otro `<footer>`.
- En Perfil se usa como tarjeta.
- No aparece en Auth, aunque el README raíz del repo lo mencione.

### 9.2 Sistema de formularios legales

- `legalInputClass`: 40 px de alto, texto 13 px, placeholder `stone-600`.
- Select, textarea y fecha no tienen variante de error visual.
- Labels visibles, hints y errores inline.
- Asterisco de obligatorio solo visual; sin `required` ni `aria-required` automático.
- Éxito con `role="status"` y `aria-live`.
- `CopyCode` no anuncia “copiado”.

---

## 10. Accesibilidad

- Skip link y `main` identificado.
- Landmarks header/main/footer.
- Footer con `aria-label` y nav etiquetada.
- Formularios con labels visibles, hints, errores inline, `aria-describedby` manual, `aria-invalid`, honeypot oculto.
- Brechas: enlaces de texto del footer sin 40 px de alto; “Volver al simulador” en `text-xs` sin área táctil mínima; errores de campo sin `role="alert"`/`aria-live`; `CopyCode` sin anuncio.

---

## 11. Inconsistencias observadas

1. **Cascade de `.legal-prose`:** pisa utilidades de Tailwind en formularios, errores y éxito; los errores de campo pierden el rojo y los tamaños se homogeneizan a 13 px.
2. **Controles mezclados:** 44 px/16 px (`Input`) vs 40 px/13 px (legal) en la misma pantalla.
3. **Radios:** 8, 12, 14 y 16 px sin token.
4. **Tipografía no garantizada:** Inter declarada pero no cargada.
5. **Colores semánticos duplicados:** tokens y paletas Tailwind.
6. **Footer:** botones a mano, no `Button`; `<footer>` anidado en editor.
7. **Alineación:** header/main 896 px vs `.legal-prose` 75ch; franja informativa y footer no comparten contenedor.
8. **Setup:** tabla sin padding de celda fiable; sin metadata/noindex; sin footer.
9. **Impresión:** se imprime el header y el botón “Volver”; se oculta el footer de derechos.
10. **Outline:** estados de baja sin `<h1>`.
11. **Copy:** “motivo de tu baja” en Privacidad; declaración de arrepentimiento incompatible con solicitudes fuera de plazo; notas “antes del go-live” visibles en Términos y Privacidad.
12. **Foco:** conviven outline global, outline legal, ring de botón y ring de input.
13. **Metadata:** convivencia de nombres de marca; sin Open Graph ni `metadataBase`.
14. **Precio dinámico:** tres páginas `force-dynamic` consultan precio en cada request.

---

## 12. Archivos de referencia

| Función | Archivo |
| --- | --- |
| Layout | `app/(legal)/layout.tsx` |
| Términos | `app/(legal)/terminos/page.tsx` |
| Privacidad | `app/(legal)/privacidad/page.tsx` |
| Arrepentimiento | `app/(legal)/arrepentimiento/page.tsx` |
| Baja | `app/(legal)/baja/page.tsx` |
| Confirmación | `app/(legal)/baja/confirmar/page.tsx` |
| Footer | `components/legal/legal-footer.tsx` |
| Formularios | `components/legal/*-form.tsx`, `legal-form-ui.tsx` |
| Setup | `app/setup/page.tsx` |
| Metadata legal | `lib/legal/config.ts` |
| Estilos | `app/globals.css` |
