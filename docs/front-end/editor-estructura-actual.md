# `/editor` — estructura actual completa (base para un rediseño)

> **Qué es este documento:** el mapa del editor tal como está implementado hoy
> (`main` @ `f924f1b`, 09-dic-2026). No propone cambios ni reemplaza la
> documentación funcional: sirve para replicar la pantalla en otra herramienta de
> diseño, discutir una reestructuración y después volver con el diseño nuevo.
>
> **Alcance:** solo `/editor` (shell, panel, escena, modales y estados).
> No cubre `/enlaces`, `/perfil` ni el visor público.
>
> **Nota:** `docs/front-end/02-editor.md` quedó desactualizado en medidas
> (habla de panel de 360 px y `max-w-6xl`). El código actual usa panel de
> **320 px** y **`max-w-7xl`**; este documento refleja el código.

---

## 0. Resumen en una imagen

### Desktop (≥ 1024 px)

```
┌────────────────────────────────────────────────────────────────────────────┐
│ HEADER GLOBAL · sticky top-0 · 64 px · z-40                                │
│ [logo/nombre]                 [Editor] [Mis enlaces] [Perfil]   [plan] [▾] │
├────────────────────────────────────────────────────────────────────────────┤
│ Avisos condicionales (ancho max-w-7xl): proyecto no disponible / archivado │
│ / error de diseño (el de perfil incompleto va dentro del panel)            │
│                                                                            │
│  ┌──────────────────────────────────────────┐   ┌───────────────────────┐  │
│  │ ESCENA 3D                                │   │ ÍNDICE sticky         │  │
│  │ sticky · top-20 · alto 100vh − 96px      │   │ Producto · Medidas ·  │  │
│  │ min-h 420 (mobile)                       │   │ Materiales · Diseño · │  │
│  │                                          │   │ Exportar              │  │
│  │ chip "Estudio 3D" (arriba-izq.)          │   ├───────────────────────┤  │
│  │                                          │   │ TARJETA Producto      │  │
│  │                                          │   ├───────────────────────┤  │
│  │                                          │   │ TARJETA Medidas *     │  │
│  │                                          │   ├───────────────────────┤  │
│  │       [Girar 360°] [Ver grabado]         │   │ TARJETA Materiales    │  │
│  │       barra flotante inferior            │   ├───────────────────────┤  │
│  │                                          │   │ TARJETA Diseño        │  │
│  └──────────────────────────────────────────┘   ├───────────────────────┤  │
│                                                 │ TARJETA Exportar      │  │
│                                                 └───────────────────────┘  │
├────────────────────────────────────────────────────────────────────────────┤
│ FOOTER: LegalFooter compacto + "MOCAP 3D · Simulador de mates"             │
└────────────────────────────────────────────────────────────────────────────┘

* Medidas solo existe para la familia "mate" (incluye Torpedo).
```

Grilla: `lg:grid-cols-[1fr_320px]`, `gap-5` (20 px), contenedor `max-w-7xl`
(1280 px), `px-4`. La escena y el panel son hermanos dentro de `<main>`; el
header y el footer quedan fuera.

### Mobile (< 1024 px)

```
┌──────────────────────────────┐
│ HEADER sticky 64 px          │
├──────────────────────────────┤
│ avisos condicionales         │
│ ┌──────────────────────────┐ │
│ │ ESCENA 3D                │ │
│ │ min-h 420 px             │ │
│ │ [Girar] [Ver grabado]    │ │
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │ ÍNDICE (scroll horizontal│ │
│ │ sticky bajo el header)   │ │
│ ├──────────────────────────┤ │
│ │ Producto                 │ │
│ ├──────────────────────────┤ │
│ │ Medidas *                │ │
│ ├──────────────────────────┤ │
│ │ Materiales               │ │
│ ├──────────────────────────┤ │
│ │ Diseño                   │ │
│ ├──────────────────────────┤ │
│ │ Exportar                 │ │
│ └──────────────────────────┘ │
│ FOOTER legal                 │
│ padding-bottom 112 px        │
├──────────────────────────────┤
│ BARRA INFERIOR FIJA · 3 tabs │
└──────────────────────────────┘
```

En mobile la escena **no** es sticky: se scrollea y desaparece. El panel va
debajo, en una sola columna. El `pb-28` del `<main>` deja aire para la barra
inferior fija.

---

## 1. Entrada: qué resuelve el servidor antes de renderizar

**Archivo:** `app/(editor)/editor/page.tsx` (Server Component,
`dynamic = 'force-dynamic'`).

### 1.1 Parámetros de URL

| Parámetro | Valores | Efecto |
| --- | --- | --- |
| `?paywall=1` | `1` | Abre el modal de Plan PRO al entrar (lo usa “Reactivar PRO”). |
| `?project=<uuid>` | UUID | Abre **ese** proyecto, no el último. Valida formato, ownership y `editable_cleared_at`. |
| `?proyecto=no-disponible` | `no-disponible` | Muestra un aviso ámbar neutro (“Ese proyecto no está disponible…”). |
| `?nuevo=1` | `1` | Arranca un proyecto en blanco sin reusar el anterior. |

### 1.2 Secuencia server-side

1. **Auth**: sin sesión → `redirect('/auth')`.
2. **Limpieza perezosa** (fail-soft):
   `cleanupExpiredLinks()` y después `cleanupExpiredProjectBackups()`.
3. **Reconciliación de ciclo** (`reconcileUserCycle`, modo local, fail-soft).
4. **Perfil**: lee `users` (`base_name`, `plan`, `grace_expires_at`,
   `brand_name`, `workshop_slug`, `logo_thumb_url`, `deleted_at`,
   `whatsapp_e164`, `instagram_handle`). Si `deleted_at` → sale por
   `/api/auth/exit?motivo=inhabilitada`.
5. **Plan**: solo `pro` / `pro_grace`; cualquier otra cosa cae a `free`.
6. **Logo**: firma la URL del thumb (solo workspace).
7. **Proyecto inicial**:
   - `?project=` inválido/ajeno/inexistente → redirect con aviso neutro.
   - `editable_cleared_at` presente → proyecto **archivado** (no carga estado).
   - Sin `?project=` y sin `nuevo=1` → último proyecto editable.
   - Normaliza `state` y firma el diseño original con service-role.
8. Monta `<EditorShell>` con perfil, proyecto inicial, versiones legales y flags.

### 1.3 Modo desarrollo

Con `DEV_AUTH_BYPASS=1` el shell se monta sin login:
perfil PRO falso (“Taller Dev”), `userId="dev-local"`, sin Supabase; el
autosave vive en `localStorage`.

