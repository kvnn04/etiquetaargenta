/* ============================================================================
 * CAJA BOLSA MATE — estado, paletas, geometría, superficie y colocación
 * ----------------------------------------------------------------------------
 * El producto es una caja de cartón con manija de tela y solapas. A diferencia
 * de la caja de presentación (estampado en la tapa), acá el diseño vive SOLO en
 * la cara frontal: un área útil de printWidth × printHeight con margen uniforme
 * en los cuatro bordes.
 *
 * Este módulo concentra:
 *   · el estado persistible propio (`matebox`) con los dos modos comerciales
 *     (Grabado Láser / Sticker Color), colores, posición e intensidad;
 *   · las paletas de 6 colores de caja y 6 de manija;
 *   · la superficie útil, el tamaño físico y el desplazamiento del diseño;
 *   · el color de quemado del prototipo y los textos visibles.
 * Es PURO: lo consumen editor, ficha, visor y tests sin tocar three.
 * ============================================================================ */

import type { MateBoxProduct, MateBoxSpec } from '@/lib/catalog';
import { normalizeHex } from '@/lib/color';
import type { OverflowCheck } from '@/lib/overflow';

/* -------------------------------------------------------------------------- */
/* Estado persistible (`projects.state.matebox`)                              */
/* -------------------------------------------------------------------------- */

export type MateBoxMode = 'laser' | 'sticker';

export interface MateBoxConfig {
  /** Color del cartón en HEX (preset o color libre). */
  boxColor: string;
  /** Color de la manija de tela en HEX (preset o color libre). */
  handleColor: string;
  /** Grabado Láser o Sticker Color. */
  mode: MateBoxMode;
  /** Posición horizontal del diseño: -100 (izquierda) … 100 (derecha). */
  posX: number;
  /** Posición vertical del diseño: -100 (abajo) … 100 (arriba). */
  posY: number;
  /** Potencia láser / opacidad del sticker: 35–100 %. */
  burnIntensity: number;
}

export const DEFAULT_MATEBOX_CONFIG: MateBoxConfig = {
  boxColor: '#C29B6E',
  handleColor: '#1A1A1A',
  mode: 'laser',
  posX: 0,
  posY: 0,
  burnIntensity: 85,
};

/** Escala del diseño: 12–100 % paso 1 % (default 50 %). */
export const MATEBOX_SCALE_RANGE = { min: 12, max: 100 } as const;
export const MATEBOX_SCALE_STEP_PCT = 1;
export const MATEBOX_DEFAULT_SCALE_PCT = 50;

/** Intensidad / opacidad: 35–100 % paso 1 % (default 85 %). */
export const MATEBOX_BURN_RANGE = { min: 35, max: 100 } as const;
export const MATEBOX_DEFAULT_BURN_PCT = 85;

/** Posición normalizada del diseño: -100 … 100 paso 1. */
export const MATEBOX_POSITION_RANGE = { min: -100, max: 100 } as const;

export const MATEBOX_MODE_OPTIONS: ReadonlyArray<{ id: MateBoxMode; label: string }> = [
  { id: 'laser', label: 'Grabado Láser' },
  { id: 'sticker', label: 'Sticker Color' },
];

export interface MateBoxPaletteColor {
  name: string;
  hex: string;
}

/** Paleta comercial del prototipo (mismos HEX, normalizados en mayúsculas). */
export const MATEBOX_BOX_COLORS: readonly MateBoxPaletteColor[] = [
  { name: 'Kraft Natural', hex: '#C29B6E' },
  { name: 'Blanco Mate', hex: '#F4F4F2' },
  { name: 'Negro Mate', hex: '#262626' },
  { name: 'Cartón Gris', hex: '#9E9A93' },
  { name: 'Rosa Pastel', hex: '#E8C3C8' },
  { name: 'Verde Salvia', hex: '#A3B19B' },
];

export const MATEBOX_HANDLE_COLORS: readonly MateBoxPaletteColor[] = [
  { name: 'Negro', hex: '#1A1A1A' },
  { name: 'Crudo / Natural', hex: '#E8DEC8' },
  { name: 'Blanco', hex: '#FFFFFF' },
  { name: 'Rojo', hex: '#B8292F' },
  { name: 'Azul Marino', hex: '#1E2D4A' },
  { name: 'Verde Oliva', hex: '#4B573E' },
];

