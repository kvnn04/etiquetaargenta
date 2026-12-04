# Progreso

## Estado general

| Fase | Estado | Fecha |
| --- | --- | --- |
| 0. Auditoría y plan | Cerrada | 2026-12-04 |
| 1. Fundaciones visuales | Cerrada | 2026-12-04 |
| 2. App shell y navegación | Cerrada | 2026-12-04 |
| 3. Editor limpio | Cerrada | 2026-12-04 |
| 4. Auth, paywall, perfil y enlaces | Cerrada | 2026-12-04 |
| 5. Visor cliente, legales y QA | Cerrada · revisión visual pendiente | 2026-12-04 |

## Decisiones

- Dirección visual: dark + dorado refinado. No se reemplaza la identidad.
- Panel del editor: se mantiene apilado, con índice sticky. No se pasa a tabs.
- Copy: se elimina toda referencia técnica de la UI.
- Dispositivos: desktop primero, mobile impecable.
- Documentación: archivos separados en `docs/ui-ux/`.

## Bitácora

### 2026-12-04 — Fase 0

- Auditoría read-only de auth, editor, perfil, enlaces, visor y legales.
- Identificados los focos de ruido técnico y la navegación fragmentada.
- Definido el sistema visual y el plan de fases.

### 2026-12-04 — Fase 1

- Tokens y utilidades base en `app/globals.css`: superficies, línea, dorado, crema, éxito, aviso y peligro; foco visible global; scrollbar fina; `prefers-reduced-motion`.
- Botones e inputs normalizados: altura táctil, foco dorado y variantes sin verde de acción.
- Escala tipográfica mínima de 11 px en etiquetas y ayudas.

### 2026-12-04 — Fase 2

- Creado `components/layout/app-header.tsx`: marca, tabs Editor / Mis enlaces / Perfil en desktop, barra inferior en mobile, menú de cuenta y controles de plan.
- `top-bar.tsx` pasó a ser un wrapper del header compartido.
- Creado `components/editor/panel-nav.tsx`: índice sticky con sección activa vía IntersectionObserver.
- `links-manager.tsx` y `profile-panel.tsx` usan el mismo header.
- Secciones del editor con `id` y `scroll-mt` para navegación por anclas.

### 2026-12-04 — Fase 3

- Eliminadas la tarjeta de variantes desactivadas, "Matriz R2", "Acciones pay-gated" y el footer técnico.
- El panel derecho cierra con "Exportar y compartir" y tres acciones claras.
- Ayudas de título, perfil faltante, offline y restauración reescritas en lenguaje de taller.
- Estados de guardado unificados y tamaños de texto elevados.

### 2026-12-04 — Fase 4

- Auth: hero más claro, sin referencia al paquete de specs, mensajes de confirmación y cierre de cuenta en lenguaje simple.
- Paywall: error de precio amable, beneficios sin jerga, CTA dorado y textos legales legibles.
- Perfil: header compartido, copy sin detalles internos, suscripción e historial reescritos.
- Mis enlaces: header compartido, resumen claro, retención explicada en una línea y acciones más grandes.
- Modales de ficha y enlace: sin códigos, rutas, reglas ni nombres de tablas; versiones y vigencia explicadas en criollo.

### 2026-12-04 — Fase 5

- Visor cliente: botones de acción en dorado, CTAs sin signos de admiración y copy de propuesta oficial.
- Páginas legales y formularios: tamaños legibles, "Plan demo", "diseños" y "enlaces" en lugar de términos internos.
- Pasada final de copy: "link" → "enlace" en toda la superficie legal y mensajes de conexión sin referencias al servidor.
- `app/setup/page.tsx`: en producción muestra un mensaje amable; el detalle técnico queda solo en desarrollo.
- Foco de modales: `useDialogFocus` atrapa Tab, cierra con Escape, bloquea el scroll de fondo y devuelve el foco al disparador (paywall, ficha, enlace, desborde y eliminación de cuenta).
- Verificación: `npm run typecheck` y `npm run build` pasan sin errores.

### 2026-12-04 — Ajustes de legibilidad y contraste

- Creado `components/ui/notice.tsx`: avisos con ícono, título, texto de 14 px, color semántico y `role` accesible.
- Mis enlaces: errores y avisos de carga pasaron a `Notice`; el error de acción queda sticky y se puede cerrar. Metadatos, filtros y confirmaciones subieron a 12–14 px.
- Perfil: mensajes de guardado y error con fondo, ícono y 14 px; ayudas de cada campo, banners de suscripción, historial, derechos y baja también más legibles.
- Ficha y enlace: errores, límite de propuestas y confirmación de borrado con texto más grande y contraste alto.
- Editor: corregido el botón "Girar 360°" que heredaba el fondo oscuro del estado "Pausar". Ahora el estado inactivo usa el dorado de acción y el activo el fondo oscuro. Mismo ajuste en "Ver grabado".
- Verificación: `npm run typecheck` y `npm run build` pasan sin errores.

### 2026-12-04 — Escala tipográfica más grande

- Mensajes, avisos y textos de ayuda de “Mis enlaces” y “Perfil” pasaron a 16 px; metadatos y etiquetas a 14 px.
- Títulos de página a 30 px, descripciones a 16 px y valores de resumen a 24 px.
- `Notice` usa 16 px con ícono y título; los avisos de campo y de suscripción también.
- Inputs globales a 16 px y 44 px de alto (además evita el zoom automático de iOS).
- Botones pequeños a 14 px y medianos/grandes a 16 px.
- Header: navegación, marca, menú de cuenta y barra inferior mobile con letras más grandes.
- Footer legal y tarjetas de derechos de “Perfil” a 14–16 px.
- Verificación: `npm run typecheck` y `npm run build` pasan sin errores.

### 2026-12-04 — Nombre propio por enlace y «Nuevo diseño»

- Mis enlaces: cada versión muestra y edita su propio nombre, sin renombrar el proyecto ni las demás versiones.
- Modal del enlace: campo «Nombre de esta propuesta» al publicar; el mensaje de WhatsApp usa ese nombre.
- «Nuevo diseño» abre el editor en blanco (`/editor?nuevo=1`); el primer autosave crea el proyecto y la URL queda en `?project=<id>`.
- Migración `0014_link_titles.sql` (nombre propio + backfill desde el proyecto); a aplicar en Supabase.
- Verificación: `npm run typecheck`, `npm run test` (748/748) y `npm run build` sin errores.

## Próxima tarea

- Pasada visual con datos reales en 375, 768, 1024 y 1440 px.
- Revisar el visor cliente en un teléfono real, sobre todo el panel de decisión.
- Confirmar contraste y foco con teclado en los modales dentro de la app autenticada.
- Validar en pantalla que el botón "Girar 360°" se vea dorado en reposo y oscuro en pausa.
- Revisar que la nueva escala no genere desbordes en mobile: header, tabla de pagos y botones largos.

## Deuda detectada

- `text-stone-600` queda solo en placeholders y estados deshabilitados.
- Los cambios están sin commitear: revisar el diff completo antes de publicar.