---

## 2. Esqueleto visual y capas

### 2.1 Árbol de componentes

```
EditorShell (client)
├─ PlanWatcher (solo producción)
├─ TopBar → AppHeader
│  ├─ marca + logo/iniciales
│  ├─ nav desktop: Editor · Mis enlaces · Perfil
│  ├─ chip/acción de plan (free / pro_grace)
│  └─ menú de cuenta (perfil, suscripción, cerrar sesión)
├─ avisos condicionales (3)
├─ main
│  ├─ section · escena 3D
│  │  ├─ StudioScene (lazy, sin SSR)
│  │  ├─ chip "Estudio 3D"
│  │  └─ AutoGiroBar
│  └─ aside · panel
│     ├─ PanelNav
│     ├─ aviso de perfil incompleto (condicional)
│     ├─ section#panel-producto
│     ├─ section#panel-medidas (condicional)
│     ├─ section#panel-materiales
│     ├─ section#panel-diseno
│     ├─ actionHint (condicional)
│     └─ section#panel-exportar
├─ footer (LegalFooter + firma)
├─ QuoteModal
├─ LinkModal
├─ diálogo de confirmación de desborde
└─ PaywallModal
```

### 2.2 Capas (z-index)

| Capa | z | Comportamiento |
| --- | --- | --- |
| `AutoGiroBar` y chip de escena | 10 | Flotan dentro del contenedor de la escena. |
| `PanelNav` | 20 | Sticky bajo el header, con blur. |
| `AppHeader` | 40 | Sticky arriba, con blur. |
| Todos los modales | 50 | El orden del DOM decide: Ficha → Enlace → confirmación de desborde → Paywall. |
| Barra inferior mobile | 40 | Fija abajo; `pb-28` evita tapar el final del panel. |

### 2.3 Medidas exactas

| Elemento | Valor |
| --- | --- |
| Contenedor | `max-w-7xl` (1280 px), `px-4`, `py-6`, `pb-28` mobile / `lg:pb-8` |
| Grilla desktop | `1fr 320px`, gap `20px` |
| Header | 64 px de alto, sticky `top-0` |
| Escena desktop | Sticky `top-20` (80 px), alto `calc(100vh - 6rem)` (100vh − 96 px), `min-h-0` |
| Escena mobile | `min-h-[420px]`, sin sticky |
| Panel | Columna de 320 px; tarjetas `rounded-xl border border-line bg-panel p-4` |
| Índice | Sticky `top-16` (64 px), scroll horizontal sin barra visible |
| Footer | `border-t`, `px-4 py-5`, contenido `max-w-3xl` |

### 2.4 Scroll

- El scroll es del documento (no hay panel con scroll propio).
- El header queda fijo; la escena queda fija en desktop mientras se recorre el
  panel.
- Al tocar un ítem del índice se salta por ancla (`#panel-…`) con
  `scroll-mt-32` (128 px) para no quedar debajo del header/índice.
- Mobile: todo scrollea junto salvo header y barra inferior.

---

## 3. Header global

**Wrapper:** `components/editor/top-bar.tsx` → `components/layout/app-header.tsx`.

### 3.1 Desktop

| Zona | Contenido |
| --- | --- |
| Izquierda | Logo circular o iniciales; nombre del taller (`brandName` si existe, si no `baseName`). Todo linkea a `/editor`. |
| Centro | Tabs: **Editor**, **Mis enlaces**, **Perfil**. Activo: fondo acento 12 %, texto acento. |
| Derecha | Según plan + menú de cuenta. |

### 3.2 Estados de plan en el header

| Plan | Qué muestra |
| --- | --- |
| `free` | Botón **“Pasar a PRO · $precio”** (o “PRO” en mobile). Abre el paywall. |
| `pro` | Sin chip especial; el menú de cuenta muestra “Plan PRO”. |
| `pro_grace` | Botón ámbar **“Actualizá tu pago · N días”** → `/perfil#suscripcion`. |

### 3.3 Menú de cuenta

- Cabecera: nombre + etiqueta de plan (“Plan demo”, “Plan PRO”, “Pago pendiente”).
- Editor / Mis enlaces / Perfil.
- “Suscripción” solo para `pro` y `pro_grace`.
- “Cerrar sesión” en rojo.

### 3.4 Mobile

- Header arriba con marca y menú de cuenta (las tabs desaparecen).
- Barra inferior fija de 3 tabs con ícono + label; activo en acento.
- Safe area inferior respetada (`env(safe-area-inset-bottom)`).

---

## 4. Escena 3D (columna izquierda)

**Contenedor:** `<section>` con `relative overflow-hidden rounded-2xl border
border-line bg-[#1C1A19]`.

- **Desktop:** sticky, `top-20`, alto `calc(100vh - 6rem)`, `self-start`.
- **Mobile:** alto mínimo 420 px, sin sticky.
- **`StudioScene`:** carga lazy (`next/dynamic`, `ssr:false`). Mientras carga:
  ícono de caja pulsante + “Cargando escena 3D…” centrado.
- **Chip superior izquierdo:** “Estudio 3D” (fondo surface 90 %, blur).
- **Barra flotante inferior** (`AutoGiroBar`):
  - **“Girar 360°” / “Pausar”** — estado de dispositivo, no se persiste.
    Se pausa al interactuar con el lienzo. En la Tabla el botón no aparece
    (`spinEnabled=false`).
  - **“Ver grabado” / “Vista general”** — atajo de cámara. En Caja dice
    **“Ver estampado”**. Congela el giro en Termo al entrar.
  - La barra no bloquea la órbita: solo los botones capturan el puntero.
- **Guías de simetría:** se dibujan en la escena según los checkboxes de
  Medidas; nunca salen en exportes ni enlaces.
- **Desborde:** la escena muestra un overlay rojo pulsante sobre las guías
  afectadas cuando el arte se pasa.
- **Modo demo (`free`):**
  - Marca de agua “YunqueDeIdeas” cocida en el
    canvas WebGL (no es un overlay DOM).
  - Se bloquean `contextmenu` y `dragstart` sobre la escena.
- **Cámara/órbita:** arrastre para orbitar; zoom con rueda/pinch. No hay
  controles visibles fuera de la barra flotante.

---

## 5. Panel derecho

### 5.1 Índice sticky (`PanelNav`)

- Se genera según el producto activo.
- Es una tira horizontal con blur y borde; ítems de 12 px, activo en acento.
- Detecta la sección visible con `IntersectionObserver`
  (`rootMargin: -18% 0px -58% 0px`).
- Secciones e ids:

