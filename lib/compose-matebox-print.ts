/* ============================================================================
 * COMPOSITOR DE LA CARA FRONTAL DE LA CAJA BOLSA MATE
 * ----------------------------------------------------------------------------
 * El canvas tiene la proporción exacta de la cara (150 : 150). El diseño se
 * coloca con `mateBoxPlacementMm` (100 % = área útil de 134 × 134 mm) y se
 * procesa con el pipeline del prototipo:
 *
 *   · Grabado Láser: el arte se tiñe con el color de quemado del cartón
 *     (oscuro si el cartón es claro, claro si es oscuro), la potencia modula
 *     el alpha, la fibra erosiona el trazo y se dibuja con `multiply` + una
 *     segunda pasada al 45 %.
 *   · Sticker Color: el arte conserva sus colores, la intensidad modula el
 *     alpha y se agrega una sombra suave de sticker.
 *
 * También pinta el cartón procedural (fibra + viñeta + borde) que comparten la
 * cara frontal y las demás caras del cubo.
 * ============================================================================ */

import type { MateBoxSpec } from '@/lib/catalog';
import {
  mateBoxBurnColor,
  mateBoxDrawRectPx,
  mateBoxPlacementMm,
  normalizeMateBoxBurn,
  normalizeMateBoxPosition,
  normalizeMateBoxScaleFor,
  type MateBoxMode,
} from '@/lib/matebox';
import { trimThermoAsset } from '@/lib/compose-thermo-engraving';

/** Tamaño de la textura frontal del prototipo. */
export const MATEBOX_TEXTURE_SIZE = 1024;

export interface MateBoxPrintOptions {
  mode: MateBoxMode;
  /** Color del cartón en HEX. */
  boxColor: string;
  /** Potencia láser / opacidad del sticker 35–100 %. */
  burnIntensity: number;
  scalePct: number;
  posX: number;
  posY: number;
}

/** Recorte compartido del ráster de trabajo (margen transparente). */
export function trimMateBoxAsset(asset: HTMLCanvasElement): {
  canvas: HTMLCanvasElement;
  aspect: number;
} {
  return trimThermoAsset(asset);
}

/** Aspecto real del diseño; sin asset ⇒ 1. */
export function mateBoxAssetAspect(asset: HTMLCanvasElement | null): number {
  return asset ? trimThermoAsset(asset).aspect : 1;
}

/* -------------------------------------------------------------------------- */
/* Cartón procedural                                                          */
/* -------------------------------------------------------------------------- */

let fiberCanvas: HTMLCanvasElement | null = null;

/** Ruido de fibra 256² del prototipo (se genera una sola vez por sesión). */
export function mateBoxFiberCanvas(): HTMLCanvasElement {
  if (fiberCanvas) return fiberCanvas;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    fiberCanvas = canvas;
    return canvas;
  }
  const imgData = ctx.createImageData(256, 256);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const n = Math.random();
    const val = n > 0.86 ? 255 : n < 0.14 ? 0 : 128;
    data[i] = val;
    data[i + 1] = val;
    data[i + 2] = val;
    data[i + 3] = n > 0.86 || n < 0.14 ? 42 : 12;
  }
  ctx.putImageData(imgData, 0, 0);
  ctx.strokeStyle = 'rgba(60, 40, 20, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const len = 4 + Math.random() * 14;
    const ang = Math.random() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  fiberCanvas = canvas;
  return canvas;
}

/** Pinta una superficie de cartón completa (color + fibra + viñeta + borde). */
export function paintMateBoxCardboard(
  ctx: CanvasRenderingContext2D,
  colorHex: string,
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, w, h);

  const pattern = ctx.createPattern(mateBoxFiberCanvas(), 'repeat');
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, w, h);
  }

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, w * 0.72);
  grad.addColorStop(0, 'rgba(255,255,255,0.03)');
  grad.addColorStop(1, 'rgba(0,0,0,0.09)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = Math.max(1, w / 256);
  ctx.strokeRect(1, 1, w - 2, h - 2);
}

/** Canvas de cartón para las caras laterales de la caja. */
export function createMateBoxCardboardCanvas(
  colorHex: string,
  size = MATEBOX_TEXTURE_SIZE,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) paintMateBoxCardboard(ctx, colorHex);
  return canvas;
}

/* -------------------------------------------------------------------------- */
/* Procesamiento del arte                                                     */
/* -------------------------------------------------------------------------- */

