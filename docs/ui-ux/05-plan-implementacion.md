# Plan de implementación

## Fase 1 — Fundaciones visuales

**Objetivo:** elevar la calidad percibida sin cambiar flujos.

- Tokens nuevos en `app/globals.css`: superficies elevadas, texto muted, éxito, aviso y peligro.
- Fondo con gradiente radial cálido y textura sutil.
- Foco visible global y selección de texto.
- Scrollbar fina consistente.
- Tipografía mínima de 12 px en componentes clave.
- Botones e inputs con foco, hover y tamaños táctiles.
- `prefers-reduced-motion`.

**Archivos:** `app/globals.css`, `app/layout.tsx`, `components/ui/button.tsx`, `components/ui/input.tsx`.

**Aceptación:** la app mantiene su identidad, se lee mejor y todos los controles tienen foco visible.

## Fase 2 — App shell y navegación del editor

**Objetivo:** que el usuario siempre sepa dónde está y cómo volver.

- Crear `components/layout/app-header.tsx` con tabs desktop y barra inferior mobile.
- Reemplazar la top bar del editor por el header compartido.
- Usar el header en Perfil y Mis enlaces.
- Crear `components/editor/panel-nav.tsx` con índice sticky y sección activa.
- Envolver las tarjetas del editor en secciones con `id`.
- Eliminar la tarjeta de variantes desactivadas.

**Archivos:** `components/layout/app-header.tsx`, `components/editor/top-bar.tsx`, `components/editor/panel-nav.tsx`, `components/editor/editor-shell.tsx`, `components/links/links-manager.tsx`, `components/profile/profile-panel.tsx`, `app/enlaces/page.tsx`, `app/perfil/page.tsx`.

**Aceptación:** tres destinos visibles, estado activo correcto, mobile sin callejones sin salida y editor navegable por secciones.

## Fase 3 — Editor limpio y accionable

**Objetivo:** sacar el lenguaje interno y ordenar el panel.

- Eliminar "Matriz R2", "Acciones pay-gated", notas de implementación y footer técnico.
- Reemplazar por una tarjeta "Exportar y compartir" con tres acciones.
- Limpiar ayudas de título, perfil faltante, offline y restauración.
- Unificar estados de guardado.
- Ajustar tamaños de texto y contraste.

**Archivos:** `components/editor/editor-shell.tsx`, `components/studio/*` (solo copy visible).

**Aceptación:** ninguna referencia técnica visible en el editor; exportar se encuentra en menos de 5 segundos.

## Fase 4 — Auth, paywall, perfil y enlaces

**Objetivo:** consistencia de copy y jerarquía en las superficies de cuenta.

- Auth: quitar referencia al paquete de specs, reducir duplicación y mejorar hero.
- Paywall: error de precio amable, CTA dorado, textos legales legibles, sin versiones visibles.
- Perfil: copy sin jerga, header compartido, tamaños legibles.
- Enlaces: header compartido, resumen claro, retención explicada en una línea, acciones más grandes.

**Archivos:** `components/auth/auth-overlay.tsx`, `components/paywall/paywall-modal.tsx`, `components/profile/profile-panel.tsx`, `components/profile/subscription-card.tsx`, `components/links/links-manager.tsx`, `app/enlaces/page.tsx`.

**Aceptación:** ninguna pantalla de cuenta muestra detalles internos; todas comparten header y escala tipográfica.

## Fase 5 — Visor cliente, legales y QA

**Objetivo:** cerrar la experiencia pública.

- Revisar jerarquía del visor: escena, resumen, decisión y observación.
- Mejorar mobile del visor y el área de decisión.
- Revisar páginas legales y modales.
- QA responsive en 375, 768, 1024 y 1440 px.
- Revisar foco, teclado, contraste y `prefers-reduced-motion`.
- Actualizar `06-progreso.md`.

**Aceptación:** el cliente entiende qué le están mostrando y puede aprobar/rechazar sin fricción.

## Fuera de alcance

- Lógica de negocio, pagos, persistencia, R3F y composición 3D.
- Cambios de arquitectura de datos.
- Nuevos productos o funcionalidades.
- Traducciones a otros idiomas.
