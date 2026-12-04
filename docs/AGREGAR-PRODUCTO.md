# Guía maestra: agregar un producto al catálogo

> **Para qué sirve:** transformar un prototipo HTML (Three.js) en un producto real del catálogo,
> sin re-leer todo el proyecto en cada sesión.
>
> **Para quién:** para la IA que implementa y para el titular que aporta el prototipo y las decisiones.
>
> **Estado de este documento:** catálogo verificado contra `lib/catalog.ts` (`CATALOG_VERSION = 11`,
> 13 productos); el resto de los contratos, contra el commit `1f4cecf`.
> Si el código cambió, **manda el código**; actualizá esta guía cuando encuentres una diferencia.
>
> **Regla de oro:** el HTML es una referencia visual y funcional. **No se copia literal**: se traduce
> al contrato del catálogo (mm, Y arriba, base en 0, frente +Z, estado persistible, tests).

---

## 0. Cómo usar este documento

### 0.1 Si sos la IA

1. Leé este documento **completo** antes de tocar código.
2. Completá la **Ficha de producto** (§3) con lo que saques del HTML.
3. Hacé **todas las preguntas bloqueantes juntas** (§2.3), en un solo mensaje.
4. Esperá las respuestas o un “avanzá con los defaults”.
5. Implementá la receta de §8, en orden.
6. Actualizá tests y corré typecheck / test / build.
7. Cerrá con el checklist de §11 y un resumen de decisiones.

No hace falta que leas todo el repositorio. Usá el mapa de §6 y el cheat sheet de §6.3:
buscá el símbolo exacto y leé solo ese archivo o esa sección.

### 0.2 Si sos el titular

1. Pasá el HTML del prototipo.
2. Si tenés fotos, renders o medidas, pasalas también.
3. Respondé el cuestionario de §2.3 (o decí “usá los defaults”).
4. Revisá la Ficha de producto antes de que la IA codifique.
5. Al final, hacé el QA visual de §8.10.

### 0.3 Qué NO hacer

- No copiar el CSS/HTML del prototipo dentro de la app.
- No copiar el loop de animación ni la cámara tal cual: se traducen al motor del estudio.
- No incluir el SVG/PNG de ejemplo del prototipo como “Diseño Base”, salvo pedido explícito.
- No inventar medidas, colores ni comportamientos: si falta un dato, se pregunta.
- No romper productos existentes: los tests del catálogo y de persistencia son la red.

---

## 1. Qué significa “agregar un producto”

Un producto no es solo una malla 3D. Es un contrato de **10 capas**. Si falta una, el producto
está incompleto aunque “se vea” en la escena.

| # | Capa | Qué resuelve | Archivos típicos |
|---|------|--------------|------------------|
| 1 | **Catálogo** | id, label, categoría, familia, plan, spec, validación, silueta | `lib/catalog.ts` |
| 2 | **Módulo del producto** | paleta, defaults, normalizadores, superficie, tamaño, overflow, textos | `lib/<familia>.ts` |
| 3 | **Estado + persistencia** | claves propias en `projects.state`, setters, restore, normalización | `lib/store/editor.ts`, `lib/projects/persistence.ts` |
| 4 | **Compositor 2D** | recorte del asset, escala, rotación, tinte, canvas de impresión | `lib/compose-<familia>.ts` |
| 5 | **Geometría 3D** | builder procedural puro, en mm, base en Y=0 | `three/<familia>-builder.ts` |
| 6 | **Producto 3D compartido** | editor + visor, textura, drag, crossfade, dispose | `components/<familia>/<familia>-product.tsx` |
| 7 | **Editor UI** | color, acabado, escala, rotación, archivo, textos | `components/studio/*`, `components/editor/editor-shell.tsx` |
| 8 | **Ficha / Foto HD** | snapshot, tarjetas, render HD, vista cenital | `lib/quote/snapshot.ts`, `components/quote/*` |
| 9 | **Links / visor público** | payload congelado, normalización pública, escena del visor | `lib/links/*`, `app/api/links/route.ts`, `components/links/*` |
| 10 | **Tests + QA** | unitarios, typecheck, build, QA visual | `tests/unit/*` |

**Definición de producto terminado:** las 10 capas funcionan y el checklist de §11 está completo.

---

## 2. Protocolo de trabajo de la IA

### 2.1 Arranque (siempre)

```bash
git status --short
npm run typecheck
npm test
```

- Si hay cambios sin commitear del titular, **no los pises**: preguntá o trabajá alrededor.
- Si el baseline falla, reportalo antes de empezar.
- Leé el HTML del prototipo completo, no solo el `<script>`.

### 2.2 Cuándo preguntar (bloqueante)

Preguntá **antes de codificar** si:

- El producto no encaja claramente en `mate` ni en `thermo`.
- La superficie de impresión no es la corona de un mate ni el lateral de un cilindro.
- No está claro qué significa “100 %” (¿tapa completa? ¿con margen?).
- El HTML trae un diseño de ejemplo y no sabés si es demo o “Diseño Base”.
- Falta el nombre comercial, la categoría o el plan (FREE/PRO).
- No está claro qué vista debe usar la Ficha HD.
- El prototipo tiene controles que no existen en el estudio (espejo, offset, tinte, etc.).
- Hay medidas en unidades raras o contradictorias.

**No preguntes cosas que ya están en este documento o en el código.** Si el código ya tiene un
default claro, usalo y anotalo.

### 2.3 Cuestionario único (copiar/pegar)

> Hacé estas preguntas **en un solo mensaje**. Cada una con opciones y una recomendación.
> El titular puede responder “default” o “la recomendada”.

```text
Antes de implementar necesito cerrar estas decisiones de producto:

1. Identidad
   - Nombre comercial exacto:
   - id propuesto (kebab-case):
   - categoría (mates/termos/vasos/botellas/tablas/cajas/otra):
   - plan: FREE o PRO:
   - término visible: "Grabado" / "Estampado" / otro:

2. Geometría
   - ¿Qué formas construye el prototipo? (caja, cilindro, torno, extrusión, etc.)
   - Medidas externas en mm (alto × ancho × profundidad):
   - Espesores de pared / tapa:
   - ¿La unidad del prototipo es mm o hay un factor mm/unidad?

3. Superficie de impresión
   - ¿Dónde se imprime? (tapa, frente, lateral, corona, cara plana)
   - Medidas exactas del área imprimible en mm:
   - ¿Qué significa 100 %? (área completa, sin margen adicional)
   - ¿Hay zona bloqueada (manija, bisagra, borde)?

4. Comportamiento del diseño
   - Escala: mínimo / máximo / default / paso:
   - Rotación: rango, paso, presets:
   - ¿Es rotación 2D en el plano de la tapa o alrededor de un cilindro?
   - ¿Espejo? ¿Desplazamiento vertical/horizontal? (default: no)
   - ¿Tinte? (Auto/Dorado/Blanco/Original/otro)
   - ¿El tinte aplica solo a SVG o también a bitmaps?

5. Colores y materiales
   - Paleta comercial (nombre + HEX de cuerpo):
   - Color de estampado por preset (si aplica):
   - Acabado/PBR (rugosidad, metalness, cartón, plástico, etc.):

6. Ficha HD
   - Vista: cenital de la tapa / frontal / 3/4:
   - ¿Qué datos deben aparecer? (medidas, material, capacidad, etc.)

7. Enlace / visor público
   - ¿Qué datos ve el cliente? (modelo, medidas, color, acabado)
   - ¿El cliente puede girar? ¿Ve el estampado?
   - ¿Hay variantes o una sola opción?

8. Assets
   - ¿El SVG/PNG de ejemplo del HTML es solo demo? (default: excluir)
   - ¿Hay logo/foto de referencia?

9. Casos borde
   - ¿Qué pasa sin diseño? (producto liso)
   - ¿Qué pasa si el diseño se pasa del área?
   - ¿Hay que conservar el diseño al cambiar de producto?

10. Persistencia
   - ¿Qué claves propias necesita el producto además de design.scale/rotation?
```

### 2.4 Si el titular no responde

No inventes en silencio. Elegí el default documentado, **decilo explícitamente** y seguí:

- Familia nueva solo si la superficie no es cilíndrica ni de revolución.
- `100 %` = área imprimible completa, sin margen extra.
- Sin diseño = producto liso.
- El asset de ejemplo del HTML **no** se incluye.
- La Ficha HD usa la vista que mejor muestre la zona impresa.
- Si el diseño se pasa, se avisa y se permite exportar con confirmación (patrón `OverflowCheck`).

### 2.5 Reglas de oro de implementación

1. **Una sola fuente de verdad** por concepto: paleta, límites, normalizadores y textos viven en
   `lib/<familia>.ts`, no repartidos en componentes.
2. **El estado persistido es mínimo**: solo lo que el tallerista eligió. Lo derivado (asset,
   envolvente, medidas calculadas) es de sesión.
