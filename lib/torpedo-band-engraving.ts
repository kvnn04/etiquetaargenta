/* ============================================================================
 * MATE TORPEDO — RELIEVE DE LA BANDA METÁLICA (tira + cincelado)
 * ----------------------------------------------------------------------------
 * El prototipo `Mate_torpedo.html` NO graba la banda con un diseño anular de
 * virola: carga una imagen panorámica (2048×256) y la envuelve alrededor del
 * cono exterior. Las UV del cono son las de un cilindro (u da la vuelta, v
 * recorre el alto), así que el archivo se lee como una tira continua.
 *
 * El acabado NO pinta el diseño: la luminancia INVERTIDA es SOLO altura. El
 * compositor normaliza la imagen (alfa o fondo claro ⇒ trazo claro sobre negro
 * opaco) y después aplica la polaridad elegida en el panel:
 *   · BLANCO del archivo = zona hundida/cincelada (altura 0) en bajo relieve;
 *   · NEGRO del archivo = superficie del metal (altura 1);
 *   · con `invert` activo el trazo sube (alto relieve).
 * El color, el brillo y el metalness del metal quedan intactos (salen del PBR
 * de Materiales). El mapa de altura se compone en alta resolución
 * (2048×512), se suaviza con blur y alimenta:
 *   · un Normal Map (pendiente física en mm) para los biseles;
 *   · el canal R del mismo mapa como aoMap (zonas hundidas más oscuras);
 *   · el canal G como roughnessMap (zonas hundidas más opacas).
 * Así la luz produce brillos y sombras en los bordes, sin negros pintados
 * sobre el albedo.
 *
 * Este compositor traduce el ráster de trabajo cuadrado del editor (2048²,
 * contain-fit) a esa tira:
 *   · recupera el rectángulo REAL de la imagen cargada (marco con alfa);
 *   · la estira a la banda completa (100 % = ancho y alto de la banda);
 *   · la rotación desplaza la tira alrededor del mate (0° = frente);
 *   · el espejo la invierte sobre el eje vertical;
 *   · la escala la acerca/aleja desde el centro (repetición horizontal).
 *
 * Es client-only (canvas 2D). El compositor anular compartido de las virolas
 * sigue viviendo en `lib/compose-engraving.ts` sin cambios.
 * ============================================================================ */

import {
  BAND_RELIEF_HEIGHT_BLUR_PX,
  bandHeightFromLuminance,
  bandNormalFromHeight,
  bandReliefFromHeight,
  blurHeightPixels,
  normalizeBandReliefCanvas,
  rgbaCanvas,
  writeScaledCanvas,
} from '@/lib/band-relief';
import { normalizeRotation } from '@/lib/design';
import { normalizeScale, type OverflowCheck } from '@/lib/overflow';

/** Tira canónica del prototipo (misma proporción que el HTML). */
export const TORPEDO_BAND_CANVAS_W = 2048;
export const TORPEDO_BAND_CANVAS_H = 256;

/** Lienzo de trabajo del relieve: mínimo 2048×512 (el trazo se lee mejor). */
export const TORPEDO_BAND_RELIEF_W = 2048;
export const TORPEDO_BAND_RELIEF_H = 512;

/**
 * Profundidad FÍSICA que representa el blanco/negro del archivo (mm). Se usa
 * para calcular la pendiente real del Normal Map: el centro del trazo baja
 * 0.5 mm respecto del metal liso. No altera el color ni el brillo.
 */
export const TORPEDO_BAND_RELIEF_DEPTH_MM = 0.5;

/** Suavizado del mapa de altura a 2048 px de ancho (bisel del cincelado). */
export const TORPEDO_BAND_HEIGHT_BLUR_PX = BAND_RELIEF_HEIGHT_BLUR_PX;

/**
 * AO del mapa de relieve: 0.55 deja el fondo del trazo con el 45 % de la luz
 * indirecta, mientras que la superficie lisa conserva el 100 % del brillo.
 */
