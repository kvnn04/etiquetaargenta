# Navegación

## Modelo

Tres destinos principales, siempre en el mismo orden:

1. **Editor** — diseñar y exportar.
2. **Mis enlaces** — ver propuestas, respuestas y versiones.
3. **Perfil** — marca, contacto y suscripción.

El editor conserva el panel apilado (decisión previa del proyecto), pero suma un índice de secciones sticky para saltar sin perder la escena 3D.

## App shell

Componente compartido: `components/layout/app-header.tsx`.

### Desktop

- Izquierda: logo/iniciales + nombre del taller + "MOCAP 3D".
- Centro: tabs Editor / Mis enlaces / Perfil con estado activo dorado.
- Derecha:
  - FREE: chip de demo + CTA "Pasar a PRO".
  - PRO_GRACE: aviso compacto de cobro.
  - Avatar con menú: estado del plan, Perfil, Mis enlaces, Cerrar sesión.
- El header es sticky y usa blur.

### Mobile

- Header compacto con logo + nombre + avatar.
- Barra inferior fija con tres destinos e íconos.
- El avatar abre el menú de cuenta y logout.
- Las páginas dejan espacio inferior para que la barra no tape contenido.

## Editor

- El índice de secciones vive arriba del panel derecho: Producto · Medidas · Materiales · Diseño · Exportar.
- Solo muestra las secciones que existen para el producto activo (Medidas no aparece en termo, caja, tabla o caja bolsa).
- El índice se resalta según la sección visible (IntersectionObserver).
- Cada sección tiene `scroll-margin-top` para no quedar debajo del header.
- La tarjeta de exportación es única y siempre está al final.
- Se elimina la tarjeta de variantes desactivadas.

## Perfil y Mis enlaces

- Usan el mismo `AppHeader`.
- El título de página y la acción principal viven debajo del header.
- Se eliminan los botones duplicados de "Ir al editor" / "Volver al editor" del cuerpo: la navegación ya está en el header.
- En Mis enlaces, la acción principal es "Nuevo diseño".
- En Perfil, no hay acción primaria: el foco es completar datos.

## Auth

- Sin header de app (no hay sesión).
- La marca aparece en el panel de valor y en el formulario mobile.
- El formulario es el único foco de la derecha.

## Visor cliente

- Header propio de propuesta: marca del taller + "Propuesta para vos".
- Sin navegación de app.
- La decisión (aprobar/rechazar) y la observación deben quedar visibles sin competir con el detalle técnico.

## Estados

- Activo: dorado + `aria-current="page"`.
- Hover: superficie elevada + texto crema.
- Focus: anillo dorado.
- Deshabilitado: opacidad 50%, sin hover.