3. **Los componentes 3D reciben todo por props** si van a compartirse entre editor y visor.
4. **Los builders son puros**: reciben spec, devuelven geometría; no leen el store.
5. **Los normalizadores son tolerantes**: basura ⇒ default, nunca excepción.
6. **Los tests fijan los contratos**, no la implementación visual.
7. **No dupliques** el compositor del mate, del termo o de la caja: cada familia tiene el suyo,
   pero comparte los helpers puros (`trimAsset`, `normalizeRotation`, etc.).
8. **Todo en mm** en la capa 3D. La UI puede mostrar cm, pero el contrato es mm.

---

## 3. Ficha de producto (completar antes de codificar)

Copiá esta tabla en la respuesta o en un comentario del PR. Si un campo no aplica, poné “—”.

| Campo | Valor |
|---|---|
| Nombre comercial | |
| id (kebab-case) | |
| Categoría | |
| Plan | FREE / PRO |
| Familia | mate / thermo / nueva |
| Término visible | Grabado / Estampado |
| Formas del prototipo | |
| Medidas externas (mm) | |
| Espesores (mm) | |
| Unidad del prototipo | mm / factor |
| Superficie imprimible | |
| Medidas del área (mm) | |
| 100 % significa | |
| Zona bloqueada | |
| Escala (min/max/default/paso) | |
| Rotación (tipo/rango/paso/presets) | |
| Espejo | sí / no |
| Offset | sí / no |
| Tinte | Auto/Dorado/Blanco/Original/— |
| Tinte solo SVG | sí / no |
| Paleta (nombre + HEX) | |
| Color de estampado por preset | |
| PBR / material | |
| Cámara editor | 3/4 / frontal / otra |
| Cámara Ficha HD | cenital / frontal / 3/4 |
| Datos de Ficha | |
| Datos del visor | |
| Estado propio | |
| Asset de ejemplo | incluir / excluir |
| Casos borde | |

**Ejemplo completo:** ver Anexo C (Caja de Presentación).

---

## 4. Cómo leer el prototipo HTML

### 4.1 Qué extraer

| Qué buscar | Dónde suele estar | Qué guardar |
|---|---|---|
| Unidad / escala | `MM_PER_UNIT`, comentarios, medidas | factor mm/unidad |
| Geometría | `BoxGeometry`, `LatheGeometry`, `CylinderGeometry`, `ExtrudeGeometry`, `Shape` | formas, medidas, pivotes |
| Materiales | `MeshStandardMaterial`, `MeshPhysicalMaterial` | color, roughness, metalness, transmisión |
| Superficie de impresión | canvas, `CanvasTexture`, UV, `PlaneGeometry` | tamaño, orientación, 100 % |
| Cámara | `camera.position`, `lookAt`, `fov`, `OrbitControls` | dirección, target, distancia |
| Luces | `DirectionalLight`, `HemisphereLight`, `PointLight` | posiciones, colores, intensidades |
| Controles | `input type="range"`, `type="color"`, `type="file"`, botones | rangos, defaults, presets |
| Tinte | `source-in`, `globalCompositeOperation`, `fillStyle` | modos y colores |
| Diseño demo | función que dibuja el SVG de ejemplo | ¿es demo o base? |
| UI | textos, labels, secciones | terminología exacta |
| Loop | `requestAnimationFrame`, `renderer.render` | qué anima (giro, cámara) |

### 4.2 Traducción al contrato del proyecto

| Prototipo | Proyecto |
|---|---|
| Y arriba, base en el piso | Y arriba, base en `Y=0` |
| Frente mirando a cámara | Frente `+Z` (contrato del estudio) |
| Unidades de escena | mm absolutos |
| Canvas 2D pegado como textura | `CanvasTexture` + `compose...` + `composeEngravingHeightCanvas` |
| Rotación 2D en el plano de la tapa | `design.rotation` (grados, [0,360), paso 0.5) |
| Rotación alrededor del cilindro | `design.rotation` + `clamp...` al arco libre |
| `scale` 0–1 | `design.scale` en % (ej. 85) |
| Color de tinta fijo | `tint` + color de estampado del preset |
| Loop de auto-giro | `AutoSpin` del estudio (RPM del editor) |
| Cámara libre | `CameraDirector` + `OrbitControls` |
| Diseño demo | **no** se incluye; solo archivos del usuario |

### 4.3 Tabla de extracción (completar)

| Dato del prototipo | Valor crudo | Equivalente en el proyecto | Decisión |
|---|---|---|---|
| Alto total | | mm | |
| Ancho | | mm | |
| Profundidad | | mm | |
| Área imprimible | | mm × mm | |
| Escala default | | % | |
| Rotación default | | ° | |
| Colores | | HEX | |
| Cámara | | dirección / target | |
| Luces | | 4 focos del estudio | |

Si el prototipo usa una escala (por ejemplo `1 unidad = 36 mm`), **no** cambies los números del
prototipo: cambiá el factor y documentalo en el spec.

---

## 5. Decisión de arquitectura: familia existente o nueva

### 5.1 Árbol de decisión

```text
¿La superficie de impresión es un plano?
├── SÍ → familia NUEVA (ej. box). El compositor cilíndrico no sirve.
└── NO
    ├── ¿Es una superficie de revolución con grabado en la corona?
    │   └── SÍ → familia mate: agregar un MateShape (barato).
    └── ¿Es un cuerpo vertical con grabado lateral?
        ├── SÍ, mismo perfil que un termo/botella existente
        │   └── agregar ThermoGeometry + ThermoSpec (medio).
        └── SÍ, pero con geometría y controles propios
            └── nueva familia (caro) o evaluar reutilizar thermo con otra geometría.
```

### 5.2 Costos

| Caso | Costo | Qué se toca |
|---|---|---|
| Nuevo mate (perfil) | Bajo | `MateShape`, entrada de catálogo, silueta, tests |
| Nueva geometría thermo | Medio | `ThermoGeometry`, `ThermoSpec`, builder, producto compartido, paleta, tests |
| Nueva familia planar (caja, tabla) | Alto | Todo el stack: catálogo, estado, compositor, builder, UI, Ficha, links, visor |

### 5.3 Regla específica para productos planos

No metas una caja en `thermo`. El compositor de `thermo` envuelve el diseño en un cilindro y
repite a izquierda/derecha para cruzar la costura. Una tapa plana necesita:

- compositor 2D con rotación en el plano;
- geometría de caja/tapa;
- overlay plano sobre la tapa (no un cilindro);
- cámara cenital para la Ficha;
- estado propio de color/tinte;
- ramas propias en Ficha, links y visor.

---

## 6. Mapa del proyecto

### 6.1 Archivos por capa

| Archivo | Responsabilidad | Cuándo tocarlo |
|---|---|---|
| `lib/catalog.ts` | Registro, familias, specs, validación, siluetas, versión | Siempre |
| `lib/thermo.ts` | Paleta, estado, límites, superficie, overflow del termo | Si la familia es thermo |
| `lib/<familia>.ts` | Equivalente para la familia nueva | Siempre que sea familia nueva |
| `lib/store/editor.ts` | Estado zustand, setters, snapshot serializable | Siempre |
| `lib/projects/persistence.ts` | `defaultSnapshot`, `normalizeState`, restore/autosave | Siempre |
| `lib/design.ts` | `DesignState`, `DesignAsset`, rotación canónica, imán | Si cambia la semántica del diseño |
| `lib/design-raster.ts` | Raster 2048², medición de tinta | Si cambia la carga del archivo |
| `lib/overflow.ts` | Rango del mate, envolvente, `OverflowCheck` | Si la familia nueva necesita chequeo |
| `lib/compose-thermo-engraving.ts` | Compositor cilíndrico, `trimThermoAsset`, aspecto | Patrón para el compositor nuevo |
| `lib/compose-<familia>.ts` | Compositor 2D de la familia nueva | Siempre que sea planar |
| `three/thermo-builder.ts` | Geometrías procedurales del termo | Patrón para el builder nuevo |
| `three/<familia>-builder.ts` | Geometrías de la familia nueva | Siempre |
| `three/framing.ts` | Encuadres y distancia de cámara | Siempre |
| `components/thermo/thermo-product.tsx` | Producto 3D compartido editor/visor | Patrón para el producto nuevo |
| `components/<familia>/<familia>-product.tsx` | Producto 3D compartido de la familia nueva | Siempre |
| `components/studio/studio-scene.tsx` | Escena del editor, ramas por familia, cámara | Siempre |
| `components/studio/design-card.tsx` | Carga de archivo, rotación, escala, espejo, overflow | Siempre |
| `components/studio/thermo-color-card.tsx` | Paleta/HEX del termo | Patrón para la tarjeta nueva |
| `components/studio/<familia>-color-card.tsx` | Paleta/HEX de la familia nueva | Siempre |
| `components/editor/editor-shell.tsx` | Layout de tarjetas, Foto HD, Ficha, Enlace | Siempre |
| `lib/quote/snapshot.ts` | Snapshot inmutable de la Ficha | Siempre |
| `components/quote/ficha-render.ts` | Render HD y canvas de la Ficha | Siempre |
| `components/quote/quote-modal.tsx` | Modal de Ficha, tarjetas, render | Siempre |
| `components/quote/foto-hd.ts` | Export Foto HD (reusa `renderMateView`) | Si cambia el render |
| `lib/links/payload.ts` | Payload congelado del enlace | Siempre |
| `lib/links/view-shape.ts` | Normalización pública del visor | Siempre |
| `lib/links/asset-encode.ts` | Textura ≤300 KB y original ≤10 MB | Si cambia el canvas |
| `app/api/links/route.ts` | Publicación server-side, config desde DB | Siempre |
| `components/links/viewer-scene.tsx` | Escena 3D del visor público | Siempre |
| `components/links/client-viewer.tsx` | UI del visor, datos, acordeón | Siempre |
| `tests/unit/catalog.test.ts` | Lista exacta del catálogo y persistencia | Siempre |
| `tests/unit/<producto>.test.ts` | Test integral del producto nuevo | Siempre |