export const MATEBOX_DEFAULT_BOX_COLOR = MATEBOX_BOX_COLORS[0]!.hex;
export const MATEBOX_DEFAULT_HANDLE_COLOR = MATEBOX_HANDLE_COLORS[0]!.hex;

/** HEX de caja vigente (color libre normalizado o Kraft por defecto). */
export function mateBoxBodyColor(config: MateBoxConfig | null | undefined): string {
  return normalizeHex(config?.boxColor) ?? MATEBOX_DEFAULT_BOX_COLOR;
}

/** HEX de manija vigente (color libre normalizado o negro por defecto). */
export function mateBoxHandleColor(config: MateBoxConfig | null | undefined): string {
  return normalizeHex(config?.handleColor) ?? MATEBOX_DEFAULT_HANDLE_COLOR;
}

export function mateBoxColorName(hex: string | null | undefined): string {
  const norm = normalizeHex(hex ?? '');
  if (!norm) return MATEBOX_BOX_COLORS[0]!.name;
  return MATEBOX_BOX_COLORS.find((c) => c.hex === norm)?.name ?? 'Color Libre';
}

export function mateBoxHandleColorName(hex: string | null | undefined): string {
  const norm = normalizeHex(hex ?? '');
  if (!norm) return MATEBOX_HANDLE_COLORS[0]!.name;
  return MATEBOX_HANDLE_COLORS.find((c) => c.hex === norm)?.name ?? 'Color Libre';
}

export function mateBoxModeLabel(mode: MateBoxMode): string {
  return mode === 'sticker' ? 'Sticker Color' : 'Grabado Láser';
}

/** Título del bloque de intensidad, propio de cada modo. */
export function mateBoxModeTitle(mode: MateBoxMode): string {
  return mode === 'sticker' ? 'Intensidad / Opacidad' : 'Potencia Láser';
}

export function mateBoxModeDescription(mode: MateBoxMode): string {
  return mode === 'sticker'
    ? 'Ajusta la opacidad del sticker o impresión a color sobre la caja.'
    : 'Simula la profundidad del quemado y relieve sobre la fibra del cartón.';
}

/* -------------------------------------------------------------------------- */
/* Normalizadores tolerantes (jsonb / payload / UI)                            */
/* -------------------------------------------------------------------------- */

export function normalizeMateBoxScale(raw: unknown): number {
  return normalizeMateBoxScaleFor(
    {
      defaultScalePct: MATEBOX_DEFAULT_SCALE_PCT,
      minScalePct: MATEBOX_SCALE_RANGE.min,
      maxScalePct: MATEBOX_SCALE_RANGE.max,
    } as MateBoxSpec,
    raw,
  );
}

/** Escala canónica del spec vigente (12–100 %, default 50 %, paso 1 %). */
export function normalizeMateBoxScaleFor(spec: MateBoxSpec, raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return spec.defaultScalePct;
  const clamped = Math.min(Math.max(raw, spec.minScalePct), spec.maxScalePct);
  const stepped = Math.round(clamped / MATEBOX_SCALE_STEP_PCT) * MATEBOX_SCALE_STEP_PCT;
  return Number(
    Math.min(Math.max(stepped, spec.minScalePct), spec.maxScalePct).toFixed(2),
  );
}

export function normalizeMateBoxPosition(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  const clamped = Math.min(
    Math.max(raw, MATEBOX_POSITION_RANGE.min),
    MATEBOX_POSITION_RANGE.max,
  );
  return Math.round(clamped);
}

export function normalizeMateBoxBurn(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return MATEBOX_DEFAULT_BURN_PCT;
  const clamped = Math.min(Math.max(raw, MATEBOX_BURN_RANGE.min), MATEBOX_BURN_RANGE.max);
  return Math.round(clamped);
}

export function normalizeMateBoxMode(raw: unknown): MateBoxMode {
  return raw === 'sticker' || raw === 'laser' ? raw : DEFAULT_MATEBOX_CONFIG.mode;
}

