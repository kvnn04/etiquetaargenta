/* ============================================================================
 * CAJA DE PRESENTACIÓN MATERA — estado, límites, paleta y superficie
 * ----------------------------------------------------------------------------
 * La caja NO comparte la semántica del mate ni la del termo: el estampado vive
 * en la CARA SUPERIOR PLANA de la tapa (264 × 164 mm) y se orienta en 2D sobre
 * ese plano. Este módulo concentra:
 *   · el estado persistible propio (`box`: color de cartón + tinte);
 *   · la paleta comercial y el color de estampado de cada preset;
 *   · la superficie imprimible, el tamaño físico y el chequeo de desborde;
 *   · los textos visibles ("Estampado", nunca "Grabado").
 * Es PURO: lo consumen editor, ficha, visor y tests sin tocar three.
 * ============================================================================ */

import type { BoxProduct, BoxSpec } from '@/lib/catalog';
import { normalizeRotation } from '@/lib/design';
import { normalizeHex } from '@/lib/color';
import type { OverflowCheck } from '@/lib/overflow';

/* -------------------------------------------------------------------------- */
/* Estado persistible (`projects.state.box`)                                  */
/* -------------------------------------------------------------------------- */

export type BoxTint = 'auto' | 'gold' | 'white' | 'original';

export interface BoxConfig {
  /** Color libre del cartón en HEX; null ⇒ preset/default. */
  color: string | null;
  /** Tinte del estampado: Auto / Dorado / Blanco / Original. */
  tint: BoxTint;
}

export const DEFAULT_BOX_CONFIG: BoxConfig = {
  color: null,
  tint: 'auto',
};

/** Escala del estampado: 20–100 % paso 0.5 % (default 85 %). */
export const BOX_SCALE_RANGE = { min: 20, max: 100 } as const;
export const BOX_SCALE_STEP_PCT = 0.5;
export const BOX_DEFAULT_SCALE_PCT = 85;

/** Rotación 2D en el plano de la tapa: 0–360° paso 0.5°. */
export const BOX_ROTATION_PRESETS = [
  { angle: 0, label: '0°' },
  { angle: 90, label: '90°' },
  { angle: 180, label: '180°' },
  { angle: 270, label: '270°' },
] as const;

/** Color de estampado por defecto cuando el cartón es un HEX libre. */
export const BOX_DEFAULT_PRINT_COLOR = '#E5C158';

/** Blanco tiza del grabado láser sobre cartón negro (mate, sin brillo). */
export const BOX_CHALK_WHITE = '#EDE8DE';

export interface BoxPaletteColor {
  name: string;
  /** Color del cartón. */
  hex: string;
  /** Color de estampado "Auto" sobre ese cartón. */
  printHex: string;
}

/** Paleta comercial del prototipo (mismos HEX, normalizados en mayúsculas). */
export const BOX_PALETTE: readonly BoxPaletteColor[] = [
  { name: 'Negro', hex: '#171717', printHex: BOX_CHALK_WHITE },
  { name: 'Carbón', hex: '#09090B', printHex: BOX_CHALK_WHITE },
  { name: 'Kraft', hex: '#B5895A', printHex: '#1C140D' },
  { name: 'Grafito', hex: '#27272A', printHex: '#F4F4F5' },
  { name: 'Blanco', hex: '#E5E5E5', printHex: '#171717' },
];

export const BOX_DEFAULT_COLOR = BOX_PALETTE[0]!.hex;

export const BOX_TINT_OPTIONS: ReadonlyArray<{ id: BoxTint; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'gold', label: 'Dorado' },
  { id: 'white', label: 'Blanco' },
  { id: 'original', label: 'Original' },
];

/** HEX de cartón vigente (color libre normalizado o preset por defecto). */
export function boxBodyColor(config: BoxConfig | null | undefined): string {
  return normalizeHex(config?.color ?? '') ?? BOX_DEFAULT_COLOR;
}

/** Nombre comercial del color de cartón. */
export function boxColorName(hex: string | null): string {
  const norm = normalizeHex(hex ?? '');
  if (!norm) return BOX_PALETTE[0]!.name;
  return BOX_PALETTE.find((p) => p.hex === norm)?.name ?? 'Color Libre';
}

/** Color de estampado del preset (Auto). */
export function boxAutoPrintColor(hex: string | null): string {
  const norm = normalizeHex(hex ?? '') ?? BOX_DEFAULT_COLOR;
  return BOX_PALETTE.find((p) => p.hex === norm)?.printHex ?? BOX_DEFAULT_PRINT_COLOR;
}

/**
 * Color con el que se tiñe el SVG. `null` ⇒ se conservan los colores
 * originales del archivo (tinte Original o asset bitmap).
 */
export function boxPrintColor(color: string | null, tint: BoxTint): string | null {
  switch (tint) {
    case 'original':
      return null;
    case 'gold':
      return BOX_DEFAULT_PRINT_COLOR;
    case 'white':
      return '#FFFFFF';
    default:
      return boxAutoPrintColor(color);
  }
}

export function boxTintLabel(tint: BoxTint): string {
  return BOX_TINT_OPTIONS.find((t) => t.id === tint)?.label ?? 'Auto';
}

/* -------------------------------------------------------------------------- */
/* Normalizadores tolerantes (jsonb / payload / UI)                            */
/* -------------------------------------------------------------------------- */