### 6.2 Orden de lectura recomendado (si necesitás contexto)

1. `lib/catalog.ts` (tipos + entrada + validación + silueta).
2. `lib/thermo.ts` (patrón de módulo de producto).
3. `lib/store/editor.ts` + `lib/projects/persistence.ts` (estado).
4. `lib/compose-thermo-engraving.ts` (patrón de compositor).
5. `components/thermo/thermo-product.tsx` (patrón de producto 3D).
6. `components/studio/studio-scene.tsx` (ramas y cámara).
7. `lib/quote/snapshot.ts` + `components/quote/ficha-render.ts` (Ficha).
8. `lib/links/payload.ts` + `lib/links/view-shape.ts` + `app/api/links/route.ts` (links).
9. `components/links/viewer-scene.tsx` + `client-viewer.tsx` (visor).
10. `tests/unit/quencher.test.ts` (patrón de test integral).

### 6.3 Cheat sheet de búsqueda

| Necesito encontrar | Buscá |
|---|---|
| Familias y categorías | `ProductFamily`, `ProductCategoryId`, `PRODUCT_CATEGORIES` |
| Entrada del catálogo | `RAW_CATALOG` |
| Validación | `isValidProduct`, `validateCatalog` |
| Helpers de familia | `isThermoProduct`, `resolveProduct` |
| Silueta de la card | `silhouetteOf` |
| Estado serializable | `EditorStateSnapshot` |
| Defaults de proyecto | `defaultSnapshot` |
| Normalización del jsonb | `normalizeState` |
| Snapshot para guardar | `snapshotOf` |
| Cambio de producto | `setMateModel` |
| Escala canónica | `setDesignScale` |
| Rotación canónica | `normalizeRotation` |
| Asset de sesión | `DesignAsset` |
| Compositor del termo | `composeThermoEngravingCanvas` |
| Producto 3D compartido | `ThermoProduct` |
| Escena del editor | `StudioScene` |
| Encuadre | `fitCameraDistanceMm`, `thermoFramingMm` |
| Ficha | `captureFichaSnapshot`, `FichaSnapshot` |
| Render HD | `renderMateView` |
| Payload del link | `buildLinkPayload`, `LinkMateConfigBlock` |
| Normalización pública | `buildPublicView` |
| Publicación | `buildMateConfigFromState` |
| Visor | `ViewerScene`, `ClientViewer` |

---

## 7. Contratos que hay que respetar

### 7.1 Catálogo (`lib/catalog.ts`)

Hoy:

```ts
export const CATALOG_VERSION = 8;
export type ProductFamily = 'mate' | 'thermo' | 'box';
export type ProductCategoryId =
  | 'mates' | 'termos' | 'vasos' | 'botellas' | 'tablas' | 'cajas';

export interface CatalogProductBase {
  id: string;
  label: string;
  description: string;
  pro: boolean;
  family: ProductFamily;
  category: ProductCategoryId;
}

export interface MateProduct extends CatalogProductBase {
  family: 'mate';
  category: 'mates';
  shape: MateShape;
}

export interface ThermoProduct extends CatalogProductBase {
  family: 'thermo';
  category: 'termos' | 'botellas' | 'mates' | 'vasos';
  thermo: ThermoSpec;
}

export type CatalogProduct = MateProduct | ThermoProduct;
```

Para una familia nueva, el patrón es:

```ts
export type ProductFamily = 'mate' | 'thermo' | 'box';

export interface BoxSpec {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  lidWidthMm: number;
  lidDepthMm: number;
  lidHeightMm: number;
  printWidthMm: number;
  printDepthMm: number;
  defaultScalePct: number;
  minScalePct: number;
  maxScalePct: number;
}

export interface BoxProduct extends CatalogProductBase {
  family: 'box';
  category: 'cajas';
  box: BoxSpec;
}

export type CatalogProduct = MateProduct | ThermoProduct | BoxProduct;
```

Checklist del catálogo:

- [ ] Agregar la familia a `ProductFamily`.
- [ ] Agregar la interfaz del spec y del producto.
- [ ] Agregar la entrada a `RAW_CATALOG` (id, label, description, `pro`, family, category, spec).
- [ ] Agregar `isValid<Familia>Product` y la rama en `isValidProduct`.
- [ ] Agregar `is<Familia>Product` y `resolve<Familia>Product` (o helper equivalente).
- [ ] Agregar la constante del id (ej. `BOX_MODEL_ID`).
- [ ] Agregar la rama en `silhouetteOf` (si no, cae en `product.shape` y explota).
- [ ] Bump `CATALOG_VERSION`.
- [ ] Actualizar `PRODUCT_CATEGORIES` si la categoría era “Próximamente”.
- [ ] Actualizar la lista exacta de ids en `tests/unit/catalog.test.ts`.

**Validación:** una entrada corrupta se descarta y se loguea; el catálogo nunca queda vacío.
La validación debe verificar medidas positivas, relaciones coherentes (ej. `min < default < max`,
`printWidth <= lidWidth`) y strings no vacíos.

**Silueta:** `silhouetteOf(product, { width=64, height=80, pad=6 })` devuelve `{ path, viewBox,
usedWidthPx }`. La card la usa como SVG. Si la familia nueva no tiene `shape`, **debe** tener su
rama antes del fallback de mate.

**Fallback:** `resolveProduct(id)` cae a `camionero` si el id no existe. `resolveMateModel(id)`
devuelve **solo mates**; no lo uses para la familia nueva.

### 7.2 Estado y persistencia

Hoy `EditorStateSnapshot` tiene:

```ts
{
  mateModel: string;
  extDiameter: number;
  intDiameter: number;
  guidesState: { bordes: boolean; centro: boolean; ejes: boolean };
  bodyPreset: string;
  metalPreset: string;
  bodyColor: string | null;
  virolaColor: string | null;
  recentColors: { body: string[]; virola: string[] };
  design: { rotation: number; scale: number; mirror: boolean };
  thermo: { offsetYPct: number; invert: boolean; finish: 'matte' | 'satin' | 'brushed' };
  linkDraft: StoredVariantRow[];
}
```

Para una familia nueva, agregá una clave propia:

```ts
box: { color: string | null; tint: 'auto' | 'gold' | 'white' | 'original' };
```

Y tocá **todos** estos lugares:

- [ ] `EditorStateSnapshot` (tipo).
- [ ] `useEditorStore` estado inicial.
- [ ] `restoreState` (normalizar la clave).
- [ ] `snapshotOf` (serializarla).
- [ ] `defaultSnapshot` (default).
- [ ] `normalizeState` (normalizarla; ver trampa de escala).
- [ ] Setters (`setBoxColor`, `setBoxTint`, etc.).
- [ ] `setMateModel` (cambio de producto y escala).
- [ ] `setDesignScale` (rango de la familia).
- [ ] `normalizeVariantRows` (familia del `linkDraft`).
- [ ] Tests de persistencia (igualdad exacta del objeto).

**Trampa de escala (crítica):** `normalizeDesignState` clampa al rango del **mate** `[70,110]`.
El termo ya la esquiva leyendo la escala **cruda** y aplicando `normalizeThermoScaleFor`. Cualquier
familia con otro rango (caja `20–100`, default `85`) debe hacer lo mismo:

```ts
const rawDesign = (raw as Record<string, unknown>).design;
const design = normalizeDesignState(rawDesign);
if (isBoxProduct(product)) {
  const rawScale =
    rawDesign !== null && typeof rawDesign === 'object' && !Array.isArray(rawDesign)
      ? (rawDesign as { scale?: unknown }).scale
      : undefined;
  design.scale = normalizeBoxScale(rawScale);
}
```

Si no, un 85 % se convierte en 70 % al recargar.

**Cambio de producto:** `setMateModel` hoy decide por `isThermoProduct` y por cambio de geometría.
Agregá la rama de la familia nueva:

