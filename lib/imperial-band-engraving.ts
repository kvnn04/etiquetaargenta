/* ============================================================================
 * MATE IMPERIAL — RELIEVE DE LA BANDA METÁLICA
 * ----------------------------------------------------------------------------
 * La banda Imperial es un lathe cerrado: la cara exterior es la franja
 * v=0.25…0.5 del UV (con `flipY` cae en y=0.5…0.75 del canvas). Fuera de esa
 * franja el mapa queda NEUTRO para que las caras internas y los cantos no
 * reciban relieve.
 *
 * El acabado NO pinta el diseño: la luminancia INVERTIDA es SOLO altura. El
 * compositor normaliza la imagen (alfa o fondo claro ⇒ trazo claro sobre negro
 * opaco) y después aplica la polaridad elegida en el panel:
 *   · BLANCO del archivo = zona hundida/cincelada (altura 0) en bajo relieve;
 *   · NEGRO del archivo = superficie del metal (altura 1);
 *   · con `invert` activo el trazo sube (alto relieve).
 * El color, el brillo y el metalness quedan intactos (salen del PBR de
 * Materiales). El mapa de altura se compone en alta resolución (2048×512),
 * se suaviza y alimenta:
 *   · un Normal Map con pendiente física en mm para los biseles;
 *   · el canal R del mismo mapa como aoMap (zonas hundidas más oscuras);
 *   · el canal G como roughnessMap (zonas hundidas más opacas).
 *
 * El acabado del panel cambia SOLO la respuesta del material:
 *   · `cincelado` ⇒ más contraste de AO y fondo más opaco;
 *   · `relieve`   ⇒ hundido más sutil.
 * Es client-only (canvas 2D).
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
import {
  IMPERIAL_BAND_TEXTURE_H,
  IMPERIAL_BAND_TEXTURE_W,
  type ImperialBandDesignConfig,
  type ImperialBandFinish,
} from '@/lib/imperial-design';

/** Cara exterior en el canvas: el lathe la mapea a v=0.25…0.5 y flipY la baja. */
export const IMPERIAL_BAND_STRIP_TOP = 0.5;
export const IMPERIAL_BAND_STRIP_BOTTOM = 0.75;

/** Lienzo de trabajo del relieve de la banda (mínimo 2048×512). */
export const IMPERIAL_BAND_RELIEF_W = 2048;
export const IMPERIAL_BAND_RELIEF_H = 512;

/** Suavizado del mapa de altura a 2048 px de ancho (bisel del cincelado). */
export const IMPERIAL_BAND_HEIGHT_BLUR_PX = BAND_RELIEF_HEIGHT_BLUR_PX;

/**
 * El slider de profundidad (0.005–0.045) se interpreta como mm visuales:
 * 0.02 (default) = 0.5 mm, el mismo hundido de referencia del Torpedo.
 */
export const IMPERIAL_BAND_RELIEF_MM_PER_DEPTH = 25;

/**
 * AO del mapa de relieve por acabado. `cincelado` deja el fondo del trazo con
 * el 35 % de la luz indirecta; `relieve` lo deja más cerca del metal liso.
 */
export const IMPERIAL_BAND_AO_INTENSITY: Record<ImperialBandFinish, number> = {
  cincelado: 0.65,
  relieve: 0.35,
};

/**
 * Rugosidad del canal G en la superficie lisa. El material divide la rugosidad
 * PBR por este valor: la superficie conserva su acabado y las zonas hundidas
 * (G = 1) quedan más opacas. `cincelado` marca más el fondo que `relieve`.
 */
export const IMPERIAL_BAND_ROUGHNESS_SURFACE: Record<ImperialBandFinish, number> = {
  cincelado: 0.55,
  relieve: 0.72,
};

/** Profundidad física (mm) que representa el slider de relieve. */
export function imperialBandReliefDepthMm(depth: number): number {
  const safe = Number.isFinite(depth) ? depth : 0.02;
  const clamped = Math.min(0.045, Math.max(0.005, safe));
  return Number((clamped * IMPERIAL_BAND_RELIEF_MM_PER_DEPTH).toFixed(4));
}

export interface ImperialBandReliefTargets {
  /** Mapa de relieve: R = altura invertida, G = rugosidad. */
  height: HTMLCanvasElement;
  /** Normal Map (espacio tangente) para el material; omítelo si no se usa. */
  normal?: HTMLCanvasElement | null;
}

/**
 * Tira de la banda: fondo NEGRO (tras invertir la luminancia, el negro es la
 * superficie del metal) y la imagen repetida horizontalmente. El negro también
 * rellena las zonas transparentes del PNG: el metal liso queda a la vista.
 */
function renderImperialBandStrip(
  width: number,
  height: number,
  asset: HTMLCanvasElement | null,
  repeat: number,
  mirror: boolean,
): HTMLCanvasElement {
  const strip = document.createElement('canvas');
  strip.width = width;
  strip.height = height;
  const ctx = strip.getContext('2d', { willReadFrequently: true });
  if (!ctx) return strip;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);
  if (!asset) return strip;

  const tiles = Math.max(1, Math.round(repeat));
  const tileW = width / tiles;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.save();
  if (mirror) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  for (let i = 0; i < tiles; i++) {
    ctx.drawImage(asset, i * tileW, 0, tileW, height);
  }
  ctx.restore();
  return strip;
}

