/* ============================================================================
 * COMPOSITOR DEL ESTAMPADO DE LA CAJA
 * ----------------------------------------------------------------------------
 * El diseño se dibuja en un canvas PLANO con la proporción exacta de la tapa
 * (264 : 164). El tamaño físico se calcula con `boxDesignSizeMm` (100 % = tapa
 * completa) y la rotación es 2D alrededor del centro.
 *
 *   · El recorte del margen transparente es el mismo del compositor del termo.
 *   · El tinte se aplica a SVG e imágenes: un logo negro sobre cartón negro
 *     pasa al color de estampado (dorado/blanco/auto) y se vuelve legible.
 *   · `tint = original` conserva los colores del archivo, sea SVG o bitmap.
 * ============================================================================ */

import type { BoxSpec } from '@/lib/catalog';
import { boxDesignSizeMm, boxPrintColor, boxSurface, type BoxTint } from '@/lib/box';
import { trimThermoAsset } from '@/lib/compose-thermo-engraving';

export interface BoxPrintOptions {
  rotationDeg: number;
  scalePct: number;
  /** Color de cartón (HEX libre o null ⇒ preset). */
  color: string | null;
  tint: BoxTint;
  /** true ⇒ el tinte puede teñir el asset (SVG o imagen); false ⇒ conserva colores. */
  applyTint: boolean;
}

/** Recorte compartido del ráster de trabajo (margen transparente). */
export function trimBoxAsset(asset: HTMLCanvasElement): {
  canvas: HTMLCanvasElement;
  aspect: number;
} {
  return trimThermoAsset(asset);
}

/** Aspecto real del diseño; sin asset ⇒ 1. */
export function boxAssetAspect(asset: HTMLCanvasElement | null): number {
  return asset ? trimThermoAsset(asset).aspect : 1;
}

/** Compone el canvas plano de la tapa. Devuelve true si dibujó algo. */
export function composeBoxPrintCanvas(
  canvas: HTMLCanvasElement,
  asset: HTMLCanvasElement | null,
  options: BoxPrintOptions,
  spec: BoxSpec,
): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!asset) return false;

  const trimmed = trimThermoAsset(asset);
  const surface = boxSurface(spec);
  const size = boxDesignSizeMm(
    spec,
    trimmed.aspect,
    options.scalePct,
    options.rotationDeg,
  );

  const drawW = (size.widthMm / surface.widthMm) * canvas.width;
  const drawH = (size.heightMm / surface.heightMm) * canvas.height;
  if (drawW <= 0 || drawH <= 0) return false;

  // Capa del diseño al tamaño físico: tinte para SVG e imágenes.
  const layer = document.createElement('canvas');
  layer.width = Math.max(1, Math.ceil(drawW));
  layer.height = Math.max(1, Math.ceil(drawH));
  const lctx = layer.getContext('2d');
  if (!lctx) return false;
  lctx.imageSmoothingEnabled = true;
  lctx.imageSmoothingQuality = 'high';
  lctx.drawImage(trimmed.canvas, 0, 0, layer.width, layer.height);

  const tintColor = options.applyTint
    ? boxPrintColor(options.color, options.tint)
    : null;
  if (tintColor) {
    lctx.globalCompositeOperation = 'source-in';
    lctx.fillStyle = tintColor;
    lctx.fillRect(0, 0, layer.width, layer.height);
    lctx.globalCompositeOperation = 'source-over';
  }

  const rad = (options.rotationDeg * Math.PI) / 180;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(rad);
  ctx.drawImage(layer, -layer.width / 2, -layer.height / 2);
  ctx.restore();
  return true;
}

/** Alto del canvas plano para un ancho dado (proporción 264 : 164). */
export function boxCanvasHeight(spec: BoxSpec, widthPx: number): number {
  return Math.max(64, Math.round((widthPx * spec.printHeightMm) / spec.printWidthMm));
}