```ts
const wasBox = isBoxProduct(previous);
const isBox = isBoxProduct(next);
const scale = isBox
  ? !wasBox ? next.box.defaultScalePct : prev.design.scale
  : isThermo
    ? ...
    : wasThermo || wasBox
      ? DEFAULT_DESIGN_STATE.scale
      : prev.design.scale;
```

La regla de producto: al cruzar de familia, se parte del default de la familia nueva; dentro de la
misma familia, se conserva la escala si el rango es compatible.

**Persistencia:** el asset del diseño **no** se persiste. Solo viven en `projects.state`:
`design.rotation`, `design.scale`, `design.mirror` y la clave propia de la familia. El asset se
re-carga a mano o se restaura desde el bucket `designs` al abrir el proyecto.

### 7.3 Pipeline de diseño

Contrato único:

```text
ESCALA → ESPEJO → ROTACIÓN
```

- `design.rotation`: canónica `[0°, 360°)`, paso `0.5°`; `360` se representa `0`.
- `design.scale`: porcentaje; el rango depende de la familia.
- `design.mirror`: booleano; solo si el producto lo admite.
- `DesignAsset.canvas`: 2048², contain-fit centrado, con transparencia.
- `DesignAsset.baseSideMm`: base congelada al cargar; el `100 %` multiplica esa base.
- `design-raster.ts`: `rasterizeDesignFile`, `measureInkEnvelopeMm`, `designKindOf`.
- El asset es de **sesión**: no va al jsonb.

Para un producto planar, la rotación es **2D en el plano de la tapa** (no alrededor de un cilindro).
No uses `clampThermoRotation` ni el arco libre: usá `normalizeRotation` y el chequeo de bbox rotado.

### 7.4 Superficie de impresión y overflow

Contrato de chequeo:

```ts
export interface OverflowCheck {
  status: 'safe' | 'overflow';
  overflowOuter: boolean;
  overflowInner: boolean;
  overflowOuterMm: number;
  overflowInnerMm: number;
}
```

Cada familia define:

- `surface`: ancho/alto útil en mm.
- `designSizeMm(spec, aspect, scalePct)`: tamaño físico del diseño.
- `evaluate<Familia>Overflow(...)`: devuelve `OverflowCheck`.
- `format<Familia>ScaleLabel(pct)`: etiqueta canónica.
- `normalize<Familia>Scale(raw)`: default, clamp y paso.

Para la caja, la fórmula del prototipo es:

```text
rotW = |w·cosθ| + |h·sinθ|
rotH = |w·sinθ| + |h·cosθ|
fit  = min(printW / rotW, printH / rotH)
finalW = fit · rotW · (scalePct / 100)
finalH = fit · rotH · (scalePct / 100)
```

`100 %` = el diseño entra completo en el área imprimible, sin margen adicional. Si `finalW >
printW` o `finalH > printH`, es overflow.

El mate usa `evaluateOverflow` con envolvente polar; el termo usa `evaluateThermoOverflow` con
zona lateral. No mezcles los tres.

### 7.5 3D

Convenciones:

- Milímetros absolutos.
- Y arriba; base apoyada en `Y=0`.
- Frente `+Z` (el estudio mira de frente).
- Geometrías puras y memoizadas; no leer el store dentro del builder.
- El producto compartido recibe **todo por props** para servir al editor y al visor.

Patrón de producto compartido (mirar `components/thermo/thermo-product.tsx`):

```ts
interface ProductProps {
  product: BoxProduct;
  bodyColor: string | null;
  tint: BoxTint;
  rotationDeg: number;
  scalePct: number;
  asset: HTMLCanvasElement | null;
  onDrag?: (patch: { rotationDeg?: number }) => void;
  onDragStateChange?: (dragging: boolean) => void;
  fade?: { asset: HTMLCanvasElement; rotationDeg: number; scalePct: number; alpha: number } | null;
}
```

Textura:

- Canvas de composición (proporción del área imprimible, ej. 264:164).
- `CanvasTexture` con `colorSpace = SRGBColorSpace`.
- Grabado sobre metal: canvas de altura con `composeEngravingHeightCanvas` y
  `colorSpace = NoColorSpace`; `bumpMap` con `bumpScale` negativo.
- Estampado plano (caja): **sin** height map ni bump; solo el canvas de color, material
  transparente, `depthWrite: false`, `polygonOffset: true`, `polygonOffsetFactor: -1`.
- Al desmontar: `material.dispose()`, `texture.dispose()` y, si hay altura, `heightTexture.dispose()`.

Geometría de caja (recomendación):

- Cuerpo: `BoxGeometry(width, height, depth)` o `ExtrudeGeometry` con bisel.
- Tapa: caja fina sobre el cuerpo, con un pequeño vuelo (overhang).
- Overlay de estampado: `PlaneGeometry(printWidth, printDepth)` rotado `-π/2` en X, apoyado
  sobre la tapa con un épsilon y `polygonOffset`.
- UV del plano: `0..1`; el canvas se dibuja con la orientación que el usuario ve.
- Si la tapa tiene bisel, el overlay no debe tapar el borde: usá el área imprimible.

Cámara:

- `fitCameraDistanceMm(sphereRadius, aspect, fov, margin)`.
- Editor/visor: mates y termos usan la 3/4 casi frontal (`CAMERA_OFFSET_MM`). La caja usa una
  3/4 elevada ≈30° (`BOX_CAMERA_OFFSET_MM`) para que la tapa estampada se lea de frente.
- Ficha/Foto HD: cenital sobre la tapa (`boxTopViewPoseMm`, inclinación ≈15° con
  `TOP_VIEW_OFFSET_MM`). No uses una vertical exacta: `lookAt` queda degenerado.
- `CameraDirector` anima el target; no cambies el target de `OrbitControls` en cada render.
- El visor elige la misma dirección que el editor (`ViewerCameraFit` recibe `cameraOffset`).

### 7.6 Ficha / Foto HD

`FichaSnapshot` hoy tiene `family: 'mate' | 'thermo' | 'box'`, un bloque `thermo` nullable y un
bloque `box` nullable (medidas, superficie de tapa, tapa, color y tinte). Para una familia nueva,
agregá un bloque propio y actualizá:

- [ ] `FichaSnapshot.family` (unión).
- [ ] Bloque `box` (o `familyData`) nullable.
- [ ] `captureFichaSnapshot`: branch por familia; medidas; etiquetas.
- [ ] `hashFichaSnapshot`: incluir el bloque nuevo.
- [ ] `MateViewInput`: agregar la config de la familia.
- [ ] `renderMateView`: branch por familia; `renderBoxView`.
- [ ] `makeQuoteCanvas`: tarjetas de la familia.
- [ ] `quote-modal.tsx`: render y tarjetas.
- [ ] `foto-hd.ts`: no cambia si `renderMateView` ya ramifica; sí cambia el tipo del `view`.
- [ ] `currentOverflowCheck`: branch de la familia.

**Nombre histórico:** `renderMateView` renderiza cualquier familia. No lo renombres sin necesidad;
agregá la rama adentro. `MateViewInput` también es histórico: agregá campos opcionales.

**Vista HD:** para la caja, cenital de la tapa. Para el termo, 3/4 con el grabado al frente. Para
el mate, cenital de la corona. La Ficha debe mostrar lo que el tallerista vio, sin guías ni watermark.

### 7.7 Links y visor público

Hoy:

```ts
export type LinkProductFamily = 'mate' | 'thermo' | 'box';

export interface LinkMateConfigBlock {
  model: string;
  extDiameter: number;
  intDiameter: number;
  metal: string;
  virolaColor: string | null;
  topFaceColor: string | null;
  cupMaterial: string;
  cupColor: string | null;
  family?: LinkProductFamily;
  thermo?: LinkThermoConfigBlock | null;
  box?: LinkBoxConfigBlock | null; // { color, tint }
}

// Cada variante declara si el tinte puede aplicarse al asset (box).
// tintApplies?: boolean
```

Para una familia nueva:

- [ ] `LinkProductFamily` (unión).
- [ ] Bloque de la familia opcional (ej. `box: { color, tint }`) en `LinkMateConfigBlock`.
- [ ] `buildLinkPayload`: resolver el spec de la familia y normalizar la escala.
- [ ] `scaleFractionFromPct`: branch de la familia.
- [ ] `normalizeVariantRows`: branch de la familia; `tintApplies` si aplica.
- [ ] `buildMateConfigFromState` en `app/api/links/route.ts`: leer `state.box`, family desde el
      catálogo, escala normalizada.
- [ ] `buildPublicView`: familia desde el catálogo; bloque `box`; escala y `tintApplies` de la
      variante.
- [ ] `PublicLinkView.mate` (nombre histórico): agregar `box` o un bloque genérico.
- [ ] `viewer-scene.tsx`: branch de la familia; producto compartido; cámara.
- [ ] `client-viewer.tsx`: medidas, color, acabado, textos.
- [ ] `LINK_SCHEMA_VERSION`: bumpear solo si el cambio es **breaking**. Un bloque opcional
      adicional es compatible: mantené `2`.