export const TORPEDO_BAND_AO_INTENSITY = 0.55;

/**
 * Rugosidad del canal G en la superficie lisa. El material divide la
 * rugosidad PBR por este valor: la superficie conserva su acabado y las zonas
 * hundidas (G = 1) quedan más opacas.
 */
export const TORPEDO_BAND_ROUGHNESS_SURFACE = 0.6;

export interface TorpedoBandSourceRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const SOURCE_SCAN_SIZE = 256;
const SOURCE_ALPHA_THRESHOLD = 8;
const sourceRectCache = new WeakMap<HTMLCanvasElement, TorpedoBandSourceRect | null>();

/**
 * Rectángulo que ocupa la imagen cargada dentro del ráster cuadrado 2048².
 * El rasterizador hace contain-fit: fuera de la imagen el alfa es 0, así que
 * un barrido de alfa recupera el aspecto original (una tira 2048×256 queda
 * como una franja horizontal) sin guardar metadatos extra en el asset.
 */
export function torpedoBandSourceRect(
  asset: HTMLCanvasElement,
): TorpedoBandSourceRect | null {
  const cached = sourceRectCache.get(asset);
  if (cached !== undefined) return cached;
  if (typeof document === 'undefined') return null;

  const scan = document.createElement('canvas');
  scan.width = SOURCE_SCAN_SIZE;
  scan.height = SOURCE_SCAN_SIZE;
  const ctx = scan.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.clearRect(0, 0, SOURCE_SCAN_SIZE, SOURCE_SCAN_SIZE);
  ctx.drawImage(asset, 0, 0, SOURCE_SCAN_SIZE, SOURCE_SCAN_SIZE);
  const data = ctx.getImageData(0, 0, SOURCE_SCAN_SIZE, SOURCE_SCAN_SIZE).data;

  let minX = SOURCE_SCAN_SIZE;
  let minY = SOURCE_SCAN_SIZE;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < SOURCE_SCAN_SIZE; y++) {
    for (let x = 0; x < SOURCE_SCAN_SIZE; x++) {
      if (data[(y * SOURCE_SCAN_SIZE + x) * 4 + 3] < SOURCE_ALPHA_THRESHOLD) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX || maxY < minY) {
    sourceRectCache.set(asset, null);
    return null;
  }

  const sx = asset.width / SOURCE_SCAN_SIZE;
  const sy = asset.height / SOURCE_SCAN_SIZE;
  const x = minX <= 1 ? 0 : Math.floor(minX * sx);
  const y = minY <= 1 ? 0 : Math.floor(minY * sy);
  const right = maxX >= SOURCE_SCAN_SIZE - 2 ? asset.width : Math.ceil((maxX + 1) * sx);
  const bottom = maxY >= SOURCE_SCAN_SIZE - 2 ? asset.height : Math.ceil((maxY + 1) * sy);
  const rect: TorpedoBandSourceRect = {
    x,
    y,
    w: Math.max(1, right - x),
    h: Math.max(1, bottom - y),
  };
  sourceRectCache.set(asset, rect);
  return rect;
}

/**
 * Tira continua de la banda: fondo NEGRO (tras invertir la luminancia, el
 * negro es la superficie del metal) y la imagen repetida a izquierda/derecha
 * para que la costura trasera nunca muestre un hueco. El archivo se normaliza
 * ANTES de dibujar (trazo claro sobre negro opaco): los PNG con alfa o fondo
 * claro no quedan planos ni con la polaridad cambiada.
 */