function bakeArtwork(
  asset: HTMLCanvasElement,
  widthPx: number,
  heightPx: number,
  options: MateBoxPrintOptions,
): HTMLCanvasElement {
  const w = Math.max(4, Math.round(widthPx));
  const h = Math.max(4, Math.round(heightPx));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(asset, 0, 0, w, h);

  const intensity = normalizeMateBoxBurn(options.burnIntensity) / 100;

  if (options.mode === 'sticker') {
    if (intensity < 0.99) {
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        data[i + 3] = Math.round(data[i + 3]! * intensity);
      }
      ctx.putImageData(imgData, 0, 0);
    }
    return canvas;
  }

  const burn = mateBoxBurnColor(options.boxColor);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]!;
    if (alpha > 10) {
      const pixelLum = (0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!) / 255;
      const strength = Math.max(0.35, 1 - pixelLum * 0.65);
      data[i] = burn.r;
      data[i + 1] = burn.g;
      data[i + 2] = burn.b;
      data[i + 3] = Math.min(255, Math.round(alpha * strength * intensity));
    }
  }
  ctx.putImageData(imgData, 0, 0);

  // Erosión de fibra del prototipo: destination-out al 35 %.
  ctx.globalCompositeOperation = 'destination-out';
  const fiberPattern = ctx.createPattern(mateBoxFiberCanvas(), 'repeat');
  if (fiberPattern) {
    ctx.fillStyle = fiberPattern;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  return canvas;
}

/* -------------------------------------------------------------------------- */
/* Composición frontal                                                        */
/* -------------------------------------------------------------------------- */

/**
 * Compone la cara frontal completa (cartón + diseño). Si se pasa `bumpCanvas`,
 * también pinta el mapa de relieve con el mismo trazado.
 */
export function composeMateBoxPrintCanvas(
  canvas: HTMLCanvasElement,
  asset: HTMLCanvasElement | null,
  options: MateBoxPrintOptions,
  spec: MateBoxSpec,
  bumpCanvas?: HTMLCanvasElement | null,
): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  paintMateBoxCardboard(ctx, options.boxColor);

  const bumpCtx = bumpCanvas?.getContext('2d') ?? null;
  if (bumpCtx && bumpCanvas) {
    bumpCtx.setTransform(1, 0, 0, 1, 0, 0);
    bumpCtx.globalAlpha = 1;
    bumpCtx.globalCompositeOperation = 'source-over';
    bumpCtx.fillStyle = '#808080';
    bumpCtx.fillRect(0, 0, bumpCanvas.width, bumpCanvas.height);
    bumpCtx.globalAlpha = 0.25;
    bumpCtx.drawImage(mateBoxFiberCanvas(), 0, 0, bumpCanvas.width, bumpCanvas.height);
    bumpCtx.globalAlpha = 1;
  }

  if (!asset) return false;

  const trimmed = trimMateBoxAsset(asset);
  const scalePct = normalizeMateBoxScaleFor(spec, options.scalePct);
  const placement = mateBoxPlacementMm(
    spec,
    trimmed.aspect,
    scalePct,
    normalizeMateBoxPosition(options.posX),
    normalizeMateBoxPosition(options.posY),
  );

  // El canvas cubre la CARA COMPLETA (150 × 150 mm): el área útil de 134 mm
  // queda centrada con 8 mm de margen. La conversión mm→px vive en
  // mateBoxDrawRectPx (misma fuente que los tests).
  const { x: drawX, y: drawY, width: drawW, height: drawH } = mateBoxDrawRectPx(
    canvas.width,
    canvas.height,
    spec,
    placement,
  );
  if (drawW <= 0 || drawH <= 0) return false;

  const layer = bakeArtwork(trimmed.canvas, drawW, drawH, options);
  const k = canvas.width / MATEBOX_TEXTURE_SIZE;

  if (options.mode === 'sticker') {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 4 * k;
    ctx.shadowOffsetX = 1.5 * k;
    ctx.shadowOffsetY = 2 * k;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(layer, drawX, drawY, drawW, drawH);
    ctx.restore();

    if (bumpCtx && bumpCanvas) {
      bumpCtx.save();
      bumpCtx.filter = `blur(${Math.max(0.5, 1 * k)}px)`;
      bumpCtx.globalCompositeOperation = 'lighter';
      bumpCtx.globalAlpha = 0.22;
      bumpCtx.drawImage(layer, drawX, drawY, drawW, drawH);
      bumpCtx.restore();
    }
    return true;
  }

  const burn = mateBoxBurnColor(options.boxColor);
  ctx.save();
  ctx.globalCompositeOperation = burn.isLightOnDark ? 'source-over' : 'multiply';
  ctx.drawImage(layer, drawX, drawY, drawW, drawH);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 0.45;
  ctx.drawImage(layer, drawX, drawY, drawW, drawH);
  ctx.restore();

  if (bumpCtx && bumpCanvas) {
    bumpCtx.save();
    bumpCtx.filter = `blur(${Math.max(0.5, 1.2 * k)}px)`;
    bumpCtx.globalAlpha = 0.85 * (normalizeMateBoxBurn(options.burnIntensity) / 100);
    bumpCtx.drawImage(layer, drawX, drawY, drawW, drawH);
    bumpCtx.restore();
  }
  return true;
}

/** Alto del canvas frontal (cara completa) para un ancho dado. */
export function mateBoxCanvasHeight(spec: MateBoxSpec, widthPx: number): number {
  return Math.max(64, Math.round((widthPx * spec.heightMm) / spec.widthMm));
}