**Escala en el payload:** se serializa como fracción `0–1.10` (`scalePct / 100`) y se re-arbitra
al leer. La rotación va módulo 360. El visor usa los normalizadores de la familia.

**Assets:** la textura del enlace se re-encoda a ≤1024² y ≤300 KB (`encodeLinkTexture`); el
original va al bucket `designs` a ≤10 MB. Si el diseño es muy denso, la escalera 1024/768/512
puede fallar: el modal muestra el error honesto.

**Server-side:** el payload se arma desde `projects.state` en la DB, **nunca** desde la familia
que declara el cliente. La familia queda congelada desde el modelo del catálogo.

### 7.8 Tests

Comandos:

```bash
npm run typecheck
npm test
npm run build
```

Tests que suelen romperse al agregar un producto:

- `tests/unit/catalog.test.ts`: lista exacta de ids y objeto exacto de `normalizeState`.
- `tests/unit/quote-snapshot.test.ts`: familia y tarjetas.
- `tests/unit/links-*.test.ts`: payload, view-shape, escala.
- `tests/unit/framing.test.ts`: encuadres.
- `tests/unit/thermo.test.ts` / `quencher.test.ts`: patrón de test integral.

Para un producto nuevo, creá `tests/unit/<producto>.test.ts` con:

1. Catálogo: id, familia, categoría, label, spec.
2. Medidas: valores del prototipo con tolerancia.
3. Superficie: área imprimible, 100 %, zona bloqueada.
4. Paleta/PBR: defaults y nombres.
5. Normalizadores: clamp, paso, basura ⇒ default.
6. Persistencia: `normalizeState` y cambio de producto.
7. Ficha: snapshot y etiquetas.
8. Link: payload y `buildPublicView`.
9. Encuadre/silueta: sin `NaN`, dentro del viewBox.

---

## 8. Receta paso a paso

### Paso 0 — Baseline y extracción

- [ ] `git status --short`, `npm run typecheck`, `npm test`.
- [ ] Leer el HTML completo.
- [ ] Completar la Ficha de producto (§3) y la tabla de extracción (§4.3).
- [ ] Hacer el cuestionario (§2.3) en un solo mensaje.
- [ ] Acordar decisiones y defaults.

**No codifiques todavía.** El objetivo del paso 0 es no descubrir un requisito faltante en el
paso 7.

### Paso 1 — Catálogo

- [ ] `lib/catalog.ts`: familia, spec, producto, entrada, validación, helpers, id, silueta,
      `CATALOG_VERSION++`.
- [ ] `PRODUCT_CATEGORIES`: actualizar la descripción si decía “Próximamente”.
- [ ] `tests/unit/catalog.test.ts`: agregar el id a la lista exacta.
- [ ] `npm run typecheck && npm test -- catalog`.

**Criterio de aceptación:** el producto aparece en el selector, con su silueta, y el catálogo
sigue validando el resto.

### Paso 2 — Módulo del producto

- [ ] Crear `lib/<familia>.ts` (o extender `lib/thermo.ts` si es una geometría thermo).
- [ ] Paleta: `{ name, hex }[]` + default.
- [ ] Config propia + `DEFAULT_<FAMILIA>_CONFIG`.
- [ ] Normalizadores: color, tinte, escala, rotación (si aplica), config.
- [ ] Superficie: `surface(spec)` con ancho/alto útil.
- [ ] Tamaño: `designSizeMm(spec, aspect, scalePct)`.
- [ ] Overflow: `evaluate<Familia>Overflow`.
- [ ] Textos: `format<Familia>ScaleLabel`, `overflowText`.
- [ ] Test unitario del módulo.

**Criterio:** todo es puro (sin React, sin three) y testeable en Node.

### Paso 3 — Estado y persistencia

- [ ] `EditorStateSnapshot` + estado inicial del store.
- [ ] Setters (`set<Familia>Color`, `set<Familia>Tint`, etc.).
- [ ] `snapshotOf`.
- [ ] `restoreState`.
- [ ] `defaultSnapshot`.
- [ ] `normalizeState` (con la trampa de escala).
- [ ] `setMateModel` (cambio de familia y escala).
- [ ] `setDesignScale` (rango de la familia).
- [ ] `normalizeVariantRows` (familia del `linkDraft`).
- [ ] Tests de persistencia y cambio de producto.

**Criterio:** recargar la página conserva color/tinte/escala/rotación; cambiar de producto no
arrastra una escala inválida.

### Paso 4 — Compositor 2D

- [ ] Crear `lib/compose-<familia>.ts`.
- [ ] `trimAsset` (recorte del margen transparente) con caché `WeakMap`.
- [ ] `assetAspect`.
- [ ] `compose<Familia>PrintCanvas(canvas, asset, options, spec, tint)`.
- [ ] Canvas con la proporción exacta del área imprimible (ej. 264:164).
- [ ] Pipeline: recorte → escala → rotación 2D → tinte → dibujo centrado.
- [ ] Tinte para SVG e imágenes; “Original” conserva los colores del archivo.
- [ ] Exportar helpers puros para tests (cálculo de bbox rotado, fit).

**Criterio:** un SVG y un PNG de prueba se ven centrados, rotados y tintados; con “Original”
conservan sus colores.

### Paso 5 — Geometría y producto 3D

- [ ] Crear `three/<familia>-builder.ts` con funciones puras.
- [ ] Medidas en mm, base en `Y=0`, frente `+Z`.
- [ ] Crear `components/<familia>/<familia>-product.tsx` compartido.
- [ ] Textura: canvas + `CanvasTexture` + height canvas + material transparente.
- [ ] Drag (solo editor) y crossfade (solo visor).
- [ ] Dispose de texturas/materiales.
- [ ] `three/framing.ts`: `familyFramingMm` y pose cenital.
- [ ] `studio-scene.tsx`: rama de la familia, target inicial, `CameraDirector`, `OrbitControls`.
- [ ] `auto-giro` y “Ver grabado/estampado” según corresponda.

**Criterio:** el producto se ve con proporciones correctas, gira, se puede orbitar y no deja
contextos WebGL colgados al cambiar de producto.

### Paso 6 — Editor UI

- [ ] `components/studio/<familia>-color-card.tsx` (patrón `thermo-color-card.tsx`).
- [ ] Paleta + HEX + recientes + reset.
- [ ] Tinte (Auto/Dorado/Blanco/Original) si aplica.
- [ ] `design-card.tsx`: branch de la familia.
- [ ] Escala con el rango/default de la familia.
- [ ] Rotación 2D con presets 0/90/180/270.
- [ ] Ocultar espejo/offset si el producto no los admite.
- [ ] Textos “Estampado” (no “Grabado”) si así se decidió.
- [ ] `EngravingPreview` solo para mates; para planar, preview propio o ninguno.
- [ ] `editor-shell.tsx`: layout de tarjetas; `DimensionsCard` solo para mates.
- [ ] `ProductSelector` no necesita cambios (agrupa por categoría).

**Criterio:** todos los controles cambian la escena y el estado; no hay controles muertos.

### Paso 7 — Ficha y Foto HD

- [ ] `lib/quote/snapshot.ts`: familia, bloque, captura, hash.
- [ ] `components/quote/ficha-render.ts`: `MateViewInput`, branch, `render<Familia>View`.
- [ ] Cámara cenital de la tapa (o la vista acordada).
- [ ] Mismas 4 luces + `RoomEnvironment` que la escena.
- [ ] `quote-modal.tsx`: render y tarjetas.
- [ ] `foto-hd.ts`: verificar que el `view` incluya la config nueva.
- [ ] `currentOverflowCheck`: branch de la familia.
- [ ] Tests de snapshot.

**Criterio:** la Ficha muestra las tarjetas correctas y la Foto HD sale limpia, sin guías ni
watermark, con el estampado legible.

### Paso 8 — Links y visor público

- [ ] `lib/links/payload.ts`: familia, bloque, escala, `buildLinkPayload`.
- [ ] `lib/links/view-shape.ts`: familia, bloque, escala, `buildPublicView`.
- [ ] `app/api/links/route.ts`: `ProjectStateRow`, `buildMateConfigFromState`, escala.
- [ ] `components/links/viewer-scene.tsx`: branch, producto compartido, cámara.
- [ ] `components/links/client-viewer.tsx`: medidas, color, acabado.
- [ ] `lib/links/asset-encode.ts`: verificar que el canvas nuevo se encodea.
- [ ] `LINK_SCHEMA_VERSION`: solo bump si es breaking.
- [ ] Tests de payload/view.

**Criterio:** publicar un enlace, abrirlo en incógnito, ver el producto, girarlo y leer los datos.
El payload se armó desde la DB, no desde el cliente.

### Paso 9 — Tests y build

