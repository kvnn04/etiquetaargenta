'use client';

/* ============================================================================
 * TARJETA "CARGAR ARCHIVO / EDICIÓN DEL VECTOR" — posiciones 6–7
 * ÚNICA FUENTE: spec_rotacion_archivo_svg_png.md + spec_escala_y_alerta_de_desborde.md
 * (+ tono de quemado de spec_seleccion_de_color.md R4, pos 5).
 * ----------------------------------------------------------------------------
 * · Archivo: SVG/PNG rasterizado EN CLIENTE al canvas de trabajo 2048² (R8,
 *   contain + centrado) y guardado SOLO en el asset de sesión (el archivo NO
 *   viaja al jsonb todavía: la rotación/escala/espejo persisten; el ciclo de
 *   vida del archivo llega con variantes A/B/C y links pos 10).
 *   — SVG (calidad máxima): el vector se rasteriza SIEMPRE a la resolución
 *     FINAL vía envoltorio de 2048² (data-URI + preserveAspectRatio contain);
 *     sin él, un SVG con width/height chicos (o sin ellos — el estándar cae a
 *     300×150) nace rasterizado en su tamaño intrínseco y el agrandado del
 *     bitmap borroso es la pérdida de calidad clásica al subirlo a la virola.
 *     El grabado en vivo usa ese ráster a 2048² (antes 1024²): trazos finos
 *     y textos chicos dejan de verse escalonados al acercar la cámara.
 *     SIN refuerzo de alfa: el vector trae su anti-aliasing correcto.
 *   — PNG: contain + REFUERZO de trazos finos (técnica del prototipo Mate
 *     Studio, alfa ×1.8) para que los hairline no desaparezcan sobre el metal.
 *   Fallo de raster (archivo corrupto tras edición externa): se conserva la
 *   última textura válida y aviso inline (§6) — reintentar reactiva el diseño.
 * · R1 (pos 7): la CARGA congela la base del diseño en mm (baseSideMm = D_ext
 *   vigente: el contain-fit deja la envolvente tocando el anillo). El % de la
 *   sección C multiplica SOLO esa base: editar D_ext/D_int después NO
 *   re-escala el diseño, apenas re-chequea desborde (comportamiento
 *   predecible; el % tiene siempre el mismo significado).
 * · Rotación R3: único marco [0°, 360°) paso 0.5°; el campo numérico acepta
 *   `.` y `,` decimales, signo y sufijo °; normaliza por módulo en vivo
 *   (370°⇒10°, −90°⇒270°, 45.25°⇒45.5°) y texto/vacío RESTAURA el último
 *   válido — la escena jamás pierde la alineación.
 * · Espejo R2 (de spec_rotacion): inversión horizontal sobre el eje vertical
 *   central — tercera posición del pipeline canónico (Escala→Espejo→Rotación).
 * · Imán R4: atracción ±4° en el arrastre del slider; checkbox ON por defecto
 *   y SOLO DE DISPOSITIVO (§5: localStorage — nunca projects.state). Los 4
 *   presets (0° Frente / 90° Der / 180° Dorso / 270° Izq) fijan el ángulo
 *   EXACTO con imán ON u OFF.
 * · Reset: vuelve a 0° escalar conservando imán, escala y espejo (R7).
 * · Escala R8 (pos 7, sección C): % en [70, 110] paso 0.5% con campo
 *   numérico sincrónico y presets 85/90/100 (SIN "Máx"). El botón Auto de la
 *   spec (R7) quedó RETIRADO por decisión del titular (05-nov): la mayor
 *   escala segura la elige el tallerista con el slider/banner;
 *   `largestSafeScalePct` queda testeada en lib/overflow por si la reusan
 *   ficha/variantes (pos 9–10).
 * · Desborde R4/R5 (pos 7): la envolvente de tinta se mide AL CARGAR (máscara
 *   alfa 512² R4), el chequeo re-evalúa por cambio de escala/diametros/carga
 *   — JAMÁS por ángulo/espejo (invariancia polar R3). Banner con la redacción
 *   EXACTA de R5; guías afectadas pulsan rojo (en la escena). Tolerancia 0 mm
 *   estricta: NO existe "margen de seguridad".
 *   §6 modo degradado: si el chequeo falla, se cae a envolvente (bbox)
 *   conservadora con aviso "Detección aproximada" — alerta de más, nunca de
 *   menos.
 * · R6 (pos 7): la decisión de export con desborde (modal con desvío medido)
 *   se conectará cuando exista el export (pos 8/9); la línea de ficha
 *   ("Margen: seguro" / "con riesgo (excede X mm)") ya vive en lib/overflow.
 * · Sin candado: rotación, espejo, escala, presets, banner y confirmación son
 *   FREE (§6 permisos); el Modo Cliente no muestra controles (pos 10).
 * ============================================================================ */