| Label | id | Cuándo aparece |
| --- | --- | --- |
| Producto | `panel-producto` | Siempre |
| Medidas | `panel-medidas` | Solo familia mate (incluye Torpedo) |
| Materiales | `panel-materiales` | Siempre |
| Diseño | `panel-diseno` | Siempre |
| Exportar | `panel-exportar` | Siempre |

### 5.2 Anatomía repetida de las tarjetas

Todas las tarjetas del panel comparten el mismo patrón visual:

```
┌─────────────────────────────────────────────┐
│ [icono 16 px acento]  ETIQUETA 11 px        │
│ Título 16 px semibold                       │
│ Descripción 12 px muted                     │
│                                             │
│ … controles …                               │
└─────────────────────────────────────────────┘
```

- Fondo `bg-panel`, borde `border-line`, radio `rounded-xl`, padding `p-4`.
- Encabezado de sección: 11 px, mayúsculas, tracking amplio, acento al 80 %.
- Títulos: 16 px semibold.
- Ayudas: 12 px `text-muted`; notas finas: 11 px `text-muted-soft`.

---

### 5.3 Sección **Producto**

**Contenedor:** tarjeta con `id="panel-producto"`.

| Elemento | Detalle |
| --- | --- |
| Eyebrow | `Producto` |
| Título | **“Elegí el modelo”** |
| Descripción | “El color, el grabado y la escala se conservan al cambiar de producto.” |
| Chip de guardado | Arriba a la derecha: **“Guardando…”** (acento) / **“Guardado HH:MM”** / **“Sincronizado”** (verde). También refleja el guardado del título. |
| Nombre del proyecto | Label “Nombre del proyecto”; input texto `maxLength=80`, placeholder “Producto · dd/mm”; helper “Se usa para ordenar tus proyectos en Mis enlaces.”; error inline “No pudimos guardar el nombre. Reintentá.” |
| Selector | `radiogroup` agrupado por categoría. |

#### Selector de producto

- Categorías visibles (solo si tienen productos):
  **Mates** (“Camionero, Imperial y mates térmicos”),
  **Termos** (“Acero, manija lateral y grabado”),
  **Vasos térmicos** (“Quencher y vasos con manija”),
  **Botellas** (“Bowling y Deportiva”),
  **Tablas de asado** (“Madera maciza con grabado láser”),
  **Cajas de presentación** (“Caja matera con tapa estampada”).
- Grilla de 2 columnas desde `sm`.
- Cada producto: tarjeta `role="radio"` con silueta SVG (56×64 px), nombre y
  descripción corta.
- Activo: borde y texto acento, fondo acento 10 %.
- Bloqueado por plan: opacidad 45 %, candado rojo; al clic abre el paywall.
  **Hoy los 13 productos son `pro:false`**, así que el candado está latente.
- Al cambiar de producto se conservan color, grabado y escala; al cruzar de
  familia la escala salta al default y el espejo se apaga en caja/tabla/caja
  bolsa.

**Productos actuales (13):**

| Categoría | Productos |
| --- | --- |
| Mates | Camionero, Imperial, Torpedo, Mate Recto Térmico, Mate Térmico de Acero Inoxidable |
| Termos | Termo Matero Media Manija, Termo Matero System |
| Vasos térmicos | Vaso Térmico Quencher |
| Botellas | Botella Térmica Bowling, Botella Deportiva con Pico y Mosquetón |
| Tablas de asado | Tabla de Asado |
| Cajas de presentación | Caja de Presentación Matera, Caja Bolsa Mate 15×15×15, Caja Bolsa Mate 21×21×12 |

#### Aviso offline

Debajo del selector, solo si el autosave quedó en borrador local:

> “Sin conexión. Tus cambios quedaron guardados en este dispositivo y se
> sincronizan al reconectar.”

---

### 5.4 Sección **Medidas**

Solo para familia **mate** (Camionero, Imperial, Torpedo y mates térmicos).
La sección no existe en termos, vasos, botellas, caja, tabla y caja bolsa.

#### 5.4.1 Mate estándar (`DimensionsCard`)

| Elemento | Detalle |
| --- | --- |
| Eyebrow | `Medidas` + ícono regla |
| Título | **“Ajustá la virola”** |
| Descripción | “Definí el diámetro exterior y el de la boca. Las métricas se recalculan al instante.” |
| Diámetro exterior | Rango dinámico; input numérico, steppers −/+, slider, flechas ↑/↓, sufijo “mm”; muestra “mín X · máx Y”. |
| Diámetro de la boca | Mismo patrón. |
| Chapa mínima | 4,0 mm; si el par no la cumple, se ajusta el otro valor y aparece aviso ámbar inline. |
| Métricas | Dos recuadros: **“Círculo central de grabado”** (acento) y **“Ancho de chapa plana”**, en mm con un decimal. |
| Guías de simetría | Tres `role="checkbox"` con punto de color: Bordes de Chapa (Ext e Int), Línea Central de Posición, Ejes Simétricos (12h y 6h). Nota: “Se guardan con el proyecto y nunca salen en los exportes ni en los enlaces.” |

Comportamiento: tipeo con debounce 200 ms; steppers/blur/Enter inmediatos;
texto inválido restaura el último válido.

#### 5.4.2 Torpedo (`TorpedoDimensionsCard`)

- Eyebrow: **“Medidas fijas”**.
- Título: **“Mate Torpedo”**.
- Texto: “Este producto reproduce el prototipo: sus medidas no cambian con los
  diámetros globales.”
- Cuatro recuadros: Diámetro exterior, Diámetro de la boca, Alto total y
  **Banda de grabado** (rango + desarrollo de la tira).
- Mismas guías de simetría, con “Bordes de la Banda (Boca y Brida)”.

---

### 5.5 Sección **Materiales**

Siempre presente, pero el componente cambia según la familia.

#### 5.5.1 Mate de madera / camionero / imperial / torpedo (`ColorPickerCard`)

| Bloque | Contenido |
| --- | --- |
| Eyebrow | `Materiales` |
| Título | **“Color y terminación”** |
| Descripción | “Elegí una terminación de la paleta o definí tu propio color.” |
| **Cuerpo** | 3 presets: Algarrobo / Madera, Calabaza / Suela, Cuero Negro. Color personalizado (muestra + HEX + selector nativo). “Restaurar” vuelve al default del producto: Algarrobo en Camionero y Cuero Negro `#141417` en Imperial/Torpedo. |
| **Virola** (o **Banda metálica** en Torpedo) | 3 presets: Alpaca / Plata, Acero Mate, Bronce Cálido. Color personalizado. “Restaurar Alpaca / Plata”. |
| **Indicador láser** | Recuadro con muestra de color y modo: “🔥 Quemado oscuro” o “✨ Destapado plateado”, con explicación. |