- [ ] `tests/unit/<producto>.test.ts` completo.
- [ ] `tests/unit/catalog.test.ts` actualizado.
- [ ] Tests de persistencia, Ficha, links y framing.
- [ ] `npm run typecheck`.
- [ ] `npm test`.
- [ ] `npm run build`.

**Criterio:** todo verde. Si un test viejo falla por una suposición binaria (`mate`/`thermo`),
corregí el test para que refleje la familia nueva, no lo borres.

### Paso 10 — QA visual

- [ ] Producto visible, proporciones correctas, sin clipping.
- [ ] 0°/90°/180°/270° orientan como se espera.
- [ ] Escala mínima/default/máxima.
- [ ] Color de preset y HEX libre.
- [ ] Tinte Auto/Dorado/Blanco/Original.
- [ ] SVG y PNG; SVG tintado, PNG con colores.
- [ ] Sin diseño: producto liso.
- [ ] Cambio de producto: estado coherente.
- [ ] Recarga: persiste.
- [ ] Ficha: tarjetas y vista HD.
- [ ] Foto HD: descarga.
- [ ] Enlace: publicar y abrir en incógnito.
- [ ] Mobile / panel angosto.
- [ ] Sin errores de consola.
- [ ] Sin el asset de ejemplo del HTML.

### Paso 11 — Commit y push

```bash
git add lib components three tests docs
git commit -m "feat(catalogo): agrega <Producto> con <superficie>"
git push
```

No agregues los HTML de prototipo sin pedido explícito. Si el titular los quiere versionar,
va en un commit aparte.

---

## 9. Checklist por archivo

| Archivo | Cambio | Hecho |
|---|---|---|
| `lib/catalog.ts` | familia, spec, producto, entrada, validación, helpers, silueta, versión | [ ] |
| `tests/unit/catalog.test.ts` | id en la lista exacta | [ ] |
| `lib/<familia>.ts` | paleta, config, normalizadores, superficie, overflow | [ ] |
| `lib/store/editor.ts` | snapshot, defaults, setters, `snapshotOf`, `setMateModel` | [ ] |
| `lib/projects/persistence.ts` | `defaultSnapshot`, `normalizeState` | [ ] |
| `lib/compose-<familia>.ts` | compositor 2D | [ ] |
| `three/<familia>-builder.ts` | geometrías | [ ] |
| `three/framing.ts` | encuadre y vista HD | [ ] |
| `components/<familia>/<familia>-product.tsx` | producto compartido | [ ] |
| `components/studio/studio-scene.tsx` | rama, cámara, target | [ ] |
| `components/studio/<familia>-color-card.tsx` | paleta/HEX/tinte | [ ] |
| `components/studio/design-card.tsx` | escala/rotación/textos | [ ] |
| `components/editor/editor-shell.tsx` | layout y tarjetas | [ ] |
| `lib/quote/snapshot.ts` | familia, bloque, captura, hash | [ ] |
| `components/quote/ficha-render.ts` | render HD | [ ] |
| `components/quote/quote-modal.tsx` | tarjetas | [ ] |
| `components/quote/foto-hd.ts` | tipo del view | [ ] |
| `lib/links/payload.ts` | familia, bloque, escala | [ ] |
| `lib/links/view-shape.ts` | normalización pública | [ ] |
| `app/api/links/route.ts` | config desde DB | [ ] |
| `components/links/viewer-scene.tsx` | escena del visor | [ ] |
| `components/links/client-viewer.tsx` | datos del visor | [ ] |
| `tests/unit/<producto>.test.ts` | test integral | [ ] |
| `docs/AGREGAR-PRODUCTO.md` | actualizar si cambió un contrato | [ ] |

---

## 10. Trampas conocidas

1. **`normalizeDesignState` clampa al rango del mate `[70,110]`.**
   Síntoma: una caja al 85 % vuelve al 70 % al recargar.
   Fix: leer la escala cruda y normalizarla con el rango de la familia (patrón `thermo`).

2. **La lista exacta de ids de `catalog.test.ts`.**
   Síntoma: el test falla al agregar el producto.
   Fix: agregar el id en el orden correcto.

3. **El objeto exacto de `normalizeState` en `catalog.test.ts`.**
   Síntoma: `toEqual` falla por la clave nueva.
   Fix: agregar la clave con su default.

4. **`silhouetteOf` asume `product.shape`.**
   Síntoma: `Cannot read properties of undefined (reading 'points')`.
   Fix: rama de la familia nueva antes del fallback de mate.

5. **`resolveMateModel` devuelve camionero para no-mates.**
   Síntoma: la escena muestra un mate en vez del producto nuevo.
   Fix: usar `resolveProduct` + `is<Familia>Product`, nunca `resolveMateModel` para la familia nueva.

6. **`isThermoProduct` usado como “no es mate”.**
   Síntoma: la familia nueva entra por la rama del termo o del mate.
   Fix: reemplazar los `else` binarios por ramas explícitas por familia.

7. **`renderMateView` parece exclusivo de mates.**
   Síntoma: la Ficha renderiza un mate para la caja.
   Fix: agregar la rama de la familia al principio, como hace `thermo`.

8. **`FichaSnapshot.family` es una unión binaria.**
   Síntoma: TypeScript no permite `'box'`; la Ficha muestra tarjetas de mate.
   Fix: ampliar la unión y agregar el bloque de la familia; actualizar el hash.

9. **`LinkProductFamily` es una unión binaria.**
   Síntoma: el payload no compila o el visor cae a mate.
   Fix: ampliar la unión; agregar bloque opcional; normalizar en `buildPublicView`.

10. **`buildMateConfigFromState` arma el payload desde el estado.**
    Síntoma: el enlace no lleva el color/tinte de la caja.
    Fix: leer `state.box`, resolver la familia desde el catálogo y normalizar la escala.

11. **`LINK_SCHEMA_VERSION` se bumpea sin necesidad.**
    Síntoma: los links viejos dejan de renderizar.
    Fix: un bloque opcional es compatible; mantener `2` salvo cambio breaking.

12. **La textura del link supera 300 KB.**
    Síntoma: `BAD_REQUEST reason: texture`.
    Fix: `encodeLinkTexture` con la escalera 1024/768/512; simplificar el vector.

13. **`CATALOG_VERSION` no se bumpea.**
    Síntoma: cachés o comparaciones de versión no detectan el producto.
    Fix: `CATALOG_VERSION++`.

14. **`DimensionsCard` se muestra en la caja.**
    Síntoma: aparecen diámetros de virola en un producto que no la tiene.
    Fix: `isMateProduct(product) && <DimensionsCard />`.

15. **`EngravingPreview` se muestra en la caja.**
    Síntoma: un anillo de mate sobre una tapa plana.
    Fix: solo para mates; para planar, preview propio o ninguno.

16. **El asset de ejemplo del HTML se incluye como diseño.**
    Síntoma: todos los proyectos arrancan con “SET MATERO PREMIUM”.
    Fix: no incluir assets demo; solo archivos del usuario.

17. **El asset se persiste en `projects.state`.**
    Síntoma: el jsonb crece y el diseño viejo revive.
    Fix: el asset es de sesión; solo persisten rotación/escala/espejo y la config de la familia.

18. **`linkDraft` se normaliza con la familia equivocada.**
    Síntoma: la escala de la variante se clampa al rango del mate.
    Fix: pasar la familia y el spec correctos a `normalizeVariantRows`.

19. **`setMateModel` no contempla la familia nueva.**
    Síntoma: al cambiar de caja a mate queda una escala de 85 % o al revés.
    Fix: rama explícita por familia y default al cruzar.

20. **`CanvasTexture` no se libera.**
    Síntoma: al cambiar de producto varias veces, el contexto WebGL se agota.
    Fix: `dispose()` de material y texturas en el cleanup.

21. **El overlay del estampado hace z-fighting.**
    Síntoma: parpadeo o rayas sobre la tapa.
    Fix: `polygonOffset`, `depthWrite: false`, épsilon sobre la tapa.

22. **La cámara cenital usa `lookAt` con dirección vertical pura.**
    Síntoma: la cámara gira raro o la matriz queda degenerada.
    Fix: dirección casi vertical con un pequeño componente Z.

23. **El encuadre usa solo el radio del cuerpo.**
    Síntoma: la tapa o la manija quedan cortadas.
    Fix: `sphereRadius` con la caja envolvente completa (ancho, profundidad, alto).

24. **La textura se orienta al revés.**
    Síntoma: el estampado sale espejado o girado 180°.
    Fix: fijar el UV del plano y probar 0°/90°/180°/270° con un SVG asimétrico.

25. **El `100 %` incluye margen.**
    Síntoma: el diseño nunca llena la tapa.
    Fix: `100 %` = área imprimible completa; el margen es solo visual de la escena.

26. **La categoría sigue diciendo “Próximamente”.**
    Síntoma: el selector muestra una descripción vieja.
    Fix: actualizar `PRODUCT_CATEGORIES`.