export function normalizeBoxScale(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return BOX_DEFAULT_SCALE_PCT;
  const clamped = Math.min(Math.max(raw, BOX_SCALE_RANGE.min), BOX_SCALE_RANGE.max);
  const stepped = Math.round(clamped / BOX_SCALE_STEP_PCT) * BOX_SCALE_STEP_PCT;
  return Number(
    Math.min(Math.max(stepped, BOX_SCALE_RANGE.min), BOX_SCALE_RANGE.max).toFixed(2),
  );
}

/** Escala canónica del spec vigente (default y rango propios de la caja). */
export function normalizeBoxScaleFor(spec: BoxSpec, raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return spec.defaultScalePct;
  const clamped = Math.min(Math.max(raw, spec.minScalePct), spec.maxScalePct);
  const stepped = Math.round(clamped / BOX_SCALE_STEP_PCT) * BOX_SCALE_STEP_PCT;
  return Number(
    Math.min(Math.max(stepped, spec.minScalePct), spec.maxScalePct).toFixed(2),
  );
}

export function normalizeBoxTint(raw: unknown): BoxTint {
  return raw === 'gold' || raw === 'white' || raw === 'original' || raw === 'auto'
    ? raw
    : DEFAULT_BOX_CONFIG.tint;
}

export function normalizeBoxConfig(raw: unknown): BoxConfig {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_BOX_CONFIG };
  }
  const o = raw as { color?: unknown; tint?: unknown };
  return {
    color: normalizeHex(o.color),
    tint: normalizeBoxTint(o.tint),
  };
}

export function formatBoxScaleLabel(pct: number): string {
  const norm = normalizeBoxScale(pct);
  return Number.isInteger(norm) ? `${norm}%` : `${norm.toFixed(1)}%`;
}

/* -------------------------------------------------------------------------- */
/* Superficie imprimible y tamaño físico                                      */
/* -------------------------------------------------------------------------- */

export interface BoxSurface {
  widthMm: number;
  heightMm: number;
  aspect: number;
}

/** Cara superior de la tapa: 264 × 164 mm. */
export function boxSurface(spec: BoxSpec): BoxSurface {
  return {
    widthMm: spec.printWidthMm,
    heightMm: spec.printHeightMm,
    aspect: spec.printWidthMm / spec.printHeightMm,
  };
}

export interface BoxDesignSize {
  widthMm: number;
  heightMm: number;
}

/**
 * Tamaño físico del estampado (mm).
 *
 * El 100 % es la tapa completa: el diseño se inscribe (contain) en 264 × 164 y
 * la rotación 2D se compensa con la caja rotada del diseño — el mismo criterio
 * del prototipo (`maxFitFactor = min(cw / rotBoxW, ch / rotBoxH)`). Así el
 * estampado nunca se sale de la tapa y 100 % siempre significa "lo más grande
 * que entra en esta orientación".
 */
export function boxDesignSizeMm(
  spec: BoxSpec,
  aspect: number,
  scalePct: number,
  rotationDeg = 0,
): BoxDesignSize {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const surface = boxSurface(spec);

  // Contain-fit a 100 % sin rotación.
  let baseW = surface.widthMm;
  let baseH = surface.widthMm / a;
  if (baseH > surface.heightMm) {
    baseH = surface.heightMm;
    baseW = surface.heightMm * a;
  }

  // Caja rotada del diseño: se vuelve a inscribir en la superficie.
  const rad = (normalizeRotation(rotationDeg) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const rotW = baseW * cos + baseH * sin;
  const rotH = baseW * sin + baseH * cos;
  const fit = Math.min(1, surface.widthMm / rotW, surface.heightMm / rotH);
  const k = normalizeBoxScaleFor(spec, scalePct) / 100;
  return { widthMm: baseW * fit * k, heightMm: baseH * fit * k };
}

/**
 * Desborde del estampado sobre la tapa. Por construcción el fit rotado evita
 * el desborde; el chequeo existe para escalas heredadas fuera de rango o
 * payloads viejos, y alimenta el mismo contrato que la ficha.
 */
export function evaluateBoxOverflow(
  spec: BoxSpec,
  input: { scalePct: number; rotationDeg: number; aspect: number },
): OverflowCheck {
  const size = boxDesignSizeMm(spec, input.aspect, input.scalePct, input.rotationDeg);
  const rad = (normalizeRotation(input.rotationDeg) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const bboxW = size.widthMm * cos + size.heightMm * sin;
  const bboxH = size.widthMm * sin + size.heightMm * cos;
  const surface = boxSurface(spec);
  const overW = Math.max(0, bboxW - surface.widthMm);
  const overH = Math.max(0, bboxH - surface.heightMm);
  return {
    status: overW > 0.001 || overH > 0.001 ? 'overflow' : 'safe',
    overflowOuter: overW > 0.001,
    overflowInner: overH > 0.001,
    overflowOuterMm: Number(overW.toFixed(1)),
    overflowInnerMm: Number(overH.toFixed(1)),
  };
}

export function boxOverflowText(check: OverflowCheck): string {
  const parts: string[] = [];
  if (check.overflowOuter) parts.push(`Excede ${check.overflowOuterMm.toFixed(1)} mm a lo ancho`);
  if (check.overflowInner) parts.push(`Excede ${check.overflowInnerMm.toFixed(1)} mm a lo alto`);
  return `El estampado sale del área de la tapa. ${parts.join(' / ')}.`;
}

/** Medidas comerciales de la caja para ficha y visor. */
export function boxDimensionsLabel(spec: BoxSpec): string {
  return `${spec.widthMm} × ${spec.depthMm} × ${spec.heightMm} mm`;
}

export function resolveBoxSpec(product: BoxProduct): BoxSpec {
  return product.box;
}
