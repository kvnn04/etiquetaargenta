/* ============================================================================
 * MATE IMPERIAL — DISEÑOS DE CUERPO Y BANDA METÁLICA
 * ----------------------------------------------------------------------------
 * Estado persistible + compositores de las dos personalizaciones que el
 * prototipo `Mate_imperial_nuevas_funcionalidades.html` agrega al Imperial:
 *
 *   1. CUERPO DE CUERO: imagen envolvente 360°, logo central o mosaico, con
 *      unión trasera suavizada, posición X/Y, escala, rotación, espejo y dos
 *      acabados de grabado (bajorrelieve oscuro / claro).
 *   2. BANDA METÁLICA: imagen cincelada o en relieve, espejada, repetida y con
 *      profundidad de relieve ajustable. El archivo describe SOLO la altura
 *      (trazo claro = hundido; fondo oscuro = metal); el color, el brillo y el
 *      metalness salen del PBR de Materiales. El compositor vive en
 *      `lib/imperial-band-engraving`.
 *
 * El color del CUERPO no se duplica: recibe el HEX resuelto por la tarjeta de
 * Materiales (`bodyColor`/`bodyPreset`) y lo hornea en el mapa, igual que hace
 * el prototipo con sus inputs HEX.
 *
 * Las imágenes son de SESIÓN (canvas en memoria); solo los ajustes viajan en
 * `projects.state` (`imperialBody` / `imperialBand`). Los compositores usan
 * canvas 2D y los consumen el editor y la Ficha/Foto HD sin tocar three.
 * ============================================================================ */

import { normalizeHex } from '@/lib/color';

/* -------------------------------------------------------------------------- */
/* Tipos y defaults                                                           */
/* -------------------------------------------------------------------------- */

export type ImperialBodyMode = 'wrap360' | 'logo' | 'mosaico';
export type ImperialBodyFinish = 'bajorrelieve' | 'claro';
export type ImperialBandFinish = 'cincelado' | 'relieve';

export interface ImperialBodyDesignConfig {
  /** Envolvente 360°, logo/diseño central o patrón repetido. */
  mode: ImperialBodyMode;
  /** Suavizado de la unión trasera (0–35 %). */
  blendPct: number;
  /** Giro horizontal alrededor del mate (−180°…180°). */
  offsetXDeg: number;
  /** Altura del diseño sobre el cuerpo (−60 %…60 %). */
  offsetYPct: number;
  /** Alto / escala del dibujo (30 %…180 %). */
  scalePct: number;
  /** Rotación 2D del dibujo (−180°…180°). */
  rotationDeg: number;
  /** Espejo horizontal del dibujo. */
  mirror: boolean;
  /** Acabado del grabado sobre cuero. */
  finish: ImperialBodyFinish;
}

export interface ImperialBandDesignConfig {
  /** Espejo horizontal del dibujo. */
  mirror: boolean;
  /** Repetición horizontal (1–8 veces). */
  repeat: number;
  /** Profundidad del relieve (0.005–0.045). */
  depth: number;
  /** Acabado del relieve: contraste de AO y rugosidad del fondo. */
  finish: ImperialBandFinish;
}

/** Imagen de sesión con aspecto propio (cuerpo: fondo blanco; banda: alfa). */
export interface ImperialDesignAsset {
  canvas: HTMLCanvasElement;
  name: string;
  kind: 'svg' | 'png';
}

/** Entrada de render que comparten editor y Ficha HD. */
export interface ImperialBodyDesignRenderInput {
  canvas: HTMLCanvasElement;
  config: ImperialBodyDesignConfig;
}

export interface ImperialBandDesignRenderInput {
  canvas: HTMLCanvasElement;
  config: ImperialBandDesignConfig;
}

export const DEFAULT_IMPERIAL_BODY_DESIGN: ImperialBodyDesignConfig = {
  mode: 'wrap360',
  blendPct: 0,
  offsetXDeg: 0,
  offsetYPct: 0,
  scalePct: 100,
  rotationDeg: 0,
  mirror: false,
  finish: 'bajorrelieve',
};

export const DEFAULT_IMPERIAL_BAND_DESIGN: ImperialBandDesignConfig = {
  mirror: false,
  repeat: 1,
  depth: 0.02,
  finish: 'cincelado',
};

/* -------------------------------------------------------------------------- */
/* Normalización tolerante (jsonb / UI)                                       */
/* -------------------------------------------------------------------------- */

function clampStep(
  raw: unknown,
  min: number,
  max: number,
  fallback: number,
  step = 1,
): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  const clamped = Math.min(max, Math.max(min, raw));
  const snapped = Math.round(clamped / step) * step;
  return Number(snapped.toFixed(3));
}