27. **El producto se agrega al final de la categoría equivocada.**
    Síntoma: aparece en “Tablas” o “Cajas” sin querer.
    Fix: revisar `category` en la entrada y el orden de `RAW_CATALOG`.

28. **El test de Ficha usa `family: 'thermo'` para todo lo que no es mate.**
    Síntoma: la caja se etiqueta como termo.
    Fix: ramas explícitas y bloque propio.

29. **El visor público usa `view.mate` como si fuera un mate.**
    Síntoma: muestra virola/diámetros en la caja.
    Fix: `client-viewer` debe ramificar por familia y usar el bloque nuevo.

30. **Se olvida el `overflow` de la familia nueva.**
    Síntoma: el botón de exportar no confirma nada y el diseño se sale.
    Fix: `evaluate<Familia>Overflow` + `currentOverflowCheck` + banner.

---

## 11. Definición de terminado

Un producto está terminado cuando:

- [ ] Aparece en el catálogo con su categoría, label, descripción y plan.
- [ ] La silueta se dibuja sin `NaN` y sin romper el selector.
- [ ] Se ve en la escena con proporciones correctas y sin clipping.
- [ ] Se puede orbitar, girar y (si aplica) arrastrar el estampado.
- [ ] Color, HEX, tinte y acabado funcionan y persisten.
- [ ] Escala y rotación respetan el rango/default/paso de la familia.
- [ ] SVG y PNG se cargan; el tinte afecta a ambos salvo en “Original”.
- [ ] Sin diseño, el producto sale liso.
- [ ] Cambiar de producto no arrastra estado inválido.
- [ ] Recargar conserva el estado.
- [ ] La Ficha muestra las tarjetas correctas y la vista HD acordada.
- [ ] La Foto HD descarga sin guías ni watermark.
- [ ] El enlace se publica, abre en incógnito y muestra el producto.
- [ ] El payload se armó desde la DB, no desde el cliente.
- [ ] `npm run typecheck` pasa.
- [ ] `npm test` pasa completo.
- [ ] `npm run build` pasa.
- [ ] No hay errores de consola.
- [ ] No se incluyó el asset de ejemplo del HTML.
- [ ] La documentación se actualizó si cambió un contrato.

---

## 12. Comandos y flujo git

```bash
# Baseline
git status --short
npm run typecheck
npm test

# Desarrollo
npm run dev

# Verificación final
npm run typecheck
npm test
npm run build

# Commit
git add lib components three tests docs
git commit -m "feat(catalogo): agrega <Producto> con <superficie>"
git push
```

Convención de commit observada en el repo:

```text
feat(catalogo): agrega Vaso Termico Quencher 40 oz con manija
feat(catalogo): agrega Mate Termico de Acero Inoxidable conico
```

---

## Anexo A — Catálogo actual

| id | Familia | Categoría | Label | Spec |
|---|---|---|---|---|
| `camionero` | mate | mates | Camionero | `CAMIONERO_SHAPE` |
| `imperial` | mate | mates | Imperial | `IMPERIAL_SHAPE` |
| `mate-recto-termico` | thermo | mates | Mate Recto Térmico | `RECTO_SPEC` |
| `mate-acero-inoxidable` | thermo | mates | Mate Térmico de Acero Inoxidable | `ACERO_SPEC` |
| `termo-media-manija-1l` | thermo | termos | Termo Matero Media Manija | `THERMO_SPEC` |
| `termo-system-1l` | thermo | termos | Termo Matero System | `THERMO_SYSTEM_SPEC` |
| `vaso-quencher-40oz` | thermo | vasos | Vaso Térmico Quencher | `QUENCHER_SPEC` |
| `botella-bowling-500ml` | thermo | botellas | Botella Térmica Bowling | `BOTTLE_SPEC` |
| `botella-deportiva-500ml` | thermo | botellas | Botella Deportiva con Pico y Mosquetón | `SPORT_SPEC` |
| `tabla-asado` | board | tablas | Tabla de Asado | `BOARD_SPEC` |
| `caja-presentacion-matera` | box | cajas | Caja de Presentación Matera | `BOX_SPEC` |
| `caja-bolsa-mate-15x15x15` | matebox | cajas | Caja Bolsa Mate 15×15×15 | `MATEBOX_SPEC` |
| `caja-bolsa-mate-21x21x12` | matebox | cajas | Caja Bolsa Mate 21×21×12 | `MATEBOX_21_SPEC` |

`CATALOG_VERSION = 11`. Categorías: `mates`, `termos`, `vasos`, `botellas`, `tablas`, `cajas`.
`tablas` ya tiene la Tabla de Asado; `cajas` tiene la Caja de Presentación Matera y las dos Cajas
Bolsa Mate.

Las familias `board` y `matebox` se sumaron después de la revisión de los contratos de §7. Para sus
piezas exactas, mandan `lib/board.ts`, `lib/matebox.ts` y las ramas correspondientes de
`lib/catalog.ts`.

---

## Anexo B — Ejemplos de contratos

### B.1 `projects.state` (mate)

```json
{
  "mateModel": "camionero",
  "extDiameter": 123,
  "intDiameter": 95,
  "guidesState": { "bordes": true, "centro": true, "ejes": true },
  "bodyPreset": "algarrobo",
  "metalPreset": "alpaca",
  "bodyColor": null,
  "virolaColor": null,
  "recentColors": { "body": [], "virola": [] },
  "design": { "rotation": 0, "scale": 100, "mirror": false },
  "thermo": { "offsetYPct": 0, "invert": false, "finish": "matte" },
  "linkDraft": []
}
```

### B.2 `projects.state` (termo)

```json
{
  "mateModel": "termo-media-manija-1l",
  "design": { "rotation": 0, "scale": 45, "mirror": false },
  "thermo": { "offsetYPct": 0, "invert": false, "finish": "matte" },
  "bodyColor": "#181A1F",
  "linkDraft": []
}
```

### B.3 `projects.state` (caja)

```json
{
  "mateModel": "caja-presentacion-matera",
  "design": { "rotation": 90, "scale": 85, "mirror": false },
  "box": { "color": "#B5895A", "tint": "white" },
  "linkDraft": []
}
```

La escala de la caja se normaliza con `BOX_SPEC` (default 85, rango 20–100). `design.scale`
se guarda como porcentaje; el payload la serializa como fracción. El espejo se apaga al entrar
a la familia `box`.

### B.4 Payload del enlace (resumen)

```json
{
  "schemaVersion": 2,
  "linkId": "abc123",
  "workshop": { "name": "MI TALLER", "logoUrl": null, "whatsapp": "54911...", "instagram": null },
  "mateConfig": {
    "model": "termo-media-manija-1l",
    "extDiameter": 80.64,
    "intDiameter": 80.64,
    "metal": "alpaca",
    "virolaColor": null,
    "topFaceColor": null,
    "cupMaterial": "algarrobo",
    "cupColor": "#181A1F",
    "family": "thermo",
    "thermo": { "offsetYPct": 0, "invert": false, "finish": "matte" }
  },
  "variants": [
    {
      "id": "A",
      "label": "Diseño actual",
      "assetUrl": "https://.../design.png",
      "scale": 0.45,
      "rotation": 0,
      "mirror": false,
      "risk": null
    }
  ]
}
```

### B.5 `FichaSnapshot` (resumen)

```ts
{
  capturedAt: 0,
  hash: '...',
  hasProject: true,
  hasDesign: true,
  modeloEtiqueta: 'Termo Matero Media Manija 1L',
  productId: 'termo-media-manija-1l',
  family: 'thermo',
  thermo: {
    acabadoEtiqueta: 'Mate Rugoso',
    posicionEtiqueta: '0° · 0%',
    capacidadTitulo: 'Capacidad',
    capacidadEtiqueta: '1.0 L',
    altoEtiqueta: '251.0 mm',
    diametroEtiqueta: '80.6 mm'
  },
  extDiameterMm: 80.64,
  intDiameterMm: null,
  bandaMm: null,
  grabadoSinDiseno: false,
  escalaEtiqueta: '45%',
  rotacionEtiqueta: '0°',
  margenEtiqueta: 'Seguro',
  margenEstado: 'safe',
  margenAproximado: false,
  virolaEtiqueta: 'Mate Rugoso',
  cuerpoEtiqueta: 'Negro Mate',
  observaciones: '',
  linkId: null,
  brand: { ... },
  overflow: null
}
```

---

## Anexo C — Caso implementado: Caja de Presentación Matera

> **Estado:** implementado y verificado (typecheck, tests, build y QA visual).
> Este anexo sirve como ejemplo completo de la Ficha de producto y como memoria de decisiones.

### C.1 Identidad

| Campo | Valor |
|---|---|
| Nombre comercial | Caja de Presentación Matera |
| id | `caja-presentacion-matera` |
| Categoría | `cajas` (“Cajas de presentación”) |
| Plan | FREE |
| Familia | `box` (nueva) |
| Término visible | **Estampado** (no “Grabado”) |