> Los bloques “Colores rápidos” y “Recientes” existen en el componente, pero
> están ocultos justo en los tres productos que usan esta tarjeta (Camionero,
> Imperial y Torpedo). En la práctica **hoy no se ven**; los mates térmicos usan
> `ThermoColorCard`. Quedan como código latente para otros productos de mate.

#### 5.5.2 Mates térmicos, termos, vaso y botellas (`ThermoColorCard`)

| Bloque | Contenido |
| --- | --- |
| Eyebrow | `Materiales` |
| Título | **“Color y terminación”** |
| Descripción | Color del cuerpo + acabado; el acero siempre lleva acabado metálico. |
| Color del cuerpo | Paleta de 8 colores según geometría, fila de recientes (no en térmicos), HEX editable con nombre comercial, reset. |
| Acabado | 3 botones: Mate Rugoso, Satinado, Metálico. Texto “Acabado vigente: …”. |

#### 5.5.3 Caja de presentación (`BoxColorCard`)

| Bloque | Contenido |
| --- | --- |
| Título | **“Color y estampado”** |
| Color del cartón | 5 presets (Negro, Carbón, Kraft, Grafito, Blanco), HEX libre, nombre comercial, reset. |
| Tinte del estampado | 4 botones: Auto, Dorado, Blanco, Original. Muestra el tinte vigente y una muestra de color. |

#### 5.5.4 Tabla de asado (`BoardWoodCard`)

| Bloque | Contenido |
| --- | --- |
| Título | **“Madera y grabado”** |
| Madera | 5 maderas en grilla de 5, con muestra de veta y nombre. Muestra el tono de quemado. |
| Intensidad de quemado | Slider 35–100 % (default 85 %) con extremos “suave / profundo”. |
| Posición del grabado | Sliders X/Y (−100…100) + “Centrar”; nota sobre la canaleta antiderrame. |

#### 5.5.5 Caja bolsa (`MateBoxCard`)

| Bloque | Contenido |
| --- | --- |
| Título | **“Color y acabado”** |
| Modo de aplicación | 2 botones: **Grabado Láser** (ícono llama) y **Sticker Color** (ícono sticker), con descripción del modo. |
| Color del cartón | 6 presets, color libre (nativo + HEX), nombre, reset a Kraft. |
| Color de la manija | 6 presets, color libre, nombre, reset a negro. |
| Intensidad / opacidad | Slider 35–100 %; extremos cambian de label según modo. |
| Posición del diseño | Sliders X/Y + “Centrar”; nota con el área útil y margen. |

---

### 5.6 Sección **Diseño**

Contiene siempre `DesignCard`; además:
- `ImperialDesignCard` si el producto es **Imperial**.
- `TorpedoDesignCard` si el producto es **Torpedo**.

#### 5.6.1 `DesignCard` — “Tu arte en el producto”

| Bloque | Detalle |
| --- | --- |
| Eyebrow | `Diseño` |
| Título | **“Tu arte en el producto”** |
| Descripción | Cambia según familia (mate / termo / caja / tabla / caja bolsa). |
| **A. Archivo** | Botón **“Subir archivo”** (SVG, PNG, WebP), chip con nombre + formato + quitar, errores inline, vista cenital del anillo en mates (`EngravingPreview`), texto de estado vacío según producto. |
| **B. Rotación** | Slider 0–360° paso 0.5°, campo numérico con “°”, presets según producto (mate 0/90/180/270; termo bordes/centro; caja y tabla los suyos), imán ±4° en mates, “Reset”, espejo (mate/térmico), posición vertical + grabado invertido en termo. En caja/tabla la rotación es 2D y no hay imán ni espejo; en caja bolsa no hay rotación. |
| **C. Tamaño / escala** | Badge de estado (“Sin diseño”, “Midiendo trazado…”, “Dentro de zona segura”, “⚠ Fuera…”), banner de desborde, slider de escala, campo “%”, presets de escala por producto. |

Notas de diseño del bloque:
- La vista previa del anillo mide 116 px (174 px en Torpedo) y se dibuja a 2×.
- El banner de desborde distingue ámbar (leve) de rojo (severo, ≥ 2 mm).
- El texto de ayuda de la escala cambia por familia y explica qué significa 100 %.

#### 5.6.2 `ImperialDesignCard` — “Cuero y banda metálica”

Dos sub-tarjetas internas:

1. **Cuerpo de cuero**: cargar diseño, chip, error, modo (Envolvente 360° /
   Logo central / Mosaico), profundidad del grabado hundido (0.008–0.045;
   categorías Suave / Media / Media-Alta / Profunda), suavizado de unión
   trasera, posición X/Y, escala, rotación, espejo, “Centrar posición”,
   acabado (Bajorrelieve oscuro / Grabado claro), “Restablecer”.
2. **Banda metálica**: cargar imagen, chip, error, espejo, acabado
   (Cincelado / Relieve limpio), repetición 1–8×, profundidad de relieve
   (0.005–0.045), “Restablecer”.

El cuerpo de cuero usa el compositor compartido `lib/leather-engraving.ts`:
bisel 2 px + oclusión 5 px + sombreado por pendiente, mapas de color, altura y
rugosidad. La altura alimenta `bumpMap` y `displacementMap` (bias negativo) y
la malla del cuerpo se subdivide 160×320 para que el hundimiento no facetee.
El `bumpScale` conserva el factor adimensional del prototipo (el relieve de
superficie no se convierte a mm) y las texturas usan anisotropía máxima: así
el grano y el bisel del grabado no se ven blandos al mirar el cuerpo de
perfil. Los ajustes (incluida la profundidad) persisten con el proyecto; la
imagen es de sesión.

#### 5.6.3 `TorpedoDesignCard` — “Cuerpo de cuero”

- Cargar diseño, chip, error.
- Modo (Envolvente 360° / Logo / Mosaico).
- Profundidad del grabado hundido (0.008–0.045; mismas categorías que el
  Imperial).
- Suavizado de unión, posición X/Y, escala, rotación, espejo, “Centrar
  posición”, acabado. Sin banda: la banda se controla en `DesignCard`.
- Comparte el compositor `lib/leather-engraving.ts` y la malla 160×320 del
  cuerpo para el displacement del grabado.

---

### 5.7 Sección **Exportar**

Tarjeta con borde y fondo acento suave para destacarla.