function oneOf<T extends string>(raw: unknown, valid: readonly T[], fallback: T): T {
  return typeof raw === 'string' && (valid as readonly string[]).includes(raw)
    ? (raw as T)
    : fallback;
}

const BODY_MODES = ['wrap360', 'logo', 'mosaico'] as const;
const BODY_FINISHES = ['bajorrelieve', 'claro'] as const;
const BAND_FINISHES = ['cincelado', 'relieve'] as const;

export function normalizeImperialBodyDesign(raw: unknown): ImperialBodyDesignConfig {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_IMPERIAL_BODY_DESIGN };
  }
  const o = raw as Partial<Record<keyof ImperialBodyDesignConfig, unknown>>;
  return {
    mode: oneOf(o.mode, BODY_MODES, DEFAULT_IMPERIAL_BODY_DESIGN.mode),
    blendPct: clampStep(o.blendPct, 0, 35, DEFAULT_IMPERIAL_BODY_DESIGN.blendPct),
    offsetXDeg: clampStep(o.offsetXDeg, -180, 180, DEFAULT_IMPERIAL_BODY_DESIGN.offsetXDeg),
    offsetYPct: clampStep(o.offsetYPct, -60, 60, DEFAULT_IMPERIAL_BODY_DESIGN.offsetYPct),
    scalePct: clampStep(o.scalePct, 30, 180, DEFAULT_IMPERIAL_BODY_DESIGN.scalePct, 5),
    rotationDeg: clampStep(o.rotationDeg, -180, 180, DEFAULT_IMPERIAL_BODY_DESIGN.rotationDeg),
    mirror: o.mirror === true,
    finish: oneOf(o.finish, BODY_FINISHES, DEFAULT_IMPERIAL_BODY_DESIGN.finish),
  };
}

export function normalizeImperialBandDesign(raw: unknown): ImperialBandDesignConfig {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_IMPERIAL_BAND_DESIGN };
  }
  const o = raw as Partial<Record<keyof ImperialBandDesignConfig, unknown>>;
  return {
    mirror: o.mirror === true,
    repeat: clampStep(o.repeat, 1, 8, DEFAULT_IMPERIAL_BAND_DESIGN.repeat),
    depth: clampStep(o.depth, 0.005, 0.045, DEFAULT_IMPERIAL_BAND_DESIGN.depth, 0.005),
    finish: oneOf(o.finish, BAND_FINISHES, DEFAULT_IMPERIAL_BAND_DESIGN.finish),
  };
}

/* -------------------------------------------------------------------------- */
/* Carga del archivo (cliente)                                                */
/* -------------------------------------------------------------------------- */

const MAX_SOURCE_SIDE = 2048;

function designKindOf(file: { name: string; type: string }): ImperialDesignAsset['kind'] {
  const type = (file.type || '').toLowerCase();
  const name = file.name.toLowerCase();
  return type === 'image/svg+xml' || name.endsWith('.svg') ? 'svg' : 'png';
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('imagen ilegible'));
    image.src = src;
  });
}

/** Fondo del ráster de sesión: cuero (blanco) o banda (transparente). */
export type ImperialRasterBackground = 'white' | 'transparent';

/** Dibujo a resolución útil (el PNG/SVG nunca llega borroso). */
function drawSourceToCanvas(
  image: HTMLImageElement,
  background: ImperialRasterBackground,
): HTMLCanvasElement {
  const naturalW = image.naturalWidth || image.width || MAX_SOURCE_SIDE;
  const naturalH = image.naturalHeight || image.height || MAX_SOURCE_SIDE;
  const scale = MAX_SOURCE_SIDE / Math.max(1, naturalW, naturalH);
  const width = Math.max(1, Math.round(naturalW * scale));
  const height = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas no disponible');
  if (background === 'white') {
    /* Cuerpo: el prototipo trata la transparencia como cuero liso, así que las
     * líneas oscuras son la única tinta del diseño. */
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }
  /* Banda: se conserva el alfa. El compositor de relieve rellena de negro
   * detrás, de modo que la transparencia queda como metal liso. */
  ctx.drawImage(image, 0, 0, width, height);
  return canvas;
}

/**
 * Rasteriza un SVG/PNG conservando su aspecto real (sin contain-fit cuadrado):
 * los modos Logo y Mosaico necesitan el aspect original, y la envolvente 360°
 * estira el dibujo a todo el perímetro igual que el prototipo. El cuerpo usa
 * fondo blanco; la banda, transparencia (el negro del relieve es el metal).
 */
