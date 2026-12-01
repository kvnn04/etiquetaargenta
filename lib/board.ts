/* ============================================================================
 * TABLA DE ASADO — estado, maderas, límites y superficie de grabado
 * ----------------------------------------------------------------------------
 * La tabla es una familia PLANAR: el grabado láser vive en la cara superior
 * del área interior (492 × 272 mm), separada del borde por una canaleta
 * perimetral antiderrame. Este módulo concentra:
 *   · el estado persistible propio (`board`: madera, posición X/Y y quemado);
 *   · la paleta de 5 maderas con su tono de quemado;
 *   · la superficie útil, el fit rotado con margen 2.5 % por lado y el
 *     desplazamiento del grabado dentro del área libre;
 *   · los textos visibles ("Grabado láser", nunca "Estampado").
 * Es PURO: lo consumen editor, ficha, visor y tests sin tocar three.
 * ============================================================================ */

import type { BoardProduct, BoardSpec } from '@/lib/catalog';
import { normalizeRotation } from '@/lib/design';
import type { OverflowCheck } from '@/lib/overflow';

/* -------------------------------------------------------------------------- */
/* Estado persistible (`projects.state.board`)                                */
/* -------------------------------------------------------------------------- */

export type BoardWoodId = 'algarrobo' | 'quebracho' | 'nogal' | 'roble' | 'eucalipto';

export interface BoardConfig {
  /** Madera de la tabla. */
  wood: BoardWoodId;
  /** Posición horizontal del grabado: -100 (izquierda) … 100 (derecha). */
  posX: number;
  /** Posición vertical del grabado: -100 (abajo) … 100 (arriba). */
  posY: number;
  /** Intensidad de quemado: 35–100 %. */
  burnIntensity: number;
}

export const DEFAULT_BOARD_CONFIG: BoardConfig = {
  wood: 'algarrobo',
  posX: 0,
  posY: 0,
  burnIntensity: 85,
};

/** Escala del grabado: 10–100 % paso 0.5 % (default 45 %). */
export const BOARD_SCALE_RANGE = { min: 10, max: 100 } as const;
export const BOARD_SCALE_STEP_PCT = 0.5;
export const BOARD_DEFAULT_SCALE_PCT = 45;

/** Intensidad de quemado: 35–100 % paso 1 % (default 85 %). */
export const BOARD_BURN_RANGE = { min: 35, max: 100 } as const;
export const BOARD_DEFAULT_BURN_PCT = 85;

/** Posición normalizada del grabado: -100 … 100 paso 1. */
export const BOARD_POSITION_RANGE = { min: -100, max: 100 } as const;

/** Rotación 2D en el plano de la tabla: 0–360° paso 0.5°. */
export const BOARD_ROTATION_PRESETS = [
  { angle: 0, label: '0°' },
  { angle: 90, label: '90°' },
  { angle: 180, label: '180°' },
  { angle: 270, label: '270°' },
] as const;

export interface BoardWood {
  id: BoardWoodId;
  name: string;
  /** Color base de la madera. */
  hex: string;
  /** Vetas oscuras y claras del prototipo. */
  grainDark: string;
  grainLight: string;
  /** Color de la canaleta tallada. */
  grooveColor: string;
  /** Tono con el que se tiñe el grabado láser. */
  burnTint: string;
}

/** Paleta comercial del prototipo (mismos HEX, normalizados en mayúsculas). */
export const BOARD_WOODS: readonly BoardWood[] = [
  {
    id: 'algarrobo',
    name: 'Algarrobo',
    hex: '#B87A4B',
    grainDark: '#6E3D1D',
    grainLight: '#D19869',
    grooveColor: '#7A4522',
    burnTint: '#2B1205',
  },
  {
    id: 'quebracho',
    name: 'Quebracho',
    hex: '#8C3B2B',
    grainDark: '#4D1910',
    grainLight: '#AD5340',
    grooveColor: '#591F14',
    burnTint: '#1F0804',
  },
  {
    id: 'nogal',
    name: 'Nogal',
    hex: '#5C3C28',
    grainDark: '#2E1B10',
    grainLight: '#78523A',
    grooveColor: '#362013',
    burnTint: '#120803',
  },
  {
    id: 'roble',
    name: 'Roble',
    hex: '#D4A76A',
    grainDark: '#9C6F38',
    grainLight: '#E6C28E',
    grooveColor: '#A3753B',
    burnTint: '#381C08',
  },
  {
    id: 'eucalipto',
    name: 'Eucalipto',
    hex: '#DFC39D',
    grainDark: '#B39268',
    grainLight: '#EDD7B9',
    grooveColor: '#B8966C',
    burnTint: '#3D210D',
  },
];