| Elemento | Detalle |
| --- | --- |
| Eyebrow | `Exportar` |
| Título | **“Llevá tu diseño al cliente”** |
| Descripción | “Descargá una foto en alta calidad, generá la ficha técnica o compartí una propuesta interactiva.” |
| Acción 1 | **“Descargar foto HD”** — ícono cámara; variante outline; candado si no tiene `export.hd`. |
| Acción 2 | **“Generar ficha técnica”** — ícono descarga; outline; candado si no tiene `export.hd` (pero **abre el modal igual**, el server decide). |
| Acción 3 | **“Compartir con tu cliente”** — ícono link; **primario**; candado si no tiene `links.generate`. |
| Pie | Free: “Las descargas y los enlaces para clientes están disponibles en Plan PRO.” PRO: “La ficha y el enlace quedan guardados en Mis enlaces.” |
| Feedback | `actionHint` arriba de la tarjeta: “Foto HD descargada ✓” o error de export. |

---

## 6. Banners, avisos y feedback de la shell

| Aviso | Cuándo | Tono | Posición / copy |
| --- | --- | --- | --- |
| Proyecto no disponible | `?project=` inválido, ajeno o inexistente | Ámbar | Sobre el `<main>`: “Ese proyecto no está disponible. Abrimos tu último proyecto guardado.” |
| Proyecto archivado | `editable_cleared_at` presente | Info (azul) | Sobre el `<main>`: “«Título» ya no se puede editar. El historial de enlaces y respuestas sigue disponible.” + link “Ver el historial”. |
| Error al restaurar diseño | Falló la descarga del original firmado | Ámbar | “No pudimos recuperar el diseño guardado. Volvé a cargar el archivo en la sección «Diseño» para seguir editando.” |
| Perfil incompleto | No hay fila en `users` | Ámbar | Dentro del panel, arriba de Producto: “Completá tu perfil para que tus fichas lleven tu marca.” + “Ir a Perfil”. |
| Sin conexión | `offlineDraft` | Ámbar | Dentro de Producto, debajo del selector. |
| Error de título | Falló el PATCH | Rojo | Debajo del input: “No pudimos guardar el nombre. Reintentá.” |
| Feedback de export | `actionHint` | Acento | Entre Diseño y Exportar. |
| Desborde | El arte no entra | Ámbar / rojo | Badge + banner dentro de Diseño. |

---

## 7. Capa de modales

Todos son `role="dialog"`, `aria-modal="true"`, fondo `bg-black/60` con blur y
`z-50`. El foco se encierra con `useDialogFocus` (Tab/Shift+Tab, Escape,
restauración de foco y bloqueo de scroll).

### 7.1 Orden de apilado

1. **Ficha técnica** (`QuoteModal`) — se abre desde Exportar.
2. **Enlace comercial** (`LinkModal`) — se abre desde Exportar o desde la Ficha;
   queda **encima** de la Ficha.
3. **Confirmación de desborde** — se abre desde Foto HD o desde el publish del
   enlace; queda encima de ambos.
4. **Paywall** — al tope; lo abren la Ficha/Enlace ante un 402, los candados y
   las acciones del header.

### 7.2 Ficha técnica (`QuoteModal`)

**Tamaño:** `max-w-4xl`, radio 2xl, alto máximo `calc(100vh - 160px)` con scroll
interno.

```
┌──────────────────────────────────────────────────────────────┐
│ [logo/iniciales] Taller            [Actualizado 12:34] [⟳][X]│
│ FICHA DEL PRODUCTO                                           │
├──────────────────────────────────────────────────────────────┤
│ ┌──────────────────────┐  ┌───────────────────────────────┐  │
│ │ Render HD            │  │ OBSERVACIONES        12/280   │  │
│ │ (sin guías/marca)    │  │ [textarea]                    │  │
│ │                      │  │ “sin capturar” si cambió      │  │
│ └──────────────────────┘  └───────────────────────────────┘  │
│                                                              │
│ PRODUCTO                                                     │
│ [Modelo] [Medidas] [Superficie] [Modo]                       │
│ GRABADO                                                      │
│ [Escala] [Rotación/Posición] [Margen]                        │
│ ACABADOS                                                     │
│ [Virola/Acabado] [Color / Cuerpo]                            │
│                                                              │
│ [aviso de desborde + confirmar]                              │
│ ─────────────────────────────────────────────────────────── │
│ [Descargar ficha PNG] [Descargar PDF A4] [Compartir] [WA]    │
└──────────────────────────────────────────────────────────────┘
```

| Zona | Detalle |
| --- | --- |
| Header | Logo o iniciales; nombre del taller; “FICHA DEL PRODUCTO”; badge “Actualizado a las HH:MM”; botón **Actualizar**; cerrar. |
| Render | Imagen HD del snapshot; placeholder con cámara pulsante mientras carga. |
| Observaciones | Textarea 1–280, contador, chip “Observaciones sin capturar” si hay cambios sin actualizar. |
| Grilla | Hasta 9 tarjetas según familia: Modelo, medidas, grabado, margen, acabados. En Imperial y Camionero se oculta “Margen”. |
| Desborde | Si el snapshot tiene desborde, aparece el aviso y los CTA “Exportar de todas formas / Volver a ajustar”. |
| Pie | Estados de error/flash/hint; **Descargar ficha (PNG)** (primario), **Descargar PDF (A4)**, **Compartir con tu cliente**, **Enviar por WhatsApp**. Candado en free. Texto de plan. |

La ficha es un **snapshot inmutable**: los cambios de la escena no la modifican
hasta pulsar “Actualizar”. Las observaciones viven en la sesión de la shell.

### 7.3 Enlace comercial (`LinkModal`)

**Tamaño:** `max-w-lg`, `max-h-[85vh]` con scroll.

#### Estado inicial (borrador)

```
┌──────────────────────────────────────────────┐
│ Compartir con tu cliente                 [X] │
│ Cada publicación crea una versión nueva …    │
│                                              │
│ [Se publica el diseño actual con …]          │
│ [Propuestas esperando respuesta      3/15]   │
│ [aviso de tope / blocker]                    │
│ Nombre de esta propuesta                     │
│ [input]                                      │
│ [Publicar versión nueva]                     │
│                                              │
│ VERSIONES DE ESTE PROYECTO (3) · nueva primero│
│ #3  Título  /v/…  [VIGENTE]  vence …  [⧉][🗑]│
│ #2  Título  …     [APROBADO] …               │
└──────────────────────────────────────────────┘
```

- Contador de propuestas activas / 15; aviso al llegar al tope.
- Blocker si falta guardado o diseño.
- Nombre de propuesta (`maxLength=80`, default “Producto · DD/MM”).
- Botón primario **“Publicar versión nueva”**.