export function normalizeMateBoxConfig(raw: unknown): MateBoxConfig {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_MATEBOX_CONFIG };
  }
  const o = raw as {
    boxColor?: unknown;
    handleColor?: unknown;
    mode?: unknown;
    posX?: unknown;
    posY?: unknown;
    burnIntensity?: unknown;
  };
  return {
    boxColor: normalizeHex(o.boxColor) ?? DEFAULT_MATEBOX_CONFIG.boxColor,
    handleColor: normalizeHex(o.handleColor) ?? DEFAULT_MATEBOX_CONFIG.handleColor,
    mode: normalizeMateBoxMode(o.mode),
    posX: normalizeMateBoxPosition(o.posX),
    posY: normalizeMateBoxPosition(o.posY),
    burnIntensity: normalizeMateBoxBurn(o.burnIntensity),
  };
}

export function formatMateBoxScaleLabel(pct: number): string {
  const norm = normalizeMateBoxScale(pct);
  return Number.isInteger(norm) ? `${norm}%` : `${norm.toFixed(1)}%`;
}

export function formatMateBoxBurnLabel(pct: number): string {
  return `${normalizeMateBoxBurn(pct)}%`;
}

/* -------------------------------------------------------------------------- */
/* Color de quemado del prototipo                                             */
/* -------------------------------------------------------------------------- */

export interface MateBoxBurnColor {
  r: number;
  g: number;
  b: number;
  /** true ⇒ el cartón es oscuro y el láser aclara la fibra. */
  isLightOnDark: boolean;
  css: string;
}

function parseHexRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHex(hex) ?? MATEBOX_DEFAULT_BOX_COLOR;
  const num = parseInt(norm.slice(1), 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

/**
 * Mismo cálculo del prototipo: cartón oscuro (lum < 0.25) ⇒ quemado claro
 * (215,205,190); cartón claro ⇒ tinte proporcional oscurecido con piso.
 */
export function mateBoxBurnColor(boxHex: string): MateBoxBurnColor {
  const rgb = parseHexRgb(boxHex);
  const lum = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
  if (lum < 0.25) {
    return { r: 215, g: 205, b: 190, isLightOnDark: true, css: '#D7CDC0' };
  }
  const r = Math.max(18, Math.round(rgb.r * 0.22));
  const g = Math.max(12, Math.round(rgb.g * 0.16));
  const b = Math.max(8, Math.round(rgb.b * 0.12));
  const css = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
  return { r, g, b, isLightOnDark: false, css };
}

/* -------------------------------------------------------------------------- */
/* Geometría compartida (editor, ficha, visor y silueta)                      */
/* -------------------------------------------------------------------------- */

/** Ancho del prototipo original: los detalles se escalan con el ancho real. */
export const MATEBOX_PROTOTYPE_WIDTH_MM = 150;

/** Arco de la manija del prototipo sobre la cara superior (mm). */
export const MATEBOX_HANDLE_RISE_MM = 62;

export interface MateBoxLayout {
  /** Centro del cuerpo (base Y=0). */
  bodyCenterYMm: number;
  /** Centro de la tapa superior. */
  lidCenterYMm: number;
  /** Cara superior de la tapa. */
  lidTopYMm: number;
  /** Plano del diseño sobre la cara frontal. */
  printZMm: number;
  /** Manija: puntos de la curva en coordenadas de mundo (base Y=0). */
  handlePoints: ReadonlyArray<readonly [number, number, number]>;
  handleHalfWidthMm: number;
  handleHalfThicknessMm: number;
  /** Factor de los detalles del prototipo (1 = caja de 150 mm). */
  detailScale: number;
  flapGapMm: number;
  flapThicknessMm: number;
  flapHeightMm: number;
  flapDepthMm: number;
  lidThicknessMm: number;
  /** Vuelo de la tapa sobre cada lateral / frente-fondo. */
  lidOverhangXMm: number;
  lidOverhangZMm: number;
  slotOffsetXMm: number;
  slotYMm: number;
  slotWidthMm: number;
  slotHeightMm: number;
  slotDepthMm: number;
  notchRadiusMm: number;
  notchHeightMm: number;
  bridgeWidthMm: number;
  bridgeHeightMm: number;
  bridgeDepthMm: number;
  notchDropMm: number;
  bridgeDropMm: number;
}

/** Factor de detalles: la caja de 21 cm conserva las proporciones del prototipo. */
export function mateBoxDetailScale(spec: MateBoxSpec): number {
  return spec.widthMm / MATEBOX_PROTOTYPE_WIDTH_MM;
}

/** Altura visual máxima: cuerpo + arco de manija. */
export function mateBoxVisualTopMm(spec: MateBoxSpec): number {
  return spec.heightMm + MATEBOX_HANDLE_RISE_MM * mateBoxDetailScale(spec);
}

export function mateBoxLayout(spec: MateBoxSpec): MateBoxLayout {
  const k = mateBoxDetailScale(spec);
  const lidThicknessMm = 1.8 * k;
  const lidCenterYMm = spec.heightMm + 0.5 * k;
  return {
    detailScale: k,
    bodyCenterYMm: spec.heightMm / 2,
    lidCenterYMm,
    lidTopYMm: lidCenterYMm + lidThicknessMm / 2,
    printZMm: spec.depthMm / 2 + 0.06,
    handlePoints: [
      [-41 * k, spec.heightMm - 2 * k, 0],
      [-42 * k, spec.heightMm + 24 * k, 3.5 * k],
      [-24 * k, spec.heightMm + 54 * k, 9.5 * k],
      [0, spec.heightMm + 62 * k, 11.5 * k],
      [24 * k, spec.heightMm + 54 * k, 9.5 * k],
      [42 * k, spec.heightMm + 24 * k, 3.5 * k],
      [41 * k, spec.heightMm - 2 * k, 0],
    ],
    handleHalfWidthMm: 10.5 * k,
    handleHalfThicknessMm: 0.9 * k,
    flapGapMm: 0.8 * k,
    flapThicknessMm: 2.4 * k,
    flapHeightMm: spec.heightMm - 1 * k,
    flapDepthMm: spec.depthMm - 1.5 * k,
    lidThicknessMm,
    lidOverhangXMm: 1.25 * k,
    lidOverhangZMm: 0.4 * k,
    slotOffsetXMm: 41 * k,
    slotYMm: spec.heightMm + 1.2 * k,
    slotWidthMm: 4.2 * k,
    slotHeightMm: 0.8 * k,
    slotDepthMm: 23 * k,
    notchRadiusMm: 6.5 * k,
    notchHeightMm: 0.7 * k,
    bridgeWidthMm: 80 * k,
    bridgeHeightMm: 0.6 * k,
    bridgeDepthMm: 4.5 * k,
    notchDropMm: 0.05 * k,
    bridgeDropMm: 0.1 * k,
  };
}

/* -------------------------------------------------------------------------- */
/* Superficie y colocación                                                    */
/* -------------------------------------------------------------------------- */

export interface MateBoxSurface {
  widthMm: number;
  heightMm: number;
  aspect: number;
}

/** Área útil de la cara frontal (spec.printWidthMm × spec.printHeightMm). */
export function mateBoxSurface(spec: MateBoxSpec): MateBoxSurface {
  return {
    widthMm: spec.printWidthMm,
    heightMm: spec.printHeightMm,
    aspect: spec.printWidthMm / spec.printHeightMm,
  };
}

export interface MateBoxPlacement {
  widthMm: number;
  heightMm: number;
  /** Centro físico del diseño; +X derecha y +Y arriba de la cara. */
  centerXMm: number;
  centerYMm: number;
  maxOffsetXMm: number;
  maxOffsetYMm: number;
}

/**
 * Colocación canónica del prototipo:
 *   · el diseño se inscribe (contain) en el área útil printWidth × printHeight;
 *   · la escala 12–100 % multiplica ese fit (100 % = área completa);
 *   · posX/posY normalizados -100..100 se limitan al espacio libre real.
 */
export function mateBoxPlacementMm(
  spec: MateBoxSpec,
  aspect: number,
  scalePct: number,
  posX = 0,
  posY = 0,
): MateBoxPlacement {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const surface = mateBoxSurface(spec);
  const k = normalizeMateBoxScaleFor(spec, scalePct) / 100;

  // Contain-fit base a 100 % sobre la superficie cuadrada.
  const baseW = a >= 1 ? surface.widthMm : surface.heightMm * a;
  const baseH = a >= 1 ? surface.widthMm / a : surface.heightMm;

  const widthMm = baseW * k;
  const heightMm = baseH * k;
  const maxOffsetXMm = Math.max(0, (surface.widthMm - widthMm) / 2);
  const maxOffsetYMm = Math.max(0, (surface.heightMm - heightMm) / 2);

  return {
    widthMm,
    heightMm,
    centerXMm: (normalizeMateBoxPosition(posX) / 100) * maxOffsetXMm,
    centerYMm: (normalizeMateBoxPosition(posY) / 100) * maxOffsetYMm,
    maxOffsetXMm,
    maxOffsetYMm,
  };
}

/** Tamaño físico del diseño (mm), sin desplazamiento. */
export function mateBoxDesignSizeMm(
  spec: MateBoxSpec,
  aspect: number,
  scalePct: number,
): { widthMm: number; heightMm: number } {
  const p = mateBoxPlacementMm(spec, aspect, scalePct, 0, 0);
  return { widthMm: p.widthMm, heightMm: p.heightMm };
}

export interface MateBoxDrawRectPx {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Colocación en píxeles sobre un canvas que cubre la CARA COMPLETA, no solo el
 * área útil. A 100 % el dibujo deja exactamente printMarginMm de margen por
 * lado. Es la única conversión mm→px del compositor, compartida por editor,
 * ficha y tests.
 */
export function mateBoxDrawRectPx(
  faceWidthPx: number,
  faceHeightPx: number,
  spec: MateBoxSpec,
  placement: MateBoxPlacement,
): MateBoxDrawRectPx {
  const pxPerMmX = faceWidthPx / spec.widthMm;
  const pxPerMmY = faceHeightPx / spec.heightMm;
  const width = placement.widthMm * pxPerMmX;
  const height = placement.heightMm * pxPerMmY;
  return {
    x: faceWidthPx / 2 + placement.centerXMm * pxPerMmX - width / 2,
    y: faceHeightPx / 2 - placement.centerYMm * pxPerMmY - height / 2,
    width,
    height,
  };
}

/**
 * Desborde del diseño sobre el área útil. Por construcción el fit con escala
 * ≤100 % evita el desborde; el chequeo protege escalas heredadas o payloads
 * viejos y alimenta el mismo contrato que el resto de las familias.
 */
export function evaluateMateBoxOverflow(
  spec: MateBoxSpec,
  input: { scalePct: number; aspect: number },
): OverflowCheck {
  const size = mateBoxDesignSizeMm(spec, input.aspect, input.scalePct);
  const overW = Math.max(0, size.widthMm - spec.printWidthMm);
  const overH = Math.max(0, size.heightMm - spec.printHeightMm);
  return {
    status: overW > 0.001 || overH > 0.001 ? 'overflow' : 'safe',
    overflowOuter: overW > 0.001,
    overflowInner: overH > 0.001,
    overflowOuterMm: Number(overW.toFixed(1)),
    overflowInnerMm: Number(overH.toFixed(1)),
  };
}

export function mateBoxOverflowText(check: OverflowCheck): string {
  const parts: string[] = [];
  if (check.overflowOuter) parts.push(`Excede ${check.overflowOuterMm.toFixed(1)} mm a lo ancho`);
  if (check.overflowInner) parts.push(`Excede ${check.overflowInnerMm.toFixed(1)} mm a lo alto`);
  return `El diseño sale del área frontal de la caja. ${parts.join(' / ')}.`;
}

/** Medidas comerciales de la caja para ficha y visor. */
export function mateBoxDimensionsLabel(spec: MateBoxSpec): string {
  return spec.dimensionsLabel;
}

export function resolveMateBoxSpec(product: MateBoxProduct): MateBoxSpec {
  return product.matebox;
}