import { useEffect, useMemo, useRef, useState } from 'react';
import { FileImage, ImagePlus, Magnet, RotateCcw, X, FlipHorizontal2, MoveVertical } from 'lucide-react';
import EngravingPreview from '@/components/studio/engraving-preview';
import { useEditorStore } from '@/lib/store/editor';
import {
  isBoardProduct,
  isBottleGeometry,
  isBoxProduct,
  isMateBoxProduct,
  isMateProduct,
  isMateThermoGeometry,
  isQuencherGeometry,
  isThermoProduct,
  resolveProduct,
} from '@/lib/catalog';
import {
  BOARD_ROTATION_PRESETS,
  BOARD_SCALE_STEP_PCT,
  boardOverflowText,
  evaluateBoardOverflow,
  formatBoardScaleLabel,
  normalizeBoardScaleFor,
} from '@/lib/board';
import {
  BOX_ROTATION_PRESETS,
  BOX_SCALE_STEP_PCT,
  boxOverflowText,
  evaluateBoxOverflow,
  formatBoxScaleLabel,
  normalizeBoxScaleFor,
} from '@/lib/box';
import {
  clampThermoRotation,
  evaluateThermoOverflow,
  formatThermoScaleLabel,
  normalizeThermoScaleFor,
  thermoAngleBounds,
  thermoContinuousAngle,
  thermoOverflowText,
  THERMO_OFFSET_STEP_PCT,
  THERMO_SCALE_STEP_PCT,
} from '@/lib/thermo';
import { thermoAssetAspect } from '@/lib/compose-thermo-engraving';
import { boardAssetAspect } from '@/lib/compose-board-print';
import { mateBoxAssetAspect } from '@/lib/compose-matebox-print';
import {
  evaluateMateBoxOverflow,
  formatMateBoxScaleLabel,
  MATEBOX_SCALE_STEP_PCT,
  mateBoxOverflowText,
  normalizeMateBoxScaleFor,
} from '@/lib/matebox';
import {
  applyMagnet,
  loadSnapMagnetDefault,
  magnetSnappedPreset,
  normalizeRotation,
  parseRotationInput,
  ROTATION_PRESETS,
  saveSnapMagnet,
  type DesignAsset,
} from '@/lib/design';
import {
  evaluateOverflow,
  evaluateOverflowBBox,
  formatScaleLabel,
  normalizeScale,
  overflowBannerText,
  parseScaleInput,
  SCALE_PRESETS,
  SCALE_RANGE,
  SCALE_STEP_PCT,
} from '@/lib/overflow';
import {
  designKindOf,
  measureInkEnvelopeMm,
  rasterizeDesignFile,
} from '@/lib/design-raster';
import { torpedoOverflowBannerText } from '@/lib/torpedo-design';
import { evaluateTorpedoBandOverflow, torpedoBandSourceRect } from '@/lib/torpedo-band-engraving';
import { torpedoDimensions } from '@/lib/torpedo-geometry';
import { bandReliefStats } from '@/lib/band-relief';

const FILE_ACCEPT = 'image/svg+xml,image/png,image/webp,.svg,.png,.webp'; // R8 + WebP de la caja bolsa

/** R4 pos 5/§4: umbral visual "grave" del banner ámbar→rojo (nota anotada:
 *  la spec pide los dos tonos sin fijar el corte; 2 mm ≈ grabado deformado
 *  visible a simple vista sobre la chapa). */
const OVERFLOW_SEVERE_MM = 2;

/** Temporal: el tallerista ajusta la escala a ojo, sin textos de ayuda ni
 *  avisos en la sección Tamaño / Escala. Poner en `true` para reactivarlos
 *  (el código de los mensajes queda intacto). */
const SHOW_SCALE_HELP = false;

/** Texto canónico del campo numérico (R3: sin signo raro, sin ceros extra). */
function fmtAngle(deg: number): string {
  return String(normalizeRotation(deg));
}

