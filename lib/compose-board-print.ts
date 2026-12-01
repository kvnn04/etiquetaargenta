/* ============================================================================
 * COMPOSITOR DEL GRABADO LÁSER DE LA TABLA DE ASADO
 * ----------------------------------------------------------------------------
 * El diseño se dibuja en un canvas PLANO con la proporción del área interior
 * (492 : 272). El tamaño físico y el desplazamiento salen de `boardPlacementMm`
 * (100 % = área interior con 2.5 % de margen por lado, escala 10–100 %).
 *
 *   · El recorte del margen transparente es el mismo del compositor del termo.
 *   · El tinte de quemado usa el `burnTint` de la madera y la intensidad
 *     elegida (35–100 %) como opacidad, con un halo suave que imita la
 *     dispersión del láser sobre la veta.
 * ============================================================================ */

import type { BoardSpec } from '@/lib/catalog';
import {
  boardPlacementMm,
  boardSurface,
  boardWoodById,
  normalizeBoardBurn,
  type BoardWoodId,
} from '@/lib/board';
import { trimThermoAsset } from '@/lib/compose-thermo-engraving';

export interface BoardPrintOptions {
  rotationDeg: number;
  scalePct: number;
  /** -100 … 100. */
  posX: number;
  /** -100 … 100 (+ = arriba en la tabla). */
  posY: number;
  wood: BoardWoodId;
  /** 35 … 100 %. */
  burnIntensity: number;
}

/** Recorte compartido del ráster de trabajo (margen transparente). */
export function trimBoardAsset(asset: HTMLCanvasElement): {
  canvas: HTMLCanvasElement;
  aspect: number;
} {
  return trimThermoAsset(asset);
}

/** Aspecto real del diseño; sin asset ⇒ 1. */
export function boardAssetAspect(asset: HTMLCanvasElement | null): number {
  return asset ? trimThermoAsset(asset).aspect : 1;
}

/** Compone el canvas plano del área interior. Devuelve true si dibujó algo. */
export function composeBoardPrintCanvas(
  canvas: HTMLCanvasElement,
  asset: HTMLCanvasElement | null,
  options: BoardPrintOptions,
  spec: BoardSpec,
): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!asset) return false;

  const trimmed = trimThermoAsset(asset);
  const surface = boardSurface(spec);
  const placement = boardPlacementMm(
    spec,
    trimmed.aspect,
    options.scalePct,
    options.rotationDeg,
    options.posX,
    options.posY,
  );

  const drawW = Math.max(1, Math.ceil((placement.widthMm / surface.widthMm) * canvas.width));
  const drawH = Math.max(1, Math.ceil((placement.heightMm / surface.heightMm) * canvas.height));
  if (drawW <= 0 || drawH <= 0) return false;

  // Capa del diseño al tamaño físico, teñida con el tono de quemado.
  const layer = document.createElement('canvas');
  layer.width = drawW;
  layer.height = drawH;
  const lctx = layer.getContext('2d');
  if (!lctx) return false;
  lctx.imageSmoothingEnabled = true;
  lctx.imageSmoothingQuality = 'high';
  lctx.drawImage(trimmed.canvas, 0, 0, layer.width, layer.height);

  const wood = boardWoodById(options.wood);
  lctx.globalCompositeOperation = 'source-in';
  lctx.fillStyle = wood.burnTint;
  lctx.fillRect(0, 0, layer.width, layer.height);
  lctx.globalCompositeOperation = 'source-over';

  const burn = normalizeBoardBurn(options.burnIntensity) / 100;
  const angle = ((options.rotationDeg % 360) * Math.PI) / 180;
  const centerX = canvas.width / 2 + (placement.centerXMm / surface.widthMm) * canvas.width;
  // Canvas Y crece hacia abajo: la posición +Y de la tabla (arriba) resta.
  const centerY = canvas.height / 2 - (placement.centerYMm / surface.heightMm) * canvas.height;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Halo de quemado (dispersión del láser) + pasada principal.
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate(angle);
  ctx.globalAlpha = Math.min(1, burn * 0.35);
  ctx.globalCompositeOperation = 'source-over';
  const blurPx = Math.max(1, Math.round((drawW / layer.width) * 3));
  try {
    ctx.filter = `blur(${blurPx}px)`;
    ctx.drawImage(layer, -drawW / 2, -drawH / 2, drawW, drawH);
  } finally {
    ctx.filter = 'none';
  }
  ctx.globalAlpha = Math.min(1, burn);
  ctx.drawImage(layer, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
  return true;
}

/** Alto del canvas plano para un ancho dado (proporción 492 : 272). */
export function boardCanvasHeight(spec: BoardSpec, widthPx: number): number {
  return Math.max(64, Math.round((widthPx * spec.innerDepthMm) / spec.innerWidthMm));
}