/** Rellena un mapa con el valor neutro fuera de la franja exterior. */
function makeReliefMap(width: number, height: number, surfaceRoughness: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const surfaceByte = Math.round(surfaceRoughness * 255);
  /* R = altura 1, G = rugosidad de superficie, B = altura. */
  ctx.fillStyle = `rgb(255, ${surfaceByte}, 255)`;
  ctx.fillRect(0, 0, width, height);
  return canvas;
}

function makeNormalMap(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  /* Normal neutra (0, 0, 1) en espacio tangente. */
  ctx.fillStyle = 'rgb(128, 128, 255)';
  ctx.fillRect(0, 0, width, height);
  return canvas;
}

/**
 * Compone los mapas de RELIEVE de la banda Imperial. No genera color: el metal
 * sale del material (preset/HEX) y el archivo solo describe qué zonas están
 * hundidas. `bandCircumferenceMm` y `bandSlantMm` son las medidas REALES de la
 * cara exterior desplegada; con ellas el bisel del Normal Map queda en mm.
 */
export function composeImperialBandReliefMaps(
  targets: ImperialBandReliefTargets,
  asset: HTMLCanvasElement | null,
  config: ImperialBandDesignConfig,
  bandCircumferenceMm: number,
  bandSlantMm: number,
): void {
  const outW = Math.max(1, Math.round(targets.height.width));
  const outH = Math.max(1, Math.round(targets.height.height));

  /* Composición canónica 2048×1024 (la franja exterior mide 2048×256) y tira
   * de trabajo 2048×512: el blur y la pendiente se resuelven con detalle real
   * aunque la textura final se muestree más chica. */
  const mapW = Math.max(outW, IMPERIAL_BAND_TEXTURE_W);
  const mapH = Math.max(outH, IMPERIAL_BAND_TEXTURE_H);
  const yTop = Math.round(mapH * IMPERIAL_BAND_STRIP_TOP);
  const yBottom = Math.round(mapH * IMPERIAL_BAND_STRIP_BOTTOM);
  const stripH = Math.max(1, yBottom - yTop);
  const workW = Math.max(mapW, IMPERIAL_BAND_RELIEF_W);
  const workH = Math.max(stripH, IMPERIAL_BAND_RELIEF_H);

  /* Normalización automática: el archivo puede venir con alfa (PNG escaneado)
   * o con fondo claro. El contrato del compositor es SIEMPRE trazo claro sobre
   * negro opaco; si no, el relieve queda plano o con la polaridad cambiada. */
  const normalized = asset ? normalizeBandReliefCanvas(asset) : null;
  const strip = renderImperialBandStrip(
    workW,
    workH,
    normalized?.canvas ?? null,
    config.repeat,
    config.mirror,
  );
  const stripCtx = strip.getContext('2d', { willReadFrequently: true });
  if (!stripCtx) return;
  const src = stripCtx.getImageData(0, 0, workW, workH).data;
  const rawHeight = bandHeightFromLuminance(src, config.invert);

  const blurPx = Math.max(
    0.5,
    (IMPERIAL_BAND_HEIGHT_BLUR_PX * workW) / IMPERIAL_BAND_RELIEF_W,
  );
  const smooth = blurHeightPixels(rawHeight, workW, workH, blurPx);
  if (!smooth) return;

  const surface = IMPERIAL_BAND_ROUGHNESS_SURFACE[config.finish];
  const reliefStrip = rgbaCanvas(
    bandReliefFromHeight(smooth, surface),
    workW,
    workH,
  );
  if (!reliefStrip) return;

  const reliefMap = makeReliefMap(mapW, mapH, surface);
  const reliefCtx = reliefMap.getContext('2d');
  if (!reliefCtx) return;
  reliefCtx.imageSmoothingEnabled = true;
  reliefCtx.imageSmoothingQuality = 'high';
  reliefCtx.drawImage(reliefStrip, 0, 0, workW, workH, 0, yTop, mapW, stripH);
  writeScaledCanvas(targets.height, reliefMap, outW, outH);

  if (!targets.normal) return;

  const normalStrip = rgbaCanvas(
    bandNormalFromHeight(
      smooth,
      workW,
      workH,
      bandCircumferenceMm,
      bandSlantMm,
      imperialBandReliefDepthMm(config.depth),
    ),
    workW,
    workH,
  );
  if (!normalStrip) return;

  const normalMap = makeNormalMap(mapW, mapH);
  const normalCtx = normalMap.getContext('2d');
  if (!normalCtx) return;
  normalCtx.imageSmoothingEnabled = true;
  normalCtx.imageSmoothingQuality = 'high';
  normalCtx.drawImage(normalStrip, 0, 0, workW, workH, 0, yTop, mapW, stripH);
  writeScaledCanvas(targets.normal, normalMap, outW, outH);
}
