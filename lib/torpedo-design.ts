/* ============================================================================
 * MATE TORPEDO — diseño del cuerpo de cuero
 * ----------------------------------------------------------------------------
 * Estado persistible y compositor del prototipo `Mate_torpedo.html`:
 *   · CUERPO: envolvente 360°, logo central o mosaico; unión trasera, posición,
 *     escala, rotación, espejo y acabado (bajorrelieve / claro).
 *
 * El cuero sube hasta el hombro (y = 0.64 u); arriba va la banda metálica
 * cónica, que recibe el grabado principal como tira envolvente en RELIEVE
 * (altura/normal + AO/rugosidad): el color del metal sale de la tarjeta de
 * Materiales y el archivo nunca tiñe el albedo. Las imágenes son de SESIÓN;
 * solo los
 * ajustes persisten. El mapa propio es 4096×2048.
 * ============================================================================ */

import { normalizeHex } from '@/lib/color';
import {
  composeLeatherBodyEngraving,
  leatherGrainCanvas,
  type LeatherBodyEngravingTargets,
} from '@/lib/leather-engraving';
import {
  normalizeImperialBodyDesign,
  rasterizeImperialDesignFile,
  imperialDesignAssetFromCanvas,
  type ImperialBodyDesignConfig,
  type ImperialDesignAsset,
} from '@/lib/imperial-design';
import { TORPEDO_UNIT, torpedoBodyRadiusUnit } from '@/lib/torpedo-geometry';
import type { OverflowCheck } from '@/lib/overflow';

export type TorpedoBodyMode = 'wrap360' | 'logo' | 'mosaico';
export type TorpedoBodyFinish = 'bajorrelieve' | 'claro';
export type TorpedoBodyDesignConfig = ImperialBodyDesignConfig;
export type TorpedoDesignAsset = ImperialDesignAsset;

/**
 * Banda metálica del Torpedo: la tira usa la rotación/escala/espejo del
 * diseño principal (pos 6–7). Acá solo vive lo propio del relieve.
 */
export interface TorpedoBandDesignConfig {
  /**
   * Polaridad del relieve: `false` = bajo relieve (el trazo claro del archivo
   * se hunde); `true` = alto relieve (el trazo sube sobre el metal).
   */
  invert: boolean;
}

export const DEFAULT_TORPEDO_BAND_DESIGN: TorpedoBandDesignConfig = {
  invert: false,
};

/** Normalización tolerante del jsonb/UI de la banda Torpedo. */
export function normalizeTorpedoBandDesign(raw: unknown): TorpedoBandDesignConfig {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_TORPEDO_BAND_DESIGN };
  }
  const o = raw as { invert?: unknown };
  return { invert: o.invert === true };
}

export interface TorpedoBodyDesignRenderInput {
  canvas: HTMLCanvasElement;
  config: TorpedoBodyDesignConfig;
}

export const TORPEDO_BODY_TEXTURE_W = 4096;
export const TORPEDO_BODY_TEXTURE_H = 2048;

export const DEFAULT_TORPEDO_BODY_DESIGN: TorpedoBodyDesignConfig = {
  mode: 'wrap360',
  blendPct: 0,
  offsetXDeg: 0,
  offsetYPct: 0,
  scalePct: 100,
  rotationDeg: 0,
  mirror: false,
  depth: 0.026,
  finish: 'bajorrelieve',
};

export function normalizeTorpedoBodyDesign(raw: unknown): TorpedoBodyDesignConfig {
  return normalizeImperialBodyDesign(raw);
}

export function rasterizeTorpedoDesignFile(file: File): Promise<HTMLCanvasElement> {
  return rasterizeImperialDesignFile(file);
}

export function torpedoDesignAssetFromCanvas(
  canvas: HTMLCanvasElement,
  file: { name: string; type: string },
): TorpedoDesignAsset {
  return imperialDesignAssetFromCanvas(canvas, file);
}

/* -------------------------------------------------------------------------- */
/* Compositores (canvas 2D)                                                   */
/* -------------------------------------------------------------------------- */

function baseRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHex(hex) ?? '#FFFFFF';
  const n = parseInt(norm.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/** Tinta clara del cuero (modo `claro` del diseño de cuerpo). */
export function torpedoLeatherInkColor(baseHex: string): string {
  const base = baseRgb(baseHex);
  const r = Math.min(255, Math.max(195, base.r + 145));
  const g = Math.min(255, Math.max(168, base.g + 125));
  const b = Math.min(255, Math.max(120, base.b + 85));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/**
 * Banner de desborde propio del Torpedo: el diseño es una tira que envuelve la
 * pared cónica de la banda metálica. Por encima del 100 % no "chorrea": la
 * tira se acerca y se recortan los bordes superior/inferior del cono.
 */
export function torpedoOverflowBannerText(check: OverflowCheck): string {
  const lost = check.overflowOuterMm.toFixed(1);
  return (
    'La escala supera el 100 %: la tira de la banda metálica se recorta ' +
    `arriba y abajo del cono. Se pierden ${lost} mm en cada borde.`
  );
}

function buildPreparedSourceCanvas(
  source: HTMLCanvasElement,
  blendPct: number,
  trimVertical: boolean,
): HTMLCanvasElement {
  const srcW = Math.max(256, source.width || TORPEDO_BODY_TEXTURE_W);
  const srcH = Math.max(128, source.height || 780);

  const tmp = document.createElement('canvas');
  tmp.width = srcW;
  tmp.height = srcH;
  const tmpCtx = tmp.getContext('2d', { willReadFrequently: true });
  if (!tmpCtx) throw new Error('canvas no disponible');
  tmpCtx.fillStyle = '#ffffff';
  tmpCtx.fillRect(0, 0, srcW, srcH);
  tmpCtx.drawImage(source, 0, 0, srcW, srcH);

  let cropY = 0;
  let cropH = srcH;

  if (trimVertical) {
    const raw = tmpCtx.getImageData(0, 0, srcW, srcH).data;
    let minY = srcH;
    let maxY = 0;
    let foundInk = false;

    for (let y = 0; y < srcH; y++) {
      for (let x = 0; x < srcW; x += 2) {
        const idx = (y * srcW + x) * 4;
        const alpha = raw[idx + 3] ?? 0;
        const lum =
          0.299 * (raw[idx] ?? 0) +
          0.587 * (raw[idx + 1] ?? 0) +
          0.114 * (raw[idx + 2] ?? 0);
        if (alpha > 25 && lum < 235) {
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          foundInk = true;
        }
      }
    }

    if (foundInk && maxY > minY + 16) {
      cropY = minY;
      cropH = maxY - minY + 1;
    }
  }

  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = srcW;
  rawCanvas.height = cropH;
  const rCtx = rawCanvas.getContext('2d', { willReadFrequently: true });
  if (!rCtx) throw new Error('canvas no disponible');
  rCtx.fillStyle = '#ffffff';
  rCtx.fillRect(0, 0, srcW, cropH);
  rCtx.drawImage(tmp, 0, cropY, srcW, cropH, 0, 0, srcW, cropH);

  if (blendPct <= 0) return rawCanvas;

  const blendPx = Math.floor(srcW * (blendPct / 100));
  if (blendPx < 4) return rawCanvas;

  const imgData = rCtx.getImageData(0, 0, srcW, cropH);
  const d = imgData.data;
  const orig = new Uint8ClampedArray(d);

  for (let y = 0; y < cropH; y++) {
    const rowOffset = y * srcW * 4;
    for (let x = 0; x < blendPx; x++) {
      const t = x / blendPx;
      const smooth = 0.5 - 0.5 * Math.cos(t * Math.PI);
      const weightSame = 0.5 + 0.5 * smooth;
      const weightOpposite = 1 - weightSame;

      const idxL = rowOffset + x * 4;
      const idxR = rowOffset + (srcW - 1 - x) * 4;

      for (let c = 0; c < 3; c++) {
        d[idxL + c] = Math.round(
          (orig[idxL + c] ?? 0) * weightSame + (orig[idxR + c] ?? 0) * weightOpposite,
        );
        d[idxR + c] = Math.round(
          (orig[idxR + c] ?? 0) * weightSame + (orig[idxL + c] ?? 0) * weightOpposite,
        );
      }
    }
  }

  rCtx.putImageData(imgData, 0, 0);
  return rawCanvas;
}

function drawBodyDesign(
  target: HTMLCanvasElement,
  source: HTMLCanvasElement,
  config: TorpedoBodyDesignConfig,
): CanvasRenderingContext2D {
  const w = target.width;
  const h = target.height;
  /* Medidas fijas del prototipo sobre un mapa de 1024 px de alto: al hornear a
   * 2048 se escalan para conservar el tamaño relativo del diseño. */
  const k = h / 1024;
  const ctx = target.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas no disponible');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  const prepared = buildPreparedSourceCanvas(
    source,
    config.mode === 'logo' ? 0 : config.blendPct,
    config.mode === 'wrap360',
  );

  let uShift = (0.5 + config.offsetXDeg / 360) % 1;
  if (uShift < 0) uShift += 1;

  const scale = config.scalePct / 100;
  const rotRad = (config.rotationDeg * Math.PI) / 180;

  if (config.mode === 'wrap360') {
    /* El cuero del Torpedo termina en el hombro (debajo de la banda): la
     * envolvente usa todo el alto del mapa 4096×2048, igual que el lathe. */
    const fullTopPy = 0;
    const fullBottomPy = h - 1;
    const baseSpanH = fullBottomPy - fullTopPy;
    const baseCenterPy = (fullTopPy + fullBottomPy) / 2;
    const vShiftPx = -(config.offsetYPct / 100) * (h * 0.45);
    const drawW = w;
    const drawH = baseSpanH * scale;

    for (const wrapOffsetX of [-w, 0, w]) {
      ctx.save();
      ctx.translate(uShift * w + wrapOffsetX, baseCenterPy + vShiftPx);
      ctx.rotate(rotRad);
      if (config.mirror) ctx.scale(-1, 1);
      ctx.drawImage(prepared, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    }
  } else if (config.mode === 'mosaico') {
    const aspect = prepared.width / prepared.height;
    const minTilePx = 128 * k;
    const tileH = Math.max(minTilePx, h * 0.5 * scale);
    const tileW = Math.max(minTilePx, tileH * aspect);
    const vShift = -(config.offsetYPct / 100) * 0.45;

    const tile = document.createElement('canvas');
    tile.width = Math.round(tileW);
    tile.height = Math.round(tileH);
    const tileCtx = tile.getContext('2d');
    if (!tileCtx) throw new Error('canvas no disponible');
    tileCtx.fillStyle = '#ffffff';
    tileCtx.fillRect(0, 0, tile.width, tile.height);
    tileCtx.save();
    tileCtx.translate(tile.width / 2, tile.height / 2);
    tileCtx.rotate(rotRad);
    if (config.mirror) tileCtx.scale(-1, 1);
    tileCtx.drawImage(prepared, -tile.width / 2, -tile.height / 2, tile.width, tile.height);
    tileCtx.restore();

    const pattern = ctx.createPattern(tile, 'repeat');
    if (pattern) {
      ctx.save();
      ctx.translate(uShift * w, vShift * h);
      ctx.fillStyle = pattern;
      ctx.fillRect(-w * 2, -h * 2, w * 5, h * 5);
      ctx.restore();
    }
  } else {
    const aspect = prepared.width / prepared.height;
    const drawH = 380 * k * scale;
    const drawW = drawH * aspect;
    const vShift = -(config.offsetYPct / 100) * 0.45;
    const centerV = 0.42 + vShift;

    for (const wrapOffsetX of [-w, 0, w]) {
      ctx.save();
      ctx.translate(uShift * w + wrapOffsetX, centerV * h);
      ctx.rotate(rotRad);
      if (config.mirror) ctx.scale(-1, 1);
      ctx.drawImage(prepared, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    }
  }

  return ctx;
}

/** Máscara exacta del Torpedo: polo inferior y patas de la cruz. */
function maskBodyDesign(ctx: CanvasRenderingContext2D): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const yMin = TORPEDO_UNIT.bodyBottom;
  const yMax = TORPEDO_UNIT.bodyTop;
  const halfThickCross = TORPEDO_UNIT.baseThickness / 2 + 0.018;

  const sinPhi = new Float32Array(w);
  const cosPhi = new Float32Array(w);
  for (let px = 0; px < w; px++) {
    const phi = (px / w) * Math.PI * 2;
    sinPhi[px] = Math.sin(phi);
    cosPhi[px] = Math.cos(phi);
  }

  for (let py = 0; py < h; py++) {
    const v = 1 - py / (h - 1);
    const y = yMin + v * (yMax - yMin);
    const r = torpedoBodyRadiusUnit(y);
    const bottomPoleForbidden = y <= -1.395;
    const checkArms =
      !bottomPoleForbidden && r > 0.02 && y <= TORPEDO_UNIT.baseTopContact;
    const rowOffset = py * w * 4;

    for (let px = 0; px < w; px++) {
      const x3d = -r * sinPhi[px]!;
      const z3d = r * cosPhi[px]!;
      let forbidden = bottomPoleForbidden;

      if (!forbidden && checkArms) {
        for (let k = 0; k < 4; k++) {
          const armAngle = Math.PI / 4 + k * (Math.PI / 2);
          const cArm = Math.cos(armAngle);
          const sArm = Math.sin(armAngle);
          const alongArm = x3d * cArm - z3d * sArm;
          const perpArm = x3d * sArm + z3d * cArm;
          if (alongArm > 0 && Math.abs(perpArm) <= halfThickCross) {
            forbidden = true;
            break;
          }
        }
      }

      if (forbidden) {
        const idx = rowOffset + px * 4;
        data[idx] = 255;
        data[idx + 1] = 255;
        data[idx + 2] = 255;
        data[idx + 3] = 255;
      }
    }
  }

  ctx.putImageData(img, 0, 0);
}

export function composeTorpedoBodyDesign(
  targets: LeatherBodyEngravingTargets,
  source: HTMLCanvasElement,
  config: TorpedoBodyDesignConfig,
  baseColorHex: string,
): void {
  const design = document.createElement('canvas');
  design.width = TORPEDO_BODY_TEXTURE_W;
  design.height = TORPEDO_BODY_TEXTURE_H;
  const designCtx = drawBodyDesign(design, source, config);
  maskBodyDesign(designCtx);

  composeLeatherBodyEngraving(targets, {
    design,
    grain: leatherGrainCanvas(),
    baseColorHex,
    finish: config.finish,
    depth: config.depth,
  });
}