#### Estado resultado

- “Enlace listo · versión N · Título”.
- URL + **Copiar enlace**.
- **Enviar por WhatsApp** (primario, `wa.me/?text=` con el mensaje pre-armado).
- Texto de ayuda: WhatsApp abre el selector de contactos; el número del perfil
  es destino de la aprobación, no de este envío.
- Vista previa del mensaje con saltos de línea.
- “Vigente 48 h · vence … (faltan …)”.
- **Publicar otra versión** y **Abrir vista del cliente**.

#### Lista de versiones

- Título “Versiones de este proyecto (N) · nueva primero”.
- Cada fila: número, título, path corto, badge de estado, “vence …”,
  conteo de aprobaciones, copiar, eliminar.
- Badges: `VIGENTE`, `POR VENCER`, `APROBADO` (sin variante), `VENCIDO`
  (legacy), `RECHAZADO` (legacy).
- Chip `CON OBSERVACIÓN` y `<details>` con el texto, fecha, canal y estado del
  email.
- Borrado con confirmación inline.

### 7.4 Confirmación de desborde

- `max-w-md`, borde ámbar, ícono de alerta.
- Texto exacto según producto.
- Dos botones: el CTA del llamador y “Volver a ajustar”.
  - Foto HD: “Exportar de todas formas / Volver a ajustar”.
  - Enlace: “Publicar de todas formas / Volver a ajustar”.

### 7.5 Paywall

- `max-w-md`, borde acento.
- Eyebrow “PLAN PRO”; título display “Llevá las ventas de tu taller al
  siguiente nivel”.
- Lista de beneficios con íconos.
- Precio grande + “por mes · ARS” (o “Buscando precio…”, o error).
- Flujo de checkout/email; nota legal de suscripción.
- Se abre por: CTA del header, candados, producto bloqueado, 402 de ficha o
  enlace, y `?paywall=1`.

---

## 8. Footer

- `border-t`, `px-4 py-5`.
- `LegalFooter variant="compact"`: Términos, Privacidad, Defensa del
  Consumidor + botones “Arrepentimiento” y “Baja de Servicio”.
- Firma centrada: “MOCAP 3D · Simulador de mates”.
- En mobile queda por encima de la barra inferior gracias al padding del main.

---

## 9. Responsive: breakpoints y cambios

| Breakpoint | Qué cambia |
| --- | --- |
| Base (< 640) | Una columna; escena 420 px; selector de producto a 1 columna; barra inferior de 3 tabs; header sin tabs. |
| `sm` (≥ 640) | Selector de producto a 2 columnas; algunos botones del header muestran texto completo. |
| `md` (≥ 768) | Tabs del header visibles; barra inferior oculta; grillas de la ficha pasan a 3–4 columnas. |
| `lg` (≥ 1024) | Aparece la grilla de 2 columnas (escena + panel 320 px); escena sticky; panel al costado; `pb-8`. |

---

## 10. Sistema visual que usa la pantalla

### 10.1 Paleta (tema oscuro único)

| Token | HEX / valor | Uso |
| --- | --- | --- |
| `background` | `#2B2927` | Fondo general. |
| `surface` | `#383532` | Tarjetas, inputs, modales. |
| `surface-soft` | `#322F2C` | Bloques internos. |
| `panel-soft` | `#232120` | Header y barra inferior. |
| `panel-raised` | `#433F3C` | Hover de superficies. |
| `foreground` | `#F4F1EA` | Texto principal. |
| `muted` | `#B5AFA6` | Texto secundario. |
| `muted-soft` | `#A39C93` | Texto terciario / ayudas. |
| `muted-strong` | `#D8D2C9` | Texto intermedio. |
| `line` | `rgba(244,241,234,.10)` | Bordes. |
| `line-strong` | `rgba(244,241,234,.18)` | Bordes hover. |
| `accent` | `#C97A4A` | Acento cobre. |
| `accent-strong` | `#B36638` | Hover primario. |
| `success` | `#34D399` | Guardado, aprobado, dentro de zona. |
| `warning` | `#FBBF24` | Desborde leve, avisos, pago pendiente. |
| `danger` | `#F87171` | Errores, eliminar, desborde severo. |
| `info` | `#93C5FD` | Proyecto archivado, observación. |

- Fondo del lienzo 3D: `#1C1A19` (más oscuro que el fondo general).
- No hay tema claro; el único modo claro es la impresión legal.

### 10.2 Tipografía

| Rol | Fuente / tamaño |
| --- | --- |
| UI general | Plus Jakarta Sans (`--font-sans`). |
| Display | Fraunces (`--font-display`) solo en títulos de paywall. |
| Título de tarjeta | 16 px semibold. |
| Eyebrow | 11 px semibold, mayúsculas, tracking `.14–.18em`. |
| Descripción | 12 px, line-height relajado. |
| Nota fina | 11 px. |
| Botones | 14–16 px semibold. |
| Modal Enlace | Escala más grande (16 px base) que el panel. |

### 10.3 Botones

- Radios `rounded-lg`; alto 36 (`sm`), 40 (`md`), 44 (`lg`).
- `primary`: fondo acento, texto marfil, sombra suave.
- `outline`: borde line-strong, hover acento.
- `ghost`: texto muted, hover fondo sutil.
- Todos: `active:scale(.98)`, foco con ring acento.
- Iconos Lucide de 14–16 px; dentro de botones, gap 8 px.

### 10.4 Patrones de interacción

- **Sliders** nativos con `accent-accent`.
- **Steppers** ± con borde.
- **Swatches** circulares de 20–28 px con ring cuando están activos.
- **Campos HEX** monoespaciados, 7 caracteres, validación al tipear.
- **Presets** como botones/radios con borde acento cuando están activos.
- **Checkboxes** nativos o `role="checkbox"` custom.
- **Confirmaciones destructivas** inline (no `confirm()` del navegador).

---

## 11. Matriz de producto: qué panel ve cada uno