export const BOARD_DEFAULT_WOOD: BoardWoodId = BOARD_WOODS[0]!.id;

export function boardWoodById(raw: unknown): BoardWood {
  return BOARD_WOODS.find((w) => w.id === raw) ?? BOARD_WOODS[0]!;
}

export function boardWoodName(id: BoardWoodId): string {
  return boardWoodById(id).name;
}

/* -------------------------------------------------------------------------- */
/* Normalizadores tolerantes (jsonb / payload / UI)                            */
/* -------------------------------------------------------------------------- */

export function normalizeBoardScale(raw: unknown): number {
  return normalizeBoardScaleFor(
    {
      defaultScalePct: BOARD_DEFAULT_SCALE_PCT,
      minScalePct: BOARD_SCALE_RANGE.min,
      maxScalePct: BOARD_SCALE_RANGE.max,
    } as BoardSpec,
    raw,
  );
}

/** Escala canónica del spec vigente (default y rango propios de la tabla). */
export function normalizeBoardScaleFor(spec: BoardSpec, raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return spec.defaultScalePct;
  const clamped = Math.min(Math.max(raw, spec.minScalePct), spec.maxScalePct);
  const stepped = Math.round(clamped / BOARD_SCALE_STEP_PCT) * BOARD_SCALE_STEP_PCT;
  return Number(
    Math.min(Math.max(stepped, spec.minScalePct), spec.maxScalePct).toFixed(2),
  );
}

export function normalizeBoardPosition(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  const clamped = Math.min(
    Math.max(raw, BOARD_POSITION_RANGE.min),
    BOARD_POSITION_RANGE.max,
  );
  return Math.round(clamped);
}

export function normalizeBoardBurn(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return BOARD_DEFAULT_BURN_PCT;
  const clamped = Math.min(Math.max(raw, BOARD_BURN_RANGE.min), BOARD_BURN_RANGE.max);
  return Math.round(clamped);
}

export function normalizeBoardWood(raw: unknown): BoardWoodId {
  return BOARD_WOODS.some((w) => w.id === raw)
    ? (raw as BoardWoodId)
    : DEFAULT_BOARD_CONFIG.wood;
}

export function normalizeBoardConfig(raw: unknown): BoardConfig {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_BOARD_CONFIG };
  }
  const o = raw as { wood?: unknown; posX?: unknown; posY?: unknown; burnIntensity?: unknown };
  return {
    wood: normalizeBoardWood(o.wood),
    posX: normalizeBoardPosition(o.posX),
    posY: normalizeBoardPosition(o.posY),
    burnIntensity: normalizeBoardBurn(o.burnIntensity),
  };
}

export function formatBoardScaleLabel(pct: number): string {
  const norm = normalizeBoardScale(pct);
  return Number.isInteger(norm) ? `${norm}%` : `${norm.toFixed(1)}%`;
}

export function formatBoardBurnLabel(pct: number): string {
  return `${normalizeBoardBurn(pct)}%`;
}

/* -------------------------------------------------------------------------- */
/* Superficie interior y tamaño físico                                        */
/* -------------------------------------------------------------------------- */

export interface BoardSurface {
  widthMm: number;
  heightMm: number;
  aspect: number;
}

/** Área interior entre canaletas: 492 × 272 mm. */
export function boardSurface(spec: BoardSpec): BoardSurface {
  return {
    widthMm: spec.innerWidthMm,
    heightMm: spec.innerDepthMm,
    aspect: spec.innerWidthMm / spec.innerDepthMm,
  };
}

/**
 * Área efectiva de grabado: el área interior con 2.5 % de margen por lado.
 * El 100 % de escala inscribe el diseño rotado en ESTA superficie.
 */
export function boardEngraveSurface(spec: BoardSpec): BoardSurface {
  const k = 1 - (Math.max(0, spec.printMarginPct) * 2) / 100;
  return {
    widthMm: spec.innerWidthMm * k,
    heightMm: spec.innerDepthMm * k,
    aspect: spec.innerDepthMm > 0 ? spec.innerWidthMm / spec.innerDepthMm : 1,
  };
}