export default function DesignCard() {
  const mateModel = useEditorStore((s) => s.mateModel);
  const extDiameter = useEditorStore((s) => s.extDiameter);
  const intDiameter = useEditorStore((s) => s.intDiameter);
  const rotation = useEditorStore((s) => s.design.rotation);
  const scale = useEditorStore((s) => s.design.scale);
  const mirror = useEditorStore((s) => s.design.mirror);
  const setDesignRotation = useEditorStore((s) => s.setDesignRotation);
  const setDesignScale = useEditorStore((s) => s.setDesignScale);
  const setDesignMirror = useEditorStore((s) => s.setDesignMirror);
  const thermoOffset = useEditorStore((s) => s.thermo.offsetYPct);
  const thermoInvert = useEditorStore((s) => s.thermo.invert);
  const setThermoOffset = useEditorStore((s) => s.setThermoOffset);
  const setThermoInvert = useEditorStore((s) => s.setThermoInvert);
  const setMateBoxMode = useEditorStore((s) => s.setMateBoxMode);
  const designAsset = useEditorStore((s) => s.designAsset);
  const loadDesignAsset = useEditorStore((s) => s.loadDesignAsset);
  const torpedoBandInvert = useEditorStore((s) => s.torpedoBand.invert);
  const setTorpedoBandDesign = useEditorStore((s) => s.setTorpedoBandDesign);
  const inkEnvelope = useEditorStore((s) => s.inkEnvelope);
  const inkScanDegraded = useEditorStore((s) => s.inkScanDegraded);
  const setInkEnvelope = useEditorStore((s) => s.setInkEnvelope);
  const setInkScanDegraded = useEditorStore((s) => s.setInkScanDegraded);

  const product = useMemo(() => resolveProduct(mateModel), [mateModel]);
  const thermoProduct = isThermoProduct(product) ? product : null;
  const thermoSpec = thermoProduct?.thermo ?? null;
  const boxProduct = isBoxProduct(product) ? product : null;
  const boxSpec = boxProduct?.box ?? null;
  const boardProduct = isBoardProduct(product) ? product : null;
  const boardSpec = boardProduct?.board ?? null;
  const mateboxProduct = isMateBoxProduct(product) ? product : null;
  const mateboxSpec = mateboxProduct?.matebox ?? null;
  /* Torpedo: banda de grabado FIJA (ignora los sliders globales). */
  const fixedSpec = isMateProduct(product) ? (product.fixed ?? null) : null;
  /* Diagnóstico de la banda: mismo análisis normalizado que usa el compositor.
   * Si queda casi plana, la UI avisa que el relieve no se va a notar. */
  const torpedoBandStats = useMemo(
    () =>
      fixedSpec && designAsset
        ? bandReliefStats(designAsset.canvas, torpedoBandSourceRect(designAsset.canvas))
        : null,
    [fixedSpec, designAsset],
  );
  /* Alto real del cono grabable: 100 % = la tira cubre toda la banda. */
  const torpedoBandHeightMm = useMemo(() => {
    if (!isMateProduct(product) || !product.fixed) return 0;
    const dims = torpedoDimensions(product);
    return dims.bandEngravingTopY - dims.bandEngravingBaseY;
  }, [product]);
  const isBottle = thermoSpec ? isBottleGeometry(thermoSpec.geometry) : false;
  const isMateThermo = thermoSpec ? isMateThermoGeometry(thermoSpec.geometry) : false;
  const isQuencher = thermoSpec ? isQuencherGeometry(thermoSpec.geometry) : false;
  const aspect = useMemo(
    () =>
      mateboxSpec
        ? mateBoxAssetAspect(designAsset?.canvas ?? null)
        : boardSpec
          ? boardAssetAspect(designAsset?.canvas ?? null)
          : thermoAssetAspect(designAsset?.canvas ?? null),
    [mateboxSpec, boardSpec, designAsset],
  );
  const angleBounds = useMemo(
    () => (thermoSpec ? thermoAngleBounds(thermoSpec, scale, aspect) : null),
    [thermoSpec, scale, aspect],
  );
  /* El slider del termo trabaja en el rango CONTINUO del arco libre (puede
   * cruzar 0°); el store conserva el canónico [0,360). */
  const continuousRotation = useMemo(
    () =>
      thermoSpec ? thermoContinuousAngle(thermoSpec, rotation, scale, aspect) : rotation,
    [thermoSpec, rotation, scale, aspect],
  );
  const angleLabel = thermoSpec
    ? String(Math.round(continuousRotation * 2) / 2)
    : fmtAngle(rotation);
  const scaleMin =
    mateboxSpec?.minScalePct ??
    boardSpec?.minScalePct ??
    boxSpec?.minScalePct ??
    thermoSpec?.minScalePct ??
    SCALE_RANGE.min;
  const scaleMax =
    mateboxSpec?.maxScalePct ??
    boardSpec?.maxScalePct ??
    boxSpec?.maxScalePct ??
    thermoSpec?.maxScalePct ??
    SCALE_RANGE.max;
  const scaleStep = mateboxSpec
    ? MATEBOX_SCALE_STEP_PCT
    : boardSpec
      ? BOARD_SCALE_STEP_PCT
      : boxSpec
        ? BOX_SCALE_STEP_PCT
        : thermoSpec
          ? THERMO_SCALE_STEP_PCT
          : SCALE_STEP_PCT;
  const scaleLabel = mateboxSpec
    ? formatMateBoxScaleLabel(scale)
    : boardSpec
      ? formatBoardScaleLabel(scale)
      : boxSpec
        ? formatBoxScaleLabel(scale)
        : thermoSpec
          ? formatThermoScaleLabel(scale)
          : formatScaleLabel(normalizeScale(scale));

  /* R4/§5: imán SOLO de dispositivo — se lee tras hidratar (el SSR no tiene
   * localStorage; default ON evita mismatch de hidratación). */
  const [snapMagnet, setSnapMagnet] = useState(true);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const [angleText, setAngleText] = useState(fmtAngle(0));
  const [angleInvalid, setAngleInvalid] = useState(false);
  const [scaleText, setScaleText] = useState(String(scale));
  const [scaleInvalid, setScaleInvalid] = useState(false);
  const editingAngleRef = useRef(false);
  const editingScaleRef = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => setSnapMagnet(loadSnapMagnetDefault()), []);

  /* Slider/presets/escena pueden cambiar ángulo y escala: los campos siguen al
   * store MIENTRAS no se esté tipeando (espejo del patrón de HexInput). */
  useEffect(() => {
    if (!editingAngleRef.current) setAngleText(angleLabel);
  }, [angleLabel]);
  useEffect(() => {
    if (!editingScaleRef.current) setScaleText(String(scale));
  }, [scale]);

  /* Termo: al cambiar el aspecto del diseño o la escala, el arco libre se
   * recalcula; si el ángulo vigente ya no entra, se lleva al límite. */
  useEffect(() => {
    if (!thermoSpec) return;
    const clamped = clampThermoRotation(thermoSpec, rotation, scale, aspect);
    if (Math.abs(clamped - rotation) > 0.001) setDesignRotation(clamped);
  }, [thermoSpec, rotation, scale, aspect, setDesignRotation]);

  /* Un diseño cargado con el termo activo NO midió la envolvente del anillo
   * (el termo no la usa). Al volver a un mate se mide una vez: sin esto el
   * chequeo de margen quedaría en "midiendo" y el export no confirmaría. */
  useEffect(() => {
    if (
      thermoSpec ||
      boxSpec ||
      boardSpec ||
      mateboxSpec ||
      fixedSpec ||
      !designAsset ||
      inkEnvelope ||
      inkScanDegraded
    )
      return;
    try {
      setInkEnvelope(measureInkEnvelopeMm(designAsset.canvas, designAsset.baseSideMm));
      setInkScanDegraded(false);
    } catch {
      setInkEnvelope(null);
      setInkScanDegraded(true);
    }
  }, [
    thermoSpec,
    boxSpec,
    boardSpec,
    mateboxSpec,
    fixedSpec,
    designAsset,
    inkEnvelope,
    inkScanDegraded,
    setInkEnvelope,
    setInkScanDegraded,
  ]);

  /* §3 flujo R4: slider con imán SOLO en el arrastre (±4°), paso 0.5°. En el
   * termo además se excluye el arco de la media manija. */
  function setRotationClamped(value: number): void {
    const next = thermoSpec
      ? clampThermoRotation(thermoSpec, value, scale, aspect)
      : normalizeRotation(value);
    setDesignRotation(next);
  }

  function handleSlider(value: number): void {
    const next = normalizeRotation(value);
    setRotationClamped(
      thermoSpec || boardSpec ? next : applyMagnet(next, snapMagnet),
    );
  }

  /* §6: al tipear, WYSIWYG de lo válido; el basura no toca el store y al salir
   * (blur/Enter) el campo RESTAURA el último ángulo válido. */
  function handleAngleTyping(text: string): void {
    editingAngleRef.current = true;
    setAngleText(text);
    const parsed = parseRotationInput(text);
    if (parsed === null) {
      setAngleInvalid(true);
      return;
    }
    setAngleInvalid(false);
    setRotationClamped(parsed); // normaliza/clampa — jamás rompe la escena
  }

  function commitAngleBlur(): void {
    editingAngleRef.current = false;
    setAngleInvalid(false);
    setAngleText(angleLabel);
  }

  /* R8 escala: mismo patrón WYSIWYG del ángulo — clamp por FAMILIA paso 0.5%. */
  function applyScale(value: number): void {
    const normalized = mateboxSpec
      ? normalizeMateBoxScaleFor(mateboxSpec, value)
      : boardSpec
        ? normalizeBoardScaleFor(boardSpec, value)
        : boxSpec
          ? normalizeBoxScaleFor(boxSpec, value)
          : thermoSpec
            ? normalizeThermoScaleFor(thermoSpec, value)
            : normalizeScale(value);
    setDesignScale(normalized);
    if (thermoSpec) {
      // El ancho del diseño cambia con la escala: re-clamp del arco libre.
      setDesignRotation(clampThermoRotation(thermoSpec, rotation, normalized, aspect));
    }
  }

  function handleScaleTyping(text: string): void {
    editingScaleRef.current = true;
    setScaleText(text);
    const parsed = parseScaleInput(text);
    if (parsed === null) {
      setScaleInvalid(true);
      return;
    }
    setScaleInvalid(false);
    applyScale(parsed); // normaliza (clamp + paso 0.5%) — jamás fuera de rango
  }

  function commitScaleBlur(): void {
    editingScaleRef.current = false;
    setScaleInvalid(false);
    setScaleText(String(scale));
  }

  function toggleMagnet(): void {
    const next = !snapMagnet;
    setSnapMagnet(next);
    saveSnapMagnet(next); // dispositivo solamente (§5)
  }

  async function handleFile(file: File | null): Promise<void> {
    if (!file) return;
    setFileBusy(true);
    try {
      const canvas = await rasterizeDesignFile(file);
      // R1 (pos 7): la CARGA congela la base (mm): 100 % = trazado tocando el
      // anillo con el D_ext vigente; después solo re-chequea.
      const asset: DesignAsset = {
        canvas,
        name: file.name,
        kind: designKindOf(file),
        // La caja bolsa congela su base al ancho del área frontal del spec;
        // la caja clásica a la tapa (264 mm); la tabla, al área interior.
        baseSideMm: mateboxSpec
          ? mateboxSpec.printWidthMm
          : boardSpec
            ? boardSpec.innerWidthMm
            : boxSpec
              ? boxSpec.printWidthMm
              : fixedSpec
                ? fixedSpec.engravingOuterDiameterMm
                : extDiameter,
      };
      loadDesignAsset(asset);
      // Prototipo: PNG/WebP entran directo en Sticker Color; SVG conserva el modo.
      if (mateboxSpec && designKindOf(file) !== 'svg') setMateBoxMode('sticker');
      if (thermoSpec || boxSpec || boardSpec || mateboxSpec || fixedSpec) {
        /* Ni el termo, la caja, la tabla, la caja bolsa ni el Torpedo usan la
         * envolvente polar del anillo: cada uno mide su propia superficie. */
        setInkEnvelope(null);
        setInkScanDegraded(false);
      } else {
        try {
          setInkEnvelope(measureInkEnvelopeMm(canvas, asset.baseSideMm));
          setInkScanDegraded(false);
        } catch {
          // §6: raster del chequeo falló ⇒ modo envolvente conservador.
          setInkEnvelope(null);
          setInkScanDegraded(true);
        }
      }
      setFileError(null);
    } catch {
      // §6: se conserva la última textura válida y aviso inline.
      setFileError(`No se pudo interpretar "${file.name}". Reintentá el archivo.`);
    } finally {
      setFileBusy(false);
      if (fileRef.current) fileRef.current.value = ''; // re-carga del mismo archivo
    }
  }

  function removeDesign(): void {
    loadDesignAsset(null);
    setInkEnvelope(null); // sin trazado: nada que medir para el motor
    setInkScanDegraded(false);
  }

  /* Feedback de imán (§4): el preset "enganchado" se marca; con imán OFF los
   * marcadores quedan neutros. En el termo los presets son los bordes y el
   * centro del arco libre (la manija no se puede tapar). */
  const snapped =
    thermoSpec || boxSpec || boardSpec || mateboxSpec
      ? null
      : magnetSnappedPreset(rotation, snapMagnet);
  const rotationPresets = mateboxSpec
    ? []
    : boardSpec
      ? BOARD_ROTATION_PRESETS
      : boxSpec
        ? BOX_ROTATION_PRESETS
        : thermoSpec && angleBounds
        ? [
        {
          angle: angleBounds.minDeg,
          label: isMateThermo
            ? 'Izquierda'
            : isBottle
              ? 'Borde Izq'
              : isQuencher
                ? 'Borde Dorso'
                : 'Borde Frente',
        },
        { angle: angleBounds.centerDeg, label: 'Centro' },
        {
          angle: angleBounds.maxDeg,
          label: isMateThermo
            ? 'Derecha'
            : isBottle
              ? 'Borde Der'
              : isQuencher
                ? 'Borde Frente'
                : 'Borde Dorso',
        },
      ]
    : ROTATION_PRESETS;
  /* La botella no tiene manija: sus presets acompañan el frente fijo (el
   * default del prototipo es 72 %). Los mates térmicos usan 50/65/100; los
   * termos conservan 25/45/70/100. */
  const scalePresets = mateboxSpec
    ? [25, 50, 75, 100]
    : boardSpec
      ? [25, 45, 75, 100]
      : boxSpec
        ? [50, 85, 100]
        : thermoSpec
          ? isMateThermo
            ? [50, 65, 100]
            : isBottle
              ? [50, 72, 100]
              : [25, 45, 70, 100]
          : SCALE_PRESETS.map((p) => p.pct);

  /* ─────── R4/R5/R7 — chequeo, banner y Auto del margen ─────── */
  const rExtMm = (fixedSpec?.engravingOuterDiameterMm ?? extDiameter) / 2;
  const rIntMm = (fixedSpec?.engravingInnerDiameterMm ?? intDiameter) / 2;

  const check = useMemo(() => {
    if (!designAsset) return null;
    if (mateboxSpec) {
      return evaluateMateBoxOverflow(mateboxSpec, {
        scalePct: scale,
        aspect,
      });
    }
    if (boardSpec) {
      return evaluateBoardOverflow(boardSpec, {
        scalePct: scale,
        rotationDeg: rotation,
        aspect,
      });
    }
    if (boxSpec) {
      return evaluateBoxOverflow(boxSpec, {
        scalePct: scale,
        rotationDeg: rotation,
        aspect,
      });
    }
    if (thermoSpec) {
      return evaluateThermoOverflow(thermoSpec, {
        scalePct: scale,
        offsetYPct: thermoOffset,
        aspect,
      });
    }
    /* Torpedo: la banda es una tira envolvente, no un anillo; el único riesgo
     * es que la escala > 100 % recorte arriba/abajo el cono. */
    if (fixedSpec) return evaluateTorpedoBandOverflow(torpedoBandHeightMm, scale);
    if (inkEnvelope) return evaluateOverflow(inkEnvelope, rExtMm, rIntMm, scale);
    if (inkScanDegraded) { // §6: modo envolvente (bbox) conservador
      return evaluateOverflowBBox(designAsset.baseSideMm, scale, rExtMm, rIntMm);
    }
    return null; // medición en curso / asset sin trazado
  }, [
    designAsset,
    inkEnvelope,
    inkScanDegraded,
    rExtMm,
    rIntMm,
    scale,
    rotation,
    mateboxSpec,
    boxSpec,
    boardSpec,
    thermoSpec,
    thermoOffset,
    aspect,
    fixedSpec,
    torpedoBandHeightMm,
  ]);

  const overflowing = check?.status === 'overflow';
  const severe =
    overflowing &&
    ((check?.overflowOuterMm ?? 0) >= OVERFLOW_SEVERE_MM ||
      (check?.overflowInnerMm ?? 0) >= OVERFLOW_SEVERE_MM);

  return (
    <div className="rounded-xl border border-line bg-panel p-4 space-y-4">
      {/* Header */}
      <div className="flex items-center gap-2">
        <FileImage className="h-4 w-4 text-accent" aria-hidden />
        <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-accent/80">
          Diseño
        </p>
      </div>
      <div>
        <h2 className="text-base font-semibold text-foreground">Tu arte en el producto</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          {mateboxSpec
            ? 'Subí el arte y ajustá su tamaño y posición. La caja bolsa no rota ni se espeja.'
            : boardSpec
              ? 'Subí el arte y ajustá su rotación y tamaño. La tabla no se espeja.'
              : boxSpec
                ? 'Subí el arte y ajustá su rotación y tamaño. La caja no se espeja.'
                : 'Subí el arte y ajustá rotación, espejo y tamaño. Todo queda guardado con el proyecto.'}
        </p>
      </div>

      {/* ─────────────── SECCIÓN A — ARCHIVO ─────────────── */}
      <section className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted">
          Archivo
        </p>

        <input
          ref={fileRef}
          type="file"
          accept={FILE_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
        />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={fileBusy}
            className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-foreground/90 transition-all hover:border-accent/50 hover:text-foreground disabled:opacity-40 focus:outline-none"
          >
            <ImagePlus className="h-4 w-4" aria-hidden />
            {fileBusy ? 'Procesando…' : 'Subir archivo'}
          </button>
          {designAsset && (
            <span className="flex min-w-0 items-center gap-1.5 rounded-lg border border-line bg-surface-soft px-2.5 py-1.5 text-[11px] text-muted-strong">
              <span className="max-w-[9.5rem] truncate text-foreground" title={designAsset.name}>
                {designAsset.name}
              </span>
              <span className="uppercase tracking-wider text-muted-soft">{designAsset.kind}</span>
              <button
                type="button"
                title="Quitar diseño"
                onClick={removeDesign}
                className="text-muted-soft transition hover:text-danger focus:outline-none"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
        </div>

        {fileError && (
          <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-[11px] leading-relaxed text-warning">
            {fileError} El último diseño válido sigue {boxSpec ? 'estampado' : 'grabado'}.
          </p>
        )}

        {fixedSpec && designAsset && torpedoBandStats?.lowContrast && (
          <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-[11px] leading-relaxed text-warning">
            La imagen quedó casi plana al normalizarla: el relieve no se va a notar. Probá con un
            trazo más definido (claro sobre fondo oscuro, o al revés).
          </p>
        )}

        {/* Vista cenital del anillo (solo mates): en el termo el grabado es
            lateral y se lee en la escena 3D. */}
        {!thermoSpec && !boxSpec && !boardSpec && !mateboxSpec && <EngravingPreview />}

        {!designAsset && !fileError && (
          <p className="text-[11px] leading-relaxed text-muted-soft">
            {mateboxSpec
              ? `Sin diseño: la cara frontal sale lisa. SVG, PNG o WebP con trazado; al cargar se ajusta al área frontal de ${mateboxSpec.printWidthMm} × ${mateboxSpec.printHeightMm} mm. El modo, los colores y la posición se ajustan en Materiales.`
              : boardSpec
                ? 'Sin diseño: la tabla sale lisa. SVG o PNG con trazado; al cargar se ajusta al área interior de 492 × 272 mm. La posición se ajusta con los controles de Materiales.'
                : boxSpec
                  ? 'Sin diseño: la tapa sale lisa. SVG o PNG con trazado; al cargar se ajusta al área imprimible de 264 × 164 mm y la vista previa es en vivo en el 3D.'
                  : thermoSpec
                    ? `Sin diseño: el cuerpo sale liso. SVG o PNG con trazado; al cargar se ajusta a la zona lateral y la posición se regula desde el menú de alineación.`
                    : fixedSpec
                      ? 'Sin diseño: la banda metálica sale lisa. SVG o PNG con trazado; el grabado se proyecta sobre la pared cónica de la banda y la vista previa es en vivo en el 3D.'
                      : 'Sin diseño: la corona sale lisa. SVG o PNG con trazado tocando el anillo; la vista previa es en vivo en el 3D y en el anillo de arriba.'}
          </p>
        )}
      </section>

      <hr className="border-line" />

      {/* La caja bolsa no rota en 2D: su diseño se mueve con X/Y en Materiales. */}
      {!mateboxSpec && (
        <>
      {/* ─────── SECCIÓN B — ALINEACIÓN Y ROTACIÓN DEL GRABADO (360°) ─────── */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted">
            {boardSpec
              ? 'Rotación del Grabado (360°)'
              : boxSpec
                ? 'Rotación del Estampado (360°)'
                : thermoSpec
                  ? isMateThermo
                    ? 'Posición Horizontal del Grabado'
                    : 'Posición Angular del Grabado'
                  : 'Rotación del Grabado (360°)'}
          </p>
          <span className="text-[11px] text-muted-soft">
            {boardSpec
              ? 'plano de la tabla · paso 0.5°'
              : boxSpec
                ? 'plano de la tapa · paso 0.5°'
                : isMateThermo
                  ? 'frente fijo de 90° (±45°)'
                  : isBottle
                    ? 'frente fijo de 114°'
                    : thermoSpec
                      ? 'arco libre (sin manija)'
                      : 'paso 0.5°'}
          </span>
        </div>

        {/* Slider: mate 0–360 · termo sólo el arco libre que deja la manija */}
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={thermoSpec && angleBounds ? angleBounds.minDeg : 0}
            max={thermoSpec && angleBounds ? angleBounds.maxDeg : 360}
            step={0.5}
            value={thermoSpec ? continuousRotation : rotation}
            aria-label={
              boardSpec
                ? 'Rotación del grabado'
                : boxSpec
                  ? 'Rotación del estampado'
                  : isMateThermo
                    ? 'Posición horizontal del grabado'
                    : thermoSpec
                      ? 'Posición angular del grabado'
                      : 'Alineación y rotación del grabado'
            }
            onChange={(e) => handleSlider(Number(e.target.value))}
            className="w-full accent-accent"
          />
        </div>

        {/* Campo numérico adyacente con sufijo ° — sincrónico bidireccional */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            inputMode="decimal"
            value={angleText}
            aria-label="Rotación en grados"
            onChange={(e) => handleAngleTyping(e.target.value)}
            onBlur={commitAngleBlur}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            placeholder="0"
            maxLength={8}
            spellCheck={false}
            className={[
              'h-8 w-[4.5rem] rounded-md border bg-surface px-2 text-right text-xs font-semibold outline-none transition focus:outline-none focus:ring-1',
              angleInvalid
                ? 'border-warning/70 text-warning focus:ring-warning/60'
                : 'border-line text-foreground focus:border-accent/50 focus:ring-accent/40',
            ].join(' ')}
          />
          <span className="text-xs text-muted-soft">°</span>
          <span className="flex-1 text-right text-[11px] text-muted-soft">
            {snapped !== null ? 'imán activo' : angleInvalid ? 'se ajusta al salir' : 'ajuste continuo'}
          </span>
        </div>

        {/* 4 presets R4 — fijan EXACTO con imán ON u OFF */}
        <div className="flex flex-wrap gap-1.5">
          {rotationPresets.map((preset) => {
            const active = thermoSpec
              ? Math.abs(continuousRotation - preset.angle) < 0.26
              : snapped !== null
                ? snapped === preset.angle
                : rotation === preset.angle;
            return (
              <button
                key={`${preset.angle}-${preset.label}`}
                type="button"
                onClick={() => setRotationClamped(preset.angle)}
                title={`Fija exactamente ${preset.angle}°`}
                className={[
                  'rounded-lg border px-2 py-1.5 text-[11px] transition-all focus:outline-none',
                  active
                    ? 'border-accent ring-2 ring-accent bg-accent/10 text-foreground'
                    : 'border-line text-muted hover:border-accent/50 hover:text-foreground',
                ].join(' ')}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Imán configurable R4 (±4°) — solo mates (el termo tiene arco propio;
            la caja rota en 2D y no usa imán). */}
        <div className="flex items-center justify-between gap-2">
          {boardSpec ? (
            <span className="text-[11px] text-muted-soft">
              Rotación 2D sobre el área interior; la tabla no tiene imán ni espejo.
            </span>
          ) : boxSpec ? (
            <span className="text-[11px] text-muted-soft">
              Rotación 2D sobre la tapa; la caja no tiene imán ni espejo.
            </span>
          ) : thermoSpec ? (
            <span className="text-[11px] text-muted-soft">
              {isMateThermo
                ? 'El frente fijo de 90° (±45°) limita el grabado; el dorso queda libre.'
                : isBottle
                  ? 'El frente fijo de 114° limita el grabado; el dorso queda libre.'
                  : isQuencher
                    ? 'La manija del vaso bloquea el costado derecho; el diseño se mueve dentro del arco libre de 324°.'
                    : thermoSpec.geometry === 'system'
                      ? 'La manija táctica bloquea el costado derecho; el diseño se mueve dentro del arco libre.'
                      : 'La media manija bloquea el costado izquierdo; el diseño se mueve dentro del arco libre.'}
            </span>
          ) : (
            <label className="flex cursor-pointer select-none items-center gap-2 text-[11px] text-muted-strong">
              <input
                type="checkbox"
                checked={snapMagnet}
                onChange={toggleMagnet}
                className="accent-accent"
              />
              <Magnet className={`h-3.5 w-3.5 ${snapMagnet ? 'text-accent' : 'text-muted-soft'}`} />
              Imán en 0°/90°/180°/270°
            </label>
          )}
          <button
            type="button"
            onClick={() => setRotationClamped(thermoSpec && angleBounds ? angleBounds.centerDeg : 0)}
            title={
              boardSpec || boxSpec
                ? 'Vuelve a 0° conservando la escala'
                : 'Vuelve al centro conservando escala y espejo'
            }
            className="flex items-center gap-1 text-[11px] text-muted-soft transition hover:text-muted-strong focus:outline-none"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>

        {/* Espejo horizontal R2 (spec_rotacion): pipeline Escala→Espejo→Rotación.
            La caja no tiene espejo: su estampado se orienta solo con rotación 2D. */}
        {!boxSpec && !boardSpec && !mateboxSpec && (
          <label className="flex cursor-pointer select-none items-center gap-2 text-[11px] text-muted-strong">
            <input
              type="checkbox"
              checked={mirror}
              onChange={() => setDesignMirror(!mirror)}
              className="accent-accent"
            />
            <FlipHorizontal2 className={`h-3.5 w-3.5 ${mirror ? 'text-accent' : 'text-muted-soft'}`} />
            Espejo del grabado
            <span className="ml-auto text-[11px] text-muted-soft">
              {mirror ? 'invertido sobre eje vertical' : 'normal'}
            </span>
          </label>
        )}

        {/* Torpedo: polaridad del relieve de la banda. El archivo se normaliza
            solo; el switch cambia bajo relieve (hundido) por alto relieve. */}
        {fixedSpec && designAsset && (
          <label className="flex cursor-pointer select-none items-center gap-2 text-[11px] text-muted-strong">
            <input
              type="checkbox"
              checked={torpedoBandInvert}
              onChange={() => setTorpedoBandDesign({ invert: !torpedoBandInvert })}
              className="accent-accent"
            />
            Invertir relieve (bajo ↔ alto)
            <span className="ml-auto text-[11px] text-muted-soft">
              {torpedoBandInvert ? 'alto relieve' : 'bajo relieve'}
            </span>
          </label>
        )}

        {/* Termo: la zona de grabado es lateral, no la corona ⇒ posición
            vertical libre dentro del cuerpo y negativo (invertido). */}
        {thermoSpec && (
          <div className="space-y-3 rounded-xl border border-line bg-surface-soft p-3">
            <div className="flex items-baseline justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted">
                Posición vertical
              </p>
              <span className="text-[11px] text-muted-soft">-100 abajo · 100 arriba</span>
            </div>
            <div className="flex items-center gap-3">
              <MoveVertical className="h-3.5 w-3.5 shrink-0 text-muted-soft" />
              <input
                type="range"
                min={-100}
                max={100}
                step={THERMO_OFFSET_STEP_PCT}
                value={thermoOffset}
                aria-label="Posición vertical del grabado"
                onChange={(e) => setThermoOffset(Number(e.target.value))}
                className="w-full accent-accent"
              />
              <span className="w-10 shrink-0 text-right font-mono text-[11px] text-muted">
                {thermoOffset > 0 ? `+${thermoOffset}` : thermoOffset}
              </span>
            </div>
            <label className="flex cursor-pointer select-none items-center gap-2 text-[11px] text-muted-strong">
              <input
                type="checkbox"
                checked={thermoInvert}
                onChange={() => setThermoInvert(!thermoInvert)}
                className="accent-accent"
              />
              Grabado invertido (negativo)
              <span className="ml-auto text-[11px] text-muted-soft">
                {thermoInvert ? 'fondo quemado' : 'trazo quemado'}
              </span>
            </label>
          </div>
        )}
      </section>

      <hr className="border-line" />
        </>
      )}

      {/* ─────── SECCIÓN C — TAMAÑO / ESCALA DEL GRABADO (pos 7) ─────── */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted">
            {mateboxSpec
              ? 'Tamaño / Escala del Diseño'
              : boxSpec
                ? 'Tamaño / Escala del Estampado'
                : 'Tamaño / Escala del Grabado'}
          </p>
          {SHOW_SCALE_HELP && (
            <span className="text-[11px] text-muted-soft">
              {mateboxSpec ? 'paso 1%' : 'paso 0.5%'}
            </span>
          )}
        </div>

        {/* Badge de estado de margen R5 (§4: junto al banner) */}
        {SHOW_SCALE_HELP && (
          <div className="flex items-center justify-between gap-2">
            {!check ? (
              <span className="rounded-full border border-line bg-surface-soft px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-soft">
                {designAsset ? 'midiendo trazado…' : 'sin diseño'}
              </span>
            ) : overflowing ? (
              <span className="rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-warning">
                {mateboxSpec
                  ? '⚠ Fuera del área frontal'
                  : boardSpec
                    ? '⚠ Fuera del área interior'
                    : boxSpec
                      ? '⚠ Fuera del área de la tapa'
                      : fixedSpec
                        ? '⚠ La tira se recorta'
                        : '⚠ Con riesgo de chorreo'}
              </span>
            ) : (
              <span className="rounded-full border border-success/40 bg-success/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-success">
                {mateboxSpec
                  ? 'Dentro del área frontal'
                  : boardSpec
                    ? 'Dentro del área interior'
                    : boxSpec
                      ? 'Dentro del área de la tapa'
                      : fixedSpec
                        ? 'Dentro de la banda'
                        : 'Dentro de zona segura'}
              </span>
            )}
            {!thermoSpec && !boxSpec && !boardSpec && !mateboxSpec && inkScanDegraded && designAsset && (
              <span className="text-[11px] text-warning/80">Detección aproximada</span>
            )}
          </div>
        )}

        {/* Banner R5 — redacción EXACTA de la spec */}
        {SHOW_SCALE_HELP && overflowing && check && (
          <p
            className={[
              'flex gap-2 rounded-lg px-3 py-2 text-[11px] leading-relaxed',
              severe
                ? 'border border-danger/50 bg-danger/10 text-danger'
                : 'border border-warning/40 bg-warning/10 text-warning',
            ].join(' ')}
          >
            <span>⚠️</span>
            <span aria-live="polite">
              {mateboxSpec
                ? mateBoxOverflowText(check)
                : boardSpec
                  ? boardOverflowText(check)
                  : boxSpec
                    ? boxOverflowText(check)
                    : thermoSpec
                      ? thermoOverflowText(check, thermoSpec)
                      : fixedSpec
                        ? torpedoOverflowBannerText(check)
                        : overflowBannerText(check)}
            </span>
          </p>
        )}

        {SHOW_SCALE_HELP && (
          <p className="text-[11px] leading-relaxed text-muted-soft">
            {mateboxSpec ? (
              <>
                El <span className="text-muted">100%</span> es el área frontal completa de{' '}
                {mateboxSpec.printWidthMm} × {mateboxSpec.printHeightMm} mm (
                {mateboxSpec.printMarginMm} mm de margen en los cuatro bordes). El diseño se mueve
                con los sliders X/Y de Materiales. La escala va de {mateboxSpec.minScalePct}% a{' '}
                {mateboxSpec.maxScalePct}%.
              </>
            ) : boardSpec ? (
              <>
                El <span className="text-muted">100%</span> es el área interior con 2.5 % de
                margen (492 × 272 mm). La rotación se compensa para que el grabado siempre entre en
                el área y no invada la canaleta antiderrame. La escala va de{' '}
                {boardSpec.minScalePct}% a {boardSpec.maxScalePct}%.
              </>
            ) : boxSpec ? (
              <>
                El <span className="text-muted">100%</span> es la tapa completa (264 × 164 mm).
                La rotación se compensa para que el estampado siempre entre en el área imprimible.
                La escala va de {boxSpec.minScalePct}% a {boxSpec.maxScalePct}%.
              </>
            ) : thermoSpec ? (
              <>
                El diseño se ajusta a la zona lateral del cuerpo y su posición se regula con
                los controles de alineación del menú. La escala va de {thermoSpec.minScalePct}% a{' '}
                {thermoSpec.maxScalePct}% y el margen se recalcula al instante.
              </>
            ) : fixedSpec ? (
              <>
                El <span className="text-muted-strong">100%</span> es la tira completa: cubre todo
                el ancho y el alto de la banda metálica. La rotación la desplaza alrededor del cono
                y la escala por encima del 100% recorta arriba/abajo el diseño.
              </>
            ) : (
              <>
                El <span className="text-muted-strong">100%</span> queda fijado al cargar el
                archivo: la envolvente toca el anillo. Cambiar las medidas no re-escala el diseño,
                solo vuelve a revisar que entre.
              </>
            )}
          </p>
        )}

        {/* Slider de escala: mate 70–110 · termo 10–100 (R8) */}
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={scaleMin}
            max={scaleMax}
            step={scaleStep}
            value={scale}
            aria-label={
              mateboxSpec
                ? 'Escala del diseño'
                : boardSpec
                  ? 'Escala del grabado'
                  : boxSpec
                    ? 'Escala del estampado'
                    : 'Escala del grabado'
            }
            onChange={(e) => applyScale(Number(e.target.value))}
            className="w-full accent-accent"
          />
        </div>

        {/* Campo numérico adyacente con sufijo % — sincrónico bidireccional */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            inputMode="decimal"
            value={scaleText}
            aria-label="Escala en porcentaje"
            onChange={(e) => handleScaleTyping(e.target.value)}
            onBlur={commitScaleBlur}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            placeholder={
              mateboxSpec
                ? String(mateboxSpec.defaultScalePct)
                : boardSpec
                  ? String(boardSpec.defaultScalePct)
                  : boxSpec
                    ? String(boxSpec.defaultScalePct)
                    : thermoSpec
                      ? String(thermoSpec.defaultScalePct)
                      : '100'
            }
            maxLength={7}
            spellCheck={false}
            className={[
              'h-8 w-[4.5rem] rounded-md border bg-surface px-2 text-right text-xs font-semibold outline-none transition focus:outline-none focus:ring-1',
              scaleInvalid
                ? 'border-warning/70 text-warning focus:ring-warning/60'
                : 'border-line text-foreground focus:border-accent/50 focus:ring-accent/40',
            ].join(' ')}
          />
          <span className="text-xs text-muted-soft">%</span>
          {SHOW_SCALE_HELP && (
            <span className="flex-1 text-right text-[11px] text-muted-soft">
              {scaleInvalid ? 'se ajusta al salir' : `${scaleLabel} aplicada`}
            </span>
          )}
        </div>

        {/* Presets de escala por producto (botella 50/72/100 · termo 25/45/70/100 · mate 85/90/100). */}
        <div className="flex flex-wrap items-center gap-1.5">
          {scalePresets.map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => applyScale(pct)}
              title={SHOW_SCALE_HELP ? `Fija la escala en ${pct}%` : undefined}
              className={[
                'rounded-lg border px-2 py-1.5 text-[11px] transition-all focus:outline-none',
                scale === pct
                  ? 'border-accent ring-2 ring-accent bg-accent/10 text-foreground'
                  : 'border-line text-muted hover:border-accent/50 hover:text-foreground',
              ].join(' ')}
            >
              {pct}%
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