| Producto | Medidas | Materiales | Diseño extra | Escena / cámara |
| --- | --- | --- | --- | --- |
| Camionero | Estándar | Mate (sin rápidos ni recientes) | — | 360°, espejo, anillo cenital, “Ver grabado”. |
| Imperial | Estándar | Mate (sin rápidos ni recientes) | `ImperialDesignCard` | Ídem. |
| Torpedo | Fijas | Mate (banda; sin rápidos ni recientes) | `TorpedoDesignCard` | Ídem + vista previa en tira. |
| Mate Recto Térmico | No | Thermo | — | Arco limitado por manija, offset vertical, espejo, invertido. |
| Mate Térmico Acero | No | Thermo | — | Ídem. |
| Termo Media Manija | No | Thermo | — | Arco libre / manija; offset vertical; invertido. |
| Termo System | No | Thermo | — | Ídem. |
| Vaso Quencher | No | Thermo | — | Arco libre de 324° (manija bloquea un lado). |
| Botella Bowling | No | Thermo | — | Frente fijo; presets de borde. |
| Botella Deportiva | No | Thermo | — | Frente fijo; presets de borde. |
| Caja de Presentación | No | Box | — | Rotación 2D, sin espejo, “Ver estampado”. |
| Tabla de Asado | No | Board | — | Rotación 2D, X/Y, sin espejo, sin auto-giro. |
| Caja Bolsa 15×15×15 | No | MateBox | — | Sin rotación ni espejo; X/Y en Materiales. |
| Caja Bolsa 21×21×12 | No | MateBox | — | Ídem. |

Todos los productos son `pro:false` hoy: el candado del catálogo está latente.

---

## 12. Estados y persistencia

### 12.1 Guardado

- No hay botón “Guardar”.
- Cada cambio marca `dirty`.
- Autosave con **debounce 2 s**, last-write-wins, upsert en `projects.state`.
- Si falla: borrador en `localStorage`, banner offline y reintentos con backoff
  1/2/4/8/16/30 s; al volver online fuerza un intento.
- Un proyecto nuevo se crea en el primer autosave y la URL pasa de
  `/editor?nuevo=1` a `/editor?project=<id>`.
- El borrador local solo pisa si es del mismo proyecto y más nuevo.

### 12.2 Título

- Input controlado en la shell; normaliza espacios al perder foco.
- Vacío → default “Producto · DD/MM”.
- PATCH a `/api/projects/{id}/title` con debounce 700 ms.
- Si el PATCH vuelve después de “Nuevo diseño”, se ignora.

### 12.3 Enlace activo para la ficha

- Al abrir la ficha y al cerrar el modal de enlace se consulta
  `/api/links?projectId=…`.
- Se toma la primera versión vigente (la más nueva sin expirar).
- Se pasa a la ficha como `linkId` + `linkTitle` (passthrough al DNA).

### 12.4 Precio

- La shell pide `/api/config/pricing` al montar.
- `priceText` alimenta el header y el paywall; si falla, el paywall muestra
  “No pudimos cargar el precio…”.

### 12.5 Estados del store que alimentan la UI

| Campo | Dónde se ve |
| --- | --- |
| `mateModel` | Selector, tarjetas condicionales, escena. |
| `extDiameter` / `intDiameter` | Medidas, escena, overflow. |
| `guidesState` | Checkboxes y guías de la escena. |
| `bodyPreset` / `metalPreset` / `bodyColor` / `virolaColor` | Materiales mate. |
| `recentColors` | Filas “Recientes”. |
| `design` (scale, rotation, mirror) | Diseño y escena. |
| `thermo` / `box` / `board` / `matebox` | Sus tarjetas de Materiales y Diseño. |
| `imperialBody/Band`, `torpedoBody` | Tarjetas extra y escena. |
| `designAsset` | Chip de archivo, overflow, demo usada, publish. |
| `imperialBodyAsset` / `imperialBandAsset` / `torpedoBodyAsset` | Chips de sus tarjetas. |
| `inkEnvelope` / `inkScanDegraded` | Badge de margen y “Detección aproximada”. |
| `projectId` | Autosave, ficha, enlace, URL. |
| `dirty` / `lastSavedAt` / `offlineDraft` | Chip de guardado y banner offline. |

---

## 13. Inventario de controles (checklist de paridad)

Si el rediseño mueve o colapsa secciones, estos controles deben seguir
existiendo en algún lugar:

### Producto
- [ ] Chip de estado de guardado.
- [ ] Nombre del proyecto editable.
- [ ] Selector de 13 productos por categoría.
- [ ] Estado bloqueado por plan.
- [ ] Aviso offline.

### Medidas
- [ ] D_ext (input, steppers, slider, teclado).
- [ ] D_int (input, steppers, slider, teclado).
- [ ] Aviso de chapa mínima / rango.
- [ ] Métricas calculadas.
- [ ] 3 guías de simetría.
- [ ] Variante Torpedo con medidas fijas.

### Materiales
- [ ] Presets de cuerpo.
- [ ] Color libre de cuerpo (HEX + selector nativo).
- [ ] Presets de virola/banda.
- [ ] Color libre de virola/banda.
- [ ] Colores rápidos / recientes (solo donde aplica).
- [ ] Indicador de quemado láser.
- [ ] Paleta y acabado de termo.
- [ ] Cartón y tinte de caja.
- [ ] Madera, quemado y X/Y de tabla.
- [ ] Modo, cartón, manija, intensidad y X/Y de caja bolsa.

### Diseño
- [ ] Subir/reemplazar/quitar archivo.
- [ ] Error de archivo conservando el último válido.
- [ ] Vista cenital del anillo (mates).
- [ ] Rotación (slider, campo, presets, imán, reset).
- [ ] Espejo (donde aplica).
- [ ] Offset vertical e invertido (termo).
- [ ] Escala (slider, campo, presets).
- [ ] Badge y banner de desborde.
- [ ] Diseño Imperial (cuerpo + banda).
- [ ] Diseño Torpedo (cuerpo).

### Exportar
- [ ] Foto HD.
- [ ] Ficha técnica (PNG/PDF).
- [ ] Enlace comercial.
- [ ] Candados y copy de plan.
- [ ] Feedback de éxito/error.

### Shell
- [ ] Aviso de proyecto no disponible / archivado.
- [ ] Error de restauración de diseño.
- [ ] Aviso de perfil incompleto.
- [ ] Header con navegación, plan y cuenta.
- [ ] Footer legal.
- [ ] Modales y orden de apilado.

---

## 14. Contratos funcionales que un rediseño no debería romper

1. **El plan se decide server-side.** Los candados del cliente son solo
   affordance; el 402 real llega del servidor.
2. **La ficha es un snapshot inmutable.** No se actualiza sola con la escena.
3. **El autosave no tiene botón.** Cualquier rediseño debe conservar el guardado
   automático y el aviso de estado.
4. **El nombre del proyecto se guarda aparte del estado** (PATCH propio).
5. **“Nuevo diseño” no reusa el proyecto anterior** y actualiza la URL al crear.
6. **Un proyecto archivado no se reabre**; solo se ofrece el historial.
7. **El enlace publicado congela el estado** y vive 48 h; la ficha solo toma el
   enlace vigente.