export async function rasterizeImperialDesignFile(
  file: File,
  background: ImperialRasterBackground = 'white',
): Promise<HTMLCanvasElement> {
  if (designKindOf(file) === 'svg') {
    const svgText = await file.text();
    if (!svgText.trim()) throw new Error('SVG vacío');
    try {
      const image = await loadImageElement(
        `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`,
      );
      return drawSourceToCanvas(image, background);
    } catch {
      /* SVG con recursos externos: cae al blob clásico. */
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const image = await loadImageElement(url);
    return drawSourceToCanvas(image, background);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Metadatos de sesión a partir del archivo + canvas ya rasterizado. */
export function imperialDesignAssetFromCanvas(
  canvas: HTMLCanvasElement,
  file: { name: string; type: string },
): ImperialDesignAsset {
  return { canvas, name: file.name, kind: designKindOf(file) };
}

/* -------------------------------------------------------------------------- */
/* Compositores (canvas 2D)                                                   */
/* -------------------------------------------------------------------------- */

export const IMPERIAL_BODY_TEXTURE_W = 2048;
export const IMPERIAL_BODY_TEXTURE_H = 1024;
export const IMPERIAL_BAND_TEXTURE_W = 2048;
export const IMPERIAL_BAND_TEXTURE_H = 1024;

/** Mismas constantes del prototipo `getOuterBodyRadius` (unidades del HTML). */
const U = {
  bodyBottom: -1.42,
  bodyTop: 0.76,
  bellyCenter: -0.18,
  bellyRadius: 1.34,
  shoulderRadius: 1.24,
  baseThickness: 0.18,
  baseTopContact: -0.68,
  hubBottom: -1.395,
} as const;

function bodyRadiusUnit(y: number): number {
  if (y <= U.bodyBottom) return 0;
  if (y >= U.bodyTop) return U.shoulderRadius;

  if (y < U.bellyCenter) {
    const t = (y - U.bodyBottom) / (U.bellyCenter - U.bodyBottom);
    const sphere = Math.sqrt(Math.max(0, 1 - (1 - t) ** 2));
    const taper = 0.88 + 0.12 * Math.sin(t * (Math.PI / 2));
    return U.bellyRadius * sphere * taper;
  }

  const t = (y - U.bellyCenter) / (U.bodyTop - U.bellyCenter);
  const smoothClose = 0.5 - 0.5 * Math.cos(t * Math.PI);
  return U.bellyRadius - (U.bellyRadius - U.shoulderRadius) * smoothClose;
}

/** Grano de cuero compartido: se genera una vez por sesión. */
let grainCanvasCache: HTMLCanvasElement | null = null;
function leatherGrainCanvas(): HTMLCanvasElement {
  if (grainCanvasCache) return grainCanvasCache;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas no disponible');

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 0.6 + Math.random() * 1.4;
    const shade = Math.random() > 0.5 ? 145 : 110;
    ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  grainCanvasCache = canvas;
  return canvas;
}

/** HEX normalizado a componentes 0–255 (fallback blanco). */
function baseRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHex(hex) ?? '#FFFFFF';
  const n = parseInt(norm.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/**
 * Recorta los márgenes verticales vacíos (solo envolvente 360°) y aplica el
 * suavizado de unión trasera del prototipo. El canvas de salida siempre tiene
 * fondo blanco.
 */
function buildPreparedSourceCanvas(
  source: HTMLCanvasElement,
  blendPct: number,
  trimVertical: boolean,
): HTMLCanvasElement {
  const srcW = Math.max(256, source.width || IMPERIAL_BODY_TEXTURE_W);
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
        const alpha = raw[idx + 3];
        const lum = 0.299 * raw[idx] + 0.587 * raw[idx + 1] + 0.114 * raw[idx + 2];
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
        d[idxL + c] = Math.round(orig[idxL + c] * weightSame + orig[idxR + c] * weightOpposite);
        d[idxR + c] = Math.round(orig[idxR + c] * weightSame + orig[idxL + c] * weightOpposite);
      }
    }
  }

  rCtx.putImageData(imgData, 0, 0);
  return rawCanvas;
}

/** Dibuja el diseño en el canvas de trabajo 2048×1024 del cuerpo. */
function drawBodyDesign(
  target: HTMLCanvasElement,
  source: HTMLCanvasElement,
  config: ImperialBodyDesignConfig,
): CanvasRenderingContext2D {
  const w = target.width;
  const h = target.height;
  const ctx = target.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas no disponible');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  const prepared = buildPreparedSourceCanvas(
    source,
    config.mode === 'logo' ? 0 : config.blendPct,
    config.mode === 'wrap360',
  );

  /* u = 0.5 queda al frente del mate; u = 0 / 1 en la costura trasera. */
  let uShift = (0.5 + config.offsetXDeg / 360) % 1;
  if (uShift < 0) uShift += 1;

  const scale = config.scalePct / 100;
  const rotRad = (config.rotationDeg * Math.PI) / 180;

  if (config.mode === 'wrap360') {
    /* Rango vertical completo del cuero visible (mismo recorte del prototipo). */
    const fullTopPy = 10;
    const fullBottomPy = 955;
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
    const tileH = Math.max(128, h * 0.5 * scale);
    const tileW = Math.max(128, tileH * aspect);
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
    const drawH = 380 * scale;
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

/**
 * Máscara estricta del prototipo: el diseño no pisa la banda superior, el
 * disco inferior ni las cuatro patas de la base. Los píxeles prohibidos pasan
 * a blanco (sin tinta) antes del quemado.
 */
function maskBodyDesign(ctx: CanvasRenderingContext2D): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const yMin = -1.42;
  const yMax = 0.76;
  const halfThickCross = U.baseThickness / 2 + 0.022;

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
    const r = bodyRadiusUnit(y);
    const topForbidden = y >= 0.752;
    const bottomHubForbidden = y <= U.hubBottom;
    const checkArms = !topForbidden && !bottomHubForbidden && r > 0.02 && y <= U.baseTopContact;
    const rowOffset = py * w * 4;

    for (let px = 0; px < w; px++) {
      const x3d = -r * sinPhi[px];
      const z3d = r * cosPhi[px];
      let forbidden = topForbidden || bottomHubForbidden;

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

/**
 * Compone el mapa de color y el mapa de relieve del cuerpo. Ambos canvases
 * quedan con las dimensiones canónicas (2048×1024) y el color base ya horneado.
 */
export function composeImperialBodyDesign(
  colorTarget: HTMLCanvasElement,
  bumpTarget: HTMLCanvasElement,
  source: HTMLCanvasElement,
  config: ImperialBodyDesignConfig,
  baseColorHex: string,
): void {
  const w = IMPERIAL_BODY_TEXTURE_W;
  const h = IMPERIAL_BODY_TEXTURE_H;
  colorTarget.width = w;
  colorTarget.height = h;
  bumpTarget.width = w;
  bumpTarget.height = h;

  const design = document.createElement('canvas');
  design.width = w;
  design.height = h;
  const designCtx = drawBodyDesign(design, source, config);
  maskBodyDesign(designCtx);

  const clean = designCtx.getImageData(0, 0, w, h).data;
  const colorCtx = colorTarget.getContext('2d', { willReadFrequently: true });
  const bumpCtx = bumpTarget.getContext('2d', { willReadFrequently: true });
  if (!colorCtx || !bumpCtx) throw new Error('canvas no disponible');

  const colorImg = colorCtx.createImageData(w, h);
  const bumpImg = bumpCtx.createImageData(w, h);
  const base = baseRgb(baseColorHex);

  const grainCtx = leatherGrainCanvas().getContext('2d', { willReadFrequently: true });
  if (!grainCtx) throw new Error('canvas no disponible');
  const grain = grainCtx.getImageData(0, 0, 512, 512).data;

  for (let i = 0; i < clean.length; i += 4) {
    const lum = 0.299 * clean[i] + 0.587 * clean[i + 1] + 0.114 * clean[i + 2];
    const inkStrength = 1 - lum / 255;
    const grainIdx = (((i / 4) % w) % 512) * 4 + (Math.floor(i / 4 / w) % 512) * 512 * 4;
    const grainValue = grain[grainIdx] ?? 128;

    if (config.finish === 'bajorrelieve') {
      const factor = 1 - inkStrength * 0.72;
      colorImg.data[i] = Math.round(base.r * factor);
      colorImg.data[i + 1] = Math.round(base.g * factor);
      colorImg.data[i + 2] = Math.round(base.b * factor);
      colorImg.data[i + 3] = 255;

      const bumpValue = Math.max(0, Math.round(grainValue - inkStrength * 95));
      bumpImg.data[i] = bumpValue;
      bumpImg.data[i + 1] = bumpValue;
      bumpImg.data[i + 2] = bumpValue;
      bumpImg.data[i + 3] = 255;
    } else {
      const targetR = Math.min(255, Math.max(195, base.r + 145));
      const targetG = Math.min(255, Math.max(168, base.g + 125));
      const targetB = Math.min(255, Math.max(120, base.b + 85));

      colorImg.data[i] = Math.round(base.r + (targetR - base.r) * inkStrength * 0.85);
      colorImg.data[i + 1] = Math.round(base.g + (targetG - base.g) * inkStrength * 0.85);
      colorImg.data[i + 2] = Math.round(base.b + (targetB - base.b) * inkStrength * 0.85);
      colorImg.data[i + 3] = 255;

      const bumpValue = Math.min(255, Math.round(grainValue + inkStrength * 65));
      bumpImg.data[i] = bumpValue;
      bumpImg.data[i + 1] = bumpValue;
      bumpImg.data[i + 2] = bumpValue;
      bumpImg.data[i + 3] = 255;
    }
  }

  colorCtx.putImageData(colorImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);
}


