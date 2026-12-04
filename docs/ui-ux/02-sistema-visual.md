# Sistema visual

## Dirección

**Taller artesanal premium, nocturno y cálido.** La base sigue siendo carbón con dorado, pero se refina con superficies en capas, bordes más suaves, tipografía legible y un único acento de acción. La escena 3D manda; la interfaz la acompaña.

## Paleta

| Token | Valor | Uso |
| --- | --- | --- |
| `--background` | `#090a0d` | Fondo de app. |
| `--panel` | `#131316` | Superficie principal de tarjetas. |
| `--panel-soft` | `#0b0b0d` | Header, footer y superficies hundidas. |
| `--panel-raised` | `#1a191c` | Hover, modales y elementos elevados. |
| `--line` | `rgba(201,170,118,.18)` | Bordes base. |
| `--line-strong` | `rgba(201,170,118,.32)` | Bordes activos y hover. |
| `--gold` | `#c49a60` | Acento principal. |
| `--gold-strong` | `#b88a4e` | CTA primario. |
| `--gold-soft` | `#e7c58e` | Texto de acento y foco. |
| `--cream` | `#f3eee5` | Texto principal. |
| `--muted` | `#a8a29a` | Texto secundario. |
| `--muted-strong` | `#c7c2ba` | Texto secundario de alta lectura. |
| `--success` | `#34d399` | Confirmaciones. |
| `--warning` | `#fbbf24` | Avisos. |
| `--danger` | `#fb7185` | Errores y acciones destructivas. |

Reglas:

- El dorado no se usa para párrafos largos.
- El verde no se usa como CTA comercial; solo éxito, pago activo o verificación.
- Los estados deshabilitados bajan opacidad, no cambian a un gris ilegible.

## Tipografía

- Familia de UI: **Inter** (ya instalada por el sistema).
- Familia editorial: serif del sistema (`Iowan Old Style`, `Palatino`, `Georgia`) solo para títulos de bienvenida y modales de marca.
- Escala mínima:
  - `12px` — ayuda, badges, metadatos.
  - `13px` — cuerpo secundario.
  - `14px` — cuerpo estándar y labels.
  - `16px` — títulos de tarjeta.
  - `20–24px` — títulos de página.
  - `32–40px` — hero de auth.
- Line-height mínimo: `1.5` en párrafos; `1.25` en títulos.
- Evitar mayúsculas sostenidas en frases largas. Usarlas solo en eyebrows cortos.

## Espaciado y radios

- Escala base de 4 px.
- Padding de tarjeta: `16px` mobile, `20px` desktop.
- Separación entre tarjetas: `16px`.
- Radio de tarjeta: `14px`; modal: `20px`; control: `10px`.
- Ancho de lectura: `65–75ch`.

## Superficies

- Tarjeta estándar: `bg-panel`, borde `line`, sin sombra.
- Tarjeta destacada: borde dorado suave y un gradiente radial muy sutil.
- Modal: `bg-panel-soft`, borde dorado, sombra amplia.
- Header: `bg-panel-soft/95` con blur y borde inferior.

## Botones

- **Primario**: dorado con gradiente sutil, texto crema, sombra cálida.
- **Secundario**: superficie elevada con borde.
- **Outline**: borde neutro; hover dorado.
- **Ghost**: sin fondo; hover suave.
- **Destructivo**: texto rosado; fondo solo en hover.
- Alturas: `36px` sm, `40px` md, `44px` lg, `40×40px` icon.
- Foco: anillo dorado de 2 px con offset 2 px.
- `active`: escala 0.98; respetar `prefers-reduced-motion`.

## Inputs

- Altura 40 px, fondo negro translúcido, borde neutro.
- Hover: borde más claro.
- Foco: borde dorado + anillo suave.
- Error: borde rosado + mensaje de 12 px.
- Placeholder con contraste suficiente (`stone-500`, no `stone-600`).

## Movimiento

- Transiciones de 150–200 ms para color, borde y opacidad.
- Sin parallax ni animaciones largas en la UI.
- Respetar `prefers-reduced-motion`: desactivar scroll suave, pulsos y transforms.
- El único movimiento continuo permitido es la escena 3D y el pulso de desborde.

## Accesibilidad

- Foco visible global en `:focus-visible`.
- Contraste mínimo 4.5:1 para texto normal.
- Área táctil mínima 40 px.
- `aria-current="page"` en navegación activa.
- Los modales cierran con Escape y atrapan el foco (deuda de la fase 5 si no existe).
- No depender solo del color para estados: sumar texto o ícono.