function renderBandStrip(
  width: number,
  height: number,
  asset: HTMLCanvasElement | null,
  rotationDeg: number,
  mirror: boolean,
  scalePct: number,
): HTMLCanvasElement {
  const strip = document.createElement('canvas');
  strip.width = width;
  strip.height = height;
  const ctx = strip.getContext('2d', { willReadFrequently: true });
  if (!ctx) return strip;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);
  if (!asset) return strip;

  const rect = torpedoBandSourceRect(asset);
  if (!rect) return strip;
  /* Normalizar DESPUÉS de recortar el rectángulo real: el alfa del contain-fit
   * cuadrado no debe mezclarse con el de la imagen. */
  const normalized = normalizeBandReliefCanvas(asset, rect);
  if (!normalized) return strip;
  const band = normalized.canvas;

  const scale = normalizeScale(scalePct) / 100;
  /* 0° = tira centrada al frente. La rotación del panel mueve la tira
   * alrededor de la banda (0/90/180/270 = Frente/Der/Dorso/Izq), no la
   * inclina: el arte se mantiene derecho sobre el cono. Un giro completo
   * equivale a la misma fase, así que se normaliza a ±medio ancho. */
  const rawPhase = (normalizeRotation(rotationDeg) / 360) * width;
  const phasePx = rawPhase > width / 2 ? rawPhase - width : rawPhase;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.save();
  ctx.translate(width / 2 + phasePx, height / 2);
  if (mirror) ctx.scale(-1, 1);
  ctx.scale(scale, scale);
  /* Repite la tira en el espacio YA escalado: las copias tilean sin
   * separación y cubren todo el ancho visible. */
  const copies = Math.max(1, Math.ceil(1 / scale));
  for (let copy = -copies; copy <= copies; copy++) {
    ctx.drawImage(band, copy * width - width / 2, -height / 2, width, height);
  }
  ctx.restore();
  return strip;
}

export interface TorpedoBandReliefTargets {
  /** Mapa de relieve: R = altura invertida, G = rugosidad (ver compositor). */
  height: HTMLCanvasElement;
  /** Normal Map (espacio tangente) para el material/vista; omítelo si no se usa. */
  normal?: HTMLCanvasElement | null;
}

/**
 * Luminancia INVERTIDA como mapa de altura RGBA (0–255). El blanco del archivo
 * es el trazo hundido (0) y el negro es la superficie del metal (255): así las
 * letras quedan grabadas hacia adentro y no como relieve saliente. El canal
 * alfa queda opaco.
 */
export function torpedoBandHeightFromStrip(
  src: Uint8ClampedArray | Uint8Array,
  invert = false,
): Uint8ClampedArray {
  return bandHeightFromLuminance(src, invert);
}

/**
 * Normal Map (espacio tangente, convención OpenGL: +Y hacia arriba) derivado
 * del mapa de altura. `+u` recorre la circunferencia y `+v` sube por la
 * generatriz. La pendiente se calcula con los mm REALES de la tira: así el
 * bisel se ve igual en el editor, la Ficha HD y el visor. El gradiente se
 * envuelve en X (la textura es Repeat) y se limita en Y (los bordes son lisos).
 */
export function torpedoBandNormalFromHeight(
  height: Uint8ClampedArray | Uint8Array,
  width: number,
  heightPx: number,
  circumferenceMm: number,
  slantMm: number,
  depthMm = TORPEDO_BAND_RELIEF_DEPTH_MM,
): Uint8ClampedArray {
  return bandNormalFromHeight(
    height,
    width,
    heightPx,
    circumferenceMm,
    slantMm,
    depthMm,
  );
}

/**
 * Empaqueta el mapa de altura en los canales que consume el material:
 *   · R = altura (aoMap: 1 = metal liso, 0 = fondo hundido);
 *   · G = rugosidad (roughnessMap: 0.6 en la superficie, 1 en lo hundido);
 *   · B = altura (para que el mapa siga siendo legible como altura).
 * El alfa queda opaco. Se usa el MISMO mapa suavizado para AO y rugosidad.
 */
export function torpedoBandReliefFromHeight(
  src: Uint8ClampedArray | Uint8Array,
): Uint8ClampedArray {
  return bandReliefFromHeight(src, TORPEDO_BAND_ROUGHNESS_SURFACE);
}