### C.2 Geometría

| Campo | Valor |
|---|---|
| Caja | 260 × 160 × 118 mm |
| Pared de caja | 3.5 mm |
| Tapa | 264 × 164 × 36 mm |
| Pared de tapa | 3.2 mm |
| Tapa | fija, cerrada |
| Contenido interno | ninguno |
| Superficie imprimible | cara superior de la tapa |
| Área imprimible | 264 × 164 mm (1.61:1) |
| 100 % | tapa completa, sin margen adicional |

### C.3 Diseño / estampado

| Campo | Valor |
|---|---|
| Escala | 20–100 %, default 85 %, paso 0.5 % |
| Rotación | 0–360°, paso 0.5°, presets 0/90/180/270 |
| Tipo de rotación | 2D en el plano de la tapa |
| Espejo | no |
| Offset | no |
| Tinte | Auto / Dorado / Blanco / Original |
| Auto | usa el color de estampado del preset |
| Tinte en SVG e imágenes | sí; “Original” conserva los colores del archivo |
| Asset de ejemplo | **excluir** el SVG “SET MATERO PREMIUM” |

### C.4 Paleta

| Nombre | Cuerpo | Estampado |
|---|---|---|
| Negro | `#171717` | `#ede8de` |
| Carbón | `#09090b` | `#ede8de` |
| Kraft | `#b5895a` | `#1c140d` |
| Grafito | `#27272a` | `#f4f4f5` |
| Blanco | `#e5e5e5` | `#171717` |
| Libre | HEX del usuario | Auto/Dorado/Blanco/Original |

Material: cartón rígido, `MeshStandardMaterial` con `roughness 0.78`, `metalness 0.04`,
aristas remarcadas.

### C.5 Estado

```ts
box: {
  color: string | null; // null ⇒ preset/default
  tint: 'auto' | 'gold' | 'white' | 'original';
}
```

`design.scale` y `design.rotation` se reutilizan. No hay espejo ni offset.
La escala se lee **cruda** al restaurar y se normaliza con `normalizeBoxScaleFor(BOX_SPEC, …)`;
no pases la caja por `normalizeDesignState` (clampa al rango del mate 70–110).

### C.6 Ficha y enlace

- Ficha HD: vista **cenital de la tapa** (`renderBoxView` → `boxTopViewPoseMm`).
- Datos: modelo, medidas de la caja, superficie de tapa, tapa, color y tinte/estampado.
- Etiquetas del canvas: “Estampado”, “Medidas”, “Superficie de Tapa”, “Tapa”,
  “Color del Cartón”, “Tinte del Estampado”. Sin virola.
- Enlace: familia `box`, bloque `box` con color/tinte; escala y rotación de la variante, más
  `tintApplies` (true para SVG e imágenes; “Original” no tiñe). El visor no muestra virola ni
  capacidad.
- Visor: caja cerrada, estampado sobre la tapa, giro tenue, cámara 3/4 elevada ≈30°.
- `LINK_SCHEMA_VERSION` queda en `2`: bloque y campo aditivos/opcionales.

### C.7 Archivos implementados

- `lib/catalog.ts`: `BoxSpec`, `BoxProduct`, familia `'box'`, entrada, validación, silueta,
  `CATALOG_VERSION = 8`.
- `lib/box.ts`: paleta, tintes, normalizadores, superficie 264 × 164, fit rotado, overflow, textos.
- `lib/store/editor.ts`: `box` en snapshot, `setBoxColor`, `setBoxTint`, `snapshotOf`,
  `setMateModel`, ramas de escala y espejo apagado.
- `lib/projects/persistence.ts`: default `box`, escala cruda normalizada, `box` en `normalizeState`.
- `lib/compose-box-print.ts`: compositor plano 264:164, rotación 2D, tinte para SVG e imágenes.
- `three/box-builder.ts`: layout cuerpo/tapa/faldón, encuadre, `BOX_CAMERA_OFFSET_MM`, pose cenital.
- `components/box/box-product.tsx`: producto 3D compartido editor/visor.
- `components/studio/studio-scene.tsx`: rama box, cámara 3/4 elevada y cenital.
- `components/studio/box-color-card.tsx`: paleta/HEX/tinte.
- `components/studio/design-card.tsx`: escala 20–100, rotación 2D, textos “Estampado”.
- `components/editor/editor-shell.tsx`: layout; `DimensionsCard` solo mates; “Ver estampado”.
- `lib/quote/snapshot.ts`: familia `'box'`, bloque `box`, hash y `currentOverflowCheck`.
- `components/quote/ficha-render.ts`: `renderBoxView` cenital y tarjetas de caja.
- `components/quote/quote-modal.tsx`: tarjetas y `MateViewInput` de caja.
- `lib/links/payload.ts`: `LinkProductFamily`, bloque `box`, `tintApplies`.
- `lib/links/view-shape.ts`: normalización pública de caja y `tintApplies`.
- `app/api/links/route.ts`: config desde `state.box` y `tintApplies`.
- `components/links/link-modal.tsx`: publish con `boxSpec`, rotación y `tintApplies`.
- `components/links/viewer-scene.tsx`: rama `box`, `BoxProductView`, cámara elevada.
- `components/links/client-viewer.tsx`: medidas, color y tinte de la caja.
- `tests/unit/caja-presentacion.test.ts`: contrato integral (13 tests).
- `tests/unit/catalog.test.ts`: id nuevo y `box` en `normalizeState`.

### C.8 Verificación

```bash
npx tsc --noEmit
npx vitest run
npx next build
```

Resultado de la implementación: **653 tests OK**, `tsc --noEmit` OK y `next build` OK.

QA visual (Playwright, `DEV_AUTH_BYPASS=1`): editor con la caja seleccionada, carga de SVG,
“Ver estampado” cenital, escala 100 % con rotación 45°, cambio a Kraft + tinte Blanco, Ficha
Técnica actualizada con las tarjetas de caja y Foto HD. También se cargó un PNG negro con
fondo transparente: con tinte Auto/Dorado se ve dorado sobre cartón negro y con Blanco sobre
Kraft; “Original” conserva el negro. El visor público se verificó con un arnés temporal sobre
`buildPublicView` (caja 3/4, acordeón Modelo/Medidas/Acabado y ausencia de “Virola”); publicar
un enlace real repite la misma vista sin arnés.

---

## Anexo D — Prompt de arranque para la IA

Copiá y pegá esto junto con el HTML:

```text
Leé docs/AGREGAR-PRODUCTO.md completo antes de tocar código.

Te paso el prototipo HTML: <NOMBRE_DEL_ARCHIVO>.

Tu tarea:
1. Extraé la Ficha de producto (§3) y la tabla de extracción (§4.3).
2. Hacé TODAS las preguntas bloqueantes del §2.3 en un solo mensaje, con opciones y una
   recomendación. No empieces a codificar hasta que responda o diga "avanzá con defaults".
3. Si responde "defaults", usá los defaults documentados y dejá las suposiciones escritas.
4. Implementá la receta del §8 en orden, sin romper los productos existentes.
5. Actualizá los tests y corré typecheck, test y build.
6. Cerrá con el checklist del §11 y un resumen de decisiones.

Reglas:
- No incluyas el SVG/PNG de ejemplo del HTML salvo pedido explícito.
- No persistas el asset del diseño; solo rotación/escala/espejo y la config de la familia.
- No fuerces una superficie plana dentro de la familia thermo.
- Si el producto no encaja en mate/thermo, proponé una familia nueva y explicá el costo.
- Usá la terminología del titular (ej. "Estampado", no "Grabado").
```

---

## Anexo E — Registro de decisiones (para futuras sesiones)

Cada vez que se cierre una decisión de producto, agregala acá con fecha. Así la IA no vuelve a
preguntar lo mismo.

| Fecha | Producto | Decisión | Motivo |
|---|---|---|---|
| 2026-11 | Quencher | Familia `thermo`, geometría `quencher`, escala 10–100/default 45 | Reutiliza el motor lateral |
| 2026-11 | Caja de Presentación | Familia nueva `box`; estampado plano en tapa; escala 20–100/default 85; tinte Auto/Dorado/Blanco/Original; sin espejo/offset; Ficha cenital; término “Estampado” | La tapa plana no encaja en el compositor cilíndrico |
| 2026-11-28 | Caja de Presentación | Implementada con cámara 3/4 elevada ≈30° en editor/visor, `tintApplies` en el enlace y Ficha con bloque `box` | La vista frontal dejaba la tapa de canto |
| 2026-11-29 | Caja de Presentación | El tinte también se aplica a imágenes (PNG/JPG), no solo a SVG; “Original” conserva los colores del archivo | Un logo negro sobre cartón negro era invisible |
|  |  |  |  |

---

*Fin de la guía. Si encontrás una diferencia entre este documento y el código, actualizá el
documento en el mismo commit que el cambio de código.*