export interface BoardPlacement {
  widthMm: number;
  heightMm: number;
  /** Bounding box del diseño ya rotado. */
  bboxWidthMm: number;
  bboxHeightMm: number;
  /** Centro físico del grabado; +Y = arriba (lado largo opuesto al operador). */
  centerXMm: number;
  centerYMm: number;
  /** Desplazamiento máximo permitido desde el centro. */
  maxOffsetXMm: number;
  maxOffsetYMm: number;
}

/**
 * Transformación canónica del prototipo:
 *   · el diseño unitario se inscribe rotado en el área con margen 2.5 %;
 *   · la escala 10 % arranca en el 12 % del fit máximo (nunca es cero);
 *   · los offsets normalizados -100..100 se limitan al espacio libre real.
 */
export function boardPlacementMm(
  spec: BoardSpec,
  aspect: number,
  scalePct: number,
  rotationDeg = 0,
  posX = 0,
  posY = 0,
): BoardPlacement {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const surface = boardEngraveSurface(spec);
  const normScale = normalizeBoardScaleFor(spec, scalePct);

  const baseW = a >= 1 ? 1 : a;
  const baseH = a >= 1 ? 1 / a : 1;

  const rad = (normalizeRotation(rotationDeg) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));

  const rotUnitW = baseW * cos + baseH * sin;
  const rotUnitH = baseW * sin + baseH * cos;
  const maxFit = Math.min(surface.widthMm / rotUnitW, surface.heightMm / rotUnitH);

  const range = Math.max(1e-9, spec.maxScalePct - spec.minScalePct);
  const t = (normScale - spec.minScalePct) / range;
  const currentFactor = maxFit * (0.12 + t * 0.88);

  const widthMm = baseW * currentFactor;
  const heightMm = baseH * currentFactor;
  const bboxWidthMm = widthMm * cos + heightMm * sin;
  const bboxHeightMm = widthMm * sin + heightMm * cos;

  const maxOffsetXMm = Math.max(0, (surface.widthMm - bboxWidthMm) / 2);
  const maxOffsetYMm = Math.max(0, (surface.heightMm - bboxHeightMm) / 2);

  return {
    widthMm,
    heightMm,
    bboxWidthMm,
    bboxHeightMm,
    centerXMm: (normalizeBoardPosition(posX) / 100) * maxOffsetXMm,
    centerYMm: (normalizeBoardPosition(posY) / 100) * maxOffsetYMm,
    maxOffsetXMm,
    maxOffsetYMm,
  };
}

/** Tamaño físico del grabado (mm), sin desplazamiento. */
export function boardDesignSizeMm(
  spec: BoardSpec,
  aspect: number,
  scalePct: number,
  rotationDeg = 0,
): { widthMm: number; heightMm: number } {
  const p = boardPlacementMm(spec, aspect, scalePct, rotationDeg, 0, 0);
  return { widthMm: p.widthMm, heightMm: p.heightMm };
}

/**
 * Desborde del grabado sobre el área interior. Por construcción el fit rotado
 * con margen 2.5 % evita el desborde; el chequeo protege escalas heredadas o
 * payloads viejos y alimenta el mismo contrato que la caja/termo.
 */
export function evaluateBoardOverflow(
  spec: BoardSpec,
  input: { scalePct: number; rotationDeg: number; aspect: number },
): OverflowCheck {
  const p = boardPlacementMm(
    spec,
    input.aspect,
    input.scalePct,
    input.rotationDeg,
    0,
    0,
  );
  const overW = Math.max(0, p.bboxWidthMm - spec.innerWidthMm);
  const overH = Math.max(0, p.bboxHeightMm - spec.innerDepthMm);
  return {
    status: overW > 0.001 || overH > 0.001 ? 'overflow' : 'safe',
    overflowOuter: overW > 0.001,
    overflowInner: overH > 0.001,
    overflowOuterMm: Number(overW.toFixed(1)),
    overflowInnerMm: Number(overH.toFixed(1)),
  };
}

export function boardOverflowText(check: OverflowCheck): string {
  const parts: string[] = [];
  if (check.overflowOuter) parts.push(`Excede ${check.overflowOuterMm.toFixed(1)} mm a lo ancho`);
  if (check.overflowInner) parts.push(`Excede ${check.overflowInnerMm.toFixed(1)} mm a lo alto`);
  return `El grabado sale del área interior de la tabla. ${parts.join(' / ')}.`;
}

/** Medidas comerciales de la tabla para ficha y visor. */
export function boardDimensionsLabel(spec: BoardSpec): string {
  return spec.dimensionsLabel;
}

export function resolveBoardSpec(product: BoardProduct): BoardSpec {
  return product.board;
}