/**
 * Compone los mapas de RELIEVE de la banda. No genera color: el metal sale del
 * material (preset/HEX) y el archivo solo describe qué zonas están hundidas.
 * El canvas de altura empaqueta dos datos en canales (los lee el material):
 *   · R = altura invertida (blanco del archivo hundido, negro = metal);
 *   · G = multiplicador de rugosidad (superficie 0.6, zona hundida 1).
 * `bandCircumferenceMm` y `bandSlantMm` son las medidas REALES de la tira
 * desplegada: con ellas la pendiente del Normal Map queda en mm reales, no en
 * píxeles (así el bisel se ve igual de profundo en cualquier resolución).
 */
export function composeTorpedoBandReliefMaps(
  targets: TorpedoBandReliefTargets,
  asset: HTMLCanvasElement | null,
  rotationDeg: number,
  mirror: boolean,
  scalePct: number,
  bandCircumferenceMm: number,
  bandSlantMm: number,
  invert = false,
): void {
  const outW = Math.max(1, Math.round(targets.height.width));
  const outH = Math.max(1, Math.round(targets.height.height));
  if (outW <= 0 || outH <= 0) return;

  /* Aunque la vista previa pida una tira chica, el relieve se calcula a
   * 2048×512 (mínimo): el blur y la pendiente se resuelven con detalle real. */
  const width = Math.max(outW, TORPEDO_BAND_RELIEF_W);
  const height = Math.max(outH, TORPEDO_BAND_RELIEF_H);

  const strip = renderBandStrip(width, height, asset, rotationDeg, mirror, scalePct);
  const stripCtx = strip.getContext('2d', { willReadFrequently: true });
  if (!stripCtx) return;

  const src = stripCtx.getImageData(0, 0, width, height).data;
  const rawHeight = bandHeightFromLuminance(src, invert);

  /* El mapa de altura se suaviza: el bisel no es un borde duro de 1 píxel,
   * tiene una transición que la luz puede leer como pendiente continua. */
  const blurPx = Math.max(
    0.5,
    (TORPEDO_BAND_HEIGHT_BLUR_PX * width) / TORPEDO_BAND_RELIEF_W,
  );
  const smooth = blurHeightPixels(rawHeight, width, height, blurPx);
  if (!smooth) return;

  /* Empaqueta altura (R) y rugosidad (G). El material usa el MISMO mapa como
   * aoMap (lee R) y roughnessMap (lee G), sin texturas adicionales. */
  const reliefCanvas = rgbaCanvas(
    bandReliefFromHeight(smooth, TORPEDO_BAND_ROUGHNESS_SURFACE),
    width,
    height,
  );
  if (!reliefCanvas) return;
  writeScaledCanvas(targets.height, reliefCanvas, outW, outH);

  if (!targets.normal) return;

  const normalCanvas = rgbaCanvas(
    bandNormalFromHeight(
      smooth,
      width,
      height,
      bandCircumferenceMm,
      bandSlantMm,
      TORPEDO_BAND_RELIEF_DEPTH_MM,
    ),
    width,
    height,
  );
  if (!normalCanvas) return;
  writeScaledCanvas(targets.normal, normalCanvas, outW, outH);
}

/**
 * Chequeo de la banda: la tira cubre la superficie desplegada por diseño, así
 * que no hay desborde de anillo. Solo la escala > 100 % recorta los bordes
 * superior/inferior del cono (la tira se acerca desde el centro).
 */
export function evaluateTorpedoBandOverflow(
  bandHeightMm: number,
  scalePct: number,
): OverflowCheck {
  const k = normalizeScale(scalePct) / 100;
  const overflowMm = Math.max(0, (bandHeightMm * k - bandHeightMm) / 2);
  const overflowOuter = overflowMm > 0.05;
  return {
    status: overflowOuter ? 'overflow' : 'safe',
    overflowOuter,
    overflowInner: false,
    overflowOuterMm: Number(overflowMm.toFixed(1)),
    overflowInnerMm: 0,
  };
}