8. **Los modales se apilan en orden** Ficha → Enlace → desborde → Paywall.
9. **El modo demo** mantiene marca de agua, bloqueo de descarga DOM y límites de
   export.
10. **Los avisos de desborde** deben seguir bloqueando/confirmando export y
    publish.
11. **Accesibilidad:** diálogos con foco encerrado, Escape, `aria-label` en
    sliders/inputs, `role=radiogroup` en el catálogo, `role=checkbox` en guías.
12. **Mobile:** la barra inferior no debe tapar el último control; el contenido
    necesita padding inferior.

### Lo que sí es libre para el rediseño

- Colapsar/expandir secciones, cambiar el orden de las tarjetas, pasar de panel
  apilado a tabs/acordeón, mover el índice a otra posición.
- Cambiar la escena por una vista fija o ampliada, siempre que se conserve el
  acceso a órbita, giro y “Ver grabado”.
- Reagrupar Materiales y Diseño, unificar patrones entre familias.
- Cambiar tipografía, tamaños, radios y densidad (manteniendo contraste y
  objetivos táctiles).
- Reemplazar el header por otra navegación, si se conservan las tres
  destinations y el estado de plan.
- Rediseñar los modales, si se conservan sus acciones y estados.

---

## 15. Puntos flojos observados (material para el rediseño)

1. **Catálogo largo:** 13 productos en 6 grupos siempre expandidos, sin búsqueda
   ni recientes; empuja el resto del panel hacia abajo.
2. **Metadatos diminutos:** muchas etiquetas de 11 px y ayudas de 10–11 px sobre
   fondo oscuro; el modal de enlaces usa 16 px y rompe la escala.
3. **Materiales inconsistente:** el mate tiene presets + HEX + reset (con
   bloques latentes de rápidos/recientes); las otras familias no replican el
   mismo patrón.
4. **Dos tarjetas de diseño en Imperial/Torpedo:** `DesignCard` (corona/banda) +
   tarjeta extra (cuerpo), con jerga distinta (“grabado” vs “diseño”).
5. **Guardado y título compiten:** el chip mezcla `dirty` con `titleSaving`;
   “Sincronizado” aparece aunque no haya habido guardado.
6. **Confirmación de desborde:** la acción segura (“Volver a ajustar”) es ghost y
   la riesgosa es outline; jerarquía invertida.
7. **Exportar:** los tres CTA comparten tamaño; el candado es mínimo y no hay
   precio inline.
8. **Escena no accesible:** el canvas no recibe foco ni permite órbita por
   teclado; no hay instrucciones visibles de “arrastrá para girar”.
9. **Objetivos táctiles chicos:** copiar/eliminar versión (12 px), quitar diseño
   (12 px), swatches de 28 px.
10. **Mobile:** la escena 420 px + el catálogo largo hacen que “Exportar” quede
    muy lejos del inicio; no hay acceso rápido a acciones.
11. **Índice sticky** con 5 ítems entra justo en desktop; en mobile se vuelve
    scroll horizontal sin indicador de más ítems.
12. **Modales enormes:** la ficha tiene mucho contenido y depende de scroll
    interno; en mobile el `max-h` y el teclado pueden complicar.

---

## 16. Mapa de archivos

| Función | Archivo |
| --- | --- |
| Página y datos server-side | `app/(editor)/editor/page.tsx` |
| Shell, estados y composición | `components/editor/editor-shell.tsx` |
| Header | `components/editor/top-bar.tsx`, `components/layout/app-header.tsx` |
| Índice del panel | `components/editor/panel-nav.tsx` |
| Selector de producto | `components/studio/product-selector.tsx` |
| Medidas de mate | `components/studio/dimensions-card.tsx` |
| Medidas de Torpedo | `components/studio/torpedo-dimensions-card.tsx` |
| Materiales de mate | `components/studio/color-picker-card.tsx` |
| Materiales de termo | `components/studio/thermo-color-card.tsx` |
| Materiales de caja | `components/studio/box-color-card.tsx` |
| Materiales de tabla | `components/studio/board-wood-card.tsx` |
| Materiales de caja bolsa | `components/studio/matebox-card.tsx` |
| Diseño principal | `components/studio/design-card.tsx` |
| Vista cenital | `components/studio/engraving-preview.tsx` |
| Diseño Imperial | `components/studio/imperial-design-card.tsx` |
| Diseño Torpedo | `components/studio/torpedo-design-card.tsx` |
| Escena 3D | `components/studio/studio-scene.tsx` |
| Barra de giro/cámara | `components/studio/auto-giro-bar.tsx` |
| Ficha técnica | `components/quote/quote-modal.tsx` |
| Enlace comercial | `components/links/link-modal.tsx` |
| Paywall | `components/paywall/paywall-modal.tsx` |
| Footer legal | `components/legal/legal-footer.tsx` |
| Estado del editor | `lib/store/editor.ts` |
| Autosave | `lib/projects/use-autosave.ts`, `lib/projects/persistence.ts` |
| Permisos | `lib/permissions.ts` |
| Catálogo | `lib/catalog.ts` |
| Tokens visuales | `app/globals.css` |

---

## 17. Preguntas para encarar la reestructuración

1. ¿El panel sigue siendo **apilado con índice**, pasa a **tabs** o a un
   **acordeón**? ¿Cuántas secciones querés que se vean a la vez?
2. ¿La escena 3D debe seguir **siempre visible y sticky** en desktop, o preferís
   un **layout de dos pasos** (elegir → previsualizar)?
3. ¿El catálogo de 13 productos necesita **búsqueda, filtros o colapso**? ¿Los
   productos deberían tener **miniaturas 3D** en vez de siluetas?
4. ¿Materiales y Diseño se pueden **unificar** en una sola sección con
   sub-bloques, o preferís separar “producto” de “arte”?
5. ¿Qué acciones querés **siempre visibles** (Exportar / Enlace) y cuáles pueden
   vivir en un menú o barra fija?
6. ¿El rediseño es **solo desktop** o hay que priorizar mobile? En mobile, el
   catálogo y las acciones compiten por el primer scroll.
7. ¿Mantenemos el **tema oscuro grafito/cobre** o el rediseño propone otra
   identidad?
8. ¿La ficha técnica se mantiene como **modal** o pasa a **página/panel
   dedicado**? Es el overlay con más contenido.
9. ¿El estado de guardado se muestra **global** (header) o dentro de la tarjeta
   Producto?
10. ¿Los avisos (archivado, sin conexión, perfil incompleto) van en **banner
    superior**, **toast** o **inline** en la sección que corresponde?
