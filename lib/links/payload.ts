/* ============================================================================
 * PAYLOAD DEL LINK — posición 10A (spec_ficha_comercial_interactiva_shareable_link.md §3-R4/§6)
 * ----------------------------------------------------------------------------
 * schemaVersion 2 EXACTO de la spec: workshop + mateConfig + variants[] con
 * assetUrl por variante, `scale` en FRACCIÓN (0–1.10 = % / 100 del editor) y
 * `rotation` en grados módulo 360 — mismos significados que las specs de
 * escala/rotación (cross-refs declaradas al pie de la spec).
 *
 * Decisiones cerradas con el titular (10A):
 *   · variantes = CONFIGS del mismo diseño (rotación/escala/espejo + label);
*     las 3 comparten `assetUrl` (una sola textura congelada por versión).
 *   · labels editables ≤ 40 chars con truncado elegante.
 *   · `cupMaterial` = id del preset del CUERPO del catálogo (igual criterio
 *     que `model` = id del catálogo) — el visor usa SU registro.
 * Este módulo es PURO (sin DB): el route valida y arma; los tests fijan
 * cada formato.
 * ============================================================================ */

export const LINK_SCHEMA_VERSION = 2;
export const LINK_LABEL_MAX = 40;
export const LINK_VARIANTS_MAX = 3;

import { normalizeRotation } from '@/lib/design';
import { normalizeScale } from '@/lib/overflow';
import { normalizeThermoScale, normalizeThermoScaleFor, type ThermoFinish } from '@/lib/thermo';
import {
  isBoardProduct,
  isBoxProduct,
  isMateBoxProduct,
  isThermoProduct,
  resolveProduct,
  type BoardSpec,
  type BoxSpec,
  type MateBoxSpec,
  type ThermoSpec,
} from '@/lib/catalog';
import {
  BOARD_DEFAULT_SCALE_PCT,
  normalizeBoardScale,
  normalizeBoardScaleFor,
  type BoardWoodId,
} from '@/lib/board';
import {
  BOX_DEFAULT_SCALE_PCT,
  normalizeBoxScale,
  normalizeBoxScaleFor,
  type BoxTint,
} from '@/lib/box';
import {
  MATEBOX_DEFAULT_SCALE_PCT,
  normalizeMateBoxScale,
  normalizeMateBoxScaleFor,
  type MateBoxMode,
} from '@/lib/matebox';
import type { ImperialBandDesignConfig, ImperialBodyDesignConfig } from '@/lib/imperial-design';
import type { TorpedoBandDesignConfig, TorpedoBodyDesignConfig } from '@/lib/torpedo-design';

export type LinkProductFamily = 'mate' | 'thermo' | 'box' | 'board' | 'matebox';

/** Bloque de configuración propia del termo congelada en el link. */
export interface LinkThermoConfigBlock {
  offsetYPct: number;
  invert: boolean;
  finish: ThermoFinish;
}

/** Bloque de configuración propia de la caja congelada en el link. */
export interface LinkBoxConfigBlock {
  /** Color de cartón en HEX; null ⇒ preset/default de la paleta. */
  color: string | null;
  tint: BoxTint;
}

/** Bloque de configuración propia de la tabla congelada en el link. */
export interface LinkBoardConfigBlock {
  wood: BoardWoodId;
  posX: number;
  posY: number;
  burnIntensity: number;
}

/** Bloque de configuración propia de la Caja Bolsa Mate congelada en el link. */
export interface LinkMateBoxConfigBlock {
  boxColor: string;
  handleColor: string;
  mode: MateBoxMode;
  posX: number;
  posY: number;
  burnIntensity: number;
}

/**
 * Imperial: diseño congelado del CUERPO de cuero. La imagen fuente se sube al
 * bucket público y el visor la recompone con los MISMOS ajustes que el editor.
 * Ausente/null en payloads previos y en el resto de las familias.
 */
export interface LinkImperialBodyDesignBlock {
  assetUrl: string;
  config: ImperialBodyDesignConfig;
}

/** Imperial: diseño congelado de la BANDA metálica (misma semántica). */
export interface LinkImperialBandDesignBlock {
  assetUrl: string;
  config: ImperialBandDesignConfig;
}

/** Torpedo: diseño congelado del CUERPO de cuero (misma semántica). */
export interface LinkTorpedoBodyDesignBlock {
  assetUrl: string;
  config: TorpedoBodyDesignConfig;
}

/**
 * Torpedo: ajustes congelados de la BANDA metálica. La textura viaja como
 * asset de la variante (`design.textureBase64`); acá solo va la polaridad.
 */
export interface LinkTorpedoBandDesignBlock {
  config: TorpedoBandDesignConfig;
}

/** Id canónico de variante (R4: 'A' | 'B' | 'C'). */
export type LinkVariantId = 'A' | 'B' | 'C';
export const LINK_VARIANT_IDS: readonly LinkVariantId[] = ['A', 'B', 'C'];

export function isLinkVariantId(raw: unknown): raw is LinkVariantId {
  return raw === 'A' || raw === 'B' || raw === 'C';
}

/** Config que el editor manda al publicar (escala en % canónica pos 7). */
export interface LinkVariantDraft {
  id: LinkVariantId;
  label: string;
  /** % canónico [70..110] paso 0.5% — se serializa como fracción 0–1.10 (R4). */
  scalePct: number;
  /** Grados canónicos [0°, 360°) — se serializa módulo 360 (R4). */
  rotationDeg: number;
  mirror: boolean;
  /** Caja: true ⇒ el tinte puede teñir el asset (SVG o imagen). */
  tintApplies?: boolean;
}

/**
 * R7 (10A — desviación ADITIVA documentada): estado de margen CONGELADO al
 * publicar, para que el editor lo muestre en su panel de versiones ("la
 * variante queda marcada internamente como con riesgo"). El CLIENTE del link
 * JAMÁS lo lee (el visor público no muestra ficha técnica, spec §3-R7).
 * Es un campo opcional: los payloads que no lo traen son compatibles al 100%.
 */
export interface LinkVariantRisk {
  status: 'none' | 'safe' | 'overflow';
  /** Exceso máximo hacia afuera (mm, 1 decimal) — null si no aplica. */
  outsideMm: number | null;
  /** Atravesado máximo hacia el interior (mm, 1 decimal) — null si no aplica. */
  innerMm: number | null;
  /** §6 spec_escala: envolvente degradada ⇒ "Detección aproximada". */
  approx: boolean;
}

/** Bloque workshop del payload (R4) — branding ya resuelto por el SERVER. */
export interface LinkWorkshopBlock {
  name: string;
  logoUrl: string | null; // null ⇒ el visor cae a iniciales / "MI TALLER" (spec usuario)
  whatsapp: string | null; // E.164 SIN '+' (wa.me usa dígitos)
}

/** Bloque mateConfig del payload (R4). */
export interface LinkMateConfigBlock {
  model: string; // id del catálogo (R4: desconocido ⇒ fallback camionero en el visor)
  extDiameter: number;
  intDiameter: number;
  metal: string; // metalPreset del catálogo de color (pos 5)
  virolaColor: string | null; // null ⇒ el visor usa el preset (compat R6 pos 5)
  topFaceColor: string | null; // campo de compat con payload legacy (regla 1:1)
  cupMaterial: string; // bodyPreset del catálogo de color
  cupColor: string | null;
  /** Familia del producto (ausente en payloads previos ⇒ mate). */
  family?: LinkProductFamily;
  /** Estado propio del termo congelado (null/ausente en mates). */
  thermo?: LinkThermoConfigBlock | null;
  /** Estado propio de la caja congelado (null/ausente en mates y termos). */
  box?: LinkBoxConfigBlock | null;
  /** Estado propio de la tabla congelado (null/ausente en otras familias). */
  board?: LinkBoardConfigBlock | null;
  /** Estado propio de la Caja Bolsa Mate (null/ausente en otras familias). */
  matebox?: LinkMateBoxConfigBlock | null;
  /** Imperial: diseño del cuerpo de cuero (null/ausente en otras familias). */
  imperialBody?: LinkImperialBodyDesignBlock | null;
  /** Imperial: diseño de la banda metálica (null/ausente en otras familias). */
  imperialBand?: LinkImperialBandDesignBlock | null;
  /** Torpedo: diseño del cuerpo de cuero (null/ausente en otras familias). */
  torpedoBody?: LinkTorpedoBodyDesignBlock | null;
  /** Torpedo: polaridad del relieve de la banda (null/ausente si no aplica). */
  torpedoBand?: LinkTorpedoBandDesignBlock | null;
}

/** Variante SERIALIZADA (R4): fracción y módulo 360. */
export interface LinkVariantPayload {
  id: LinkVariantId;
  label: string;
  assetUrl: string;
  /** Fracción 0–1.10 (R4) — el visor la re-arbitra con sus contratos. */
  scale: number;
  /** Grados módulo 360 (R4). */
  rotation: number;
  mirror: boolean;
  /** Caja: true ⇒ el asset publicado admite tinte (SVG o imagen). */
  tintApplies?: boolean;
  /** R7 10A: márgenes congelados — solo la vista del editor lo consume. */
  risk: LinkVariantRisk | null;
}

/** payload completo (R4). */
export interface LinkPayload {
  schemaVersion: typeof LINK_SCHEMA_VERSION;
  linkId: string;
  createdAt: string; // ISO
  expiresAt: string; // ISO (+48 h, R5)
  workshop: LinkWorkshopBlock;
  mateConfig: LinkMateConfigBlock;
  variants: LinkVariantPayload[];
}

/* -------------------------------------------------------------------------- */
/* Normalizadores puros (el route los re-usa para validar lo que llega)        */
/* -------------------------------------------------------------------------- */

/**
 * Truncado elegante del label a LINK_LABEL_MAX (§6: "labels de hasta 40
 * caracteres, truncado elegante"): corta en el último espacio previo al límite
 * si existe (palabra jamás a mitades), sin elipsis en MVP (el slot es corto).
 */
export function normalizeVariantLabel(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (clean.length <= LINK_LABEL_MAX) return clean;
  const cut = clean.slice(0, LINK_LABEL_MAX);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > LINK_LABEL_MAX * 0.5 ? cut.slice(0, lastSpace) : cut).trim();
}

/**
 * % del editor ⇒ FRACCIÓN 0–1.10 (R4) con 3 decimales (0.925 exacto).
 * `spec`/`boxSpec` (opcionales) mandan el default/rango del producto vigente;
 * sin spec se conserva el contrato legacy del mate (100 %, [70,100]).
 */
export function scaleFractionFromPct(
  pct: unknown,
  family: LinkProductFamily = 'mate',
  spec?: ThermoSpec | null,
  boxSpec?: BoxSpec | null,
  boardSpec?: BoardSpec | null,
  mateboxSpec?: MateBoxSpec | null,
): number {
  let v: number;
  if (family === 'matebox') {
    v =
      typeof pct === 'number' && Number.isFinite(pct)
        ? mateboxSpec
          ? normalizeMateBoxScaleFor(mateboxSpec, pct)
          : normalizeMateBoxScale(pct)
        : mateboxSpec
          ? mateboxSpec.defaultScalePct
          : MATEBOX_DEFAULT_SCALE_PCT;
  } else if (family === 'board') {
    v =
      typeof pct === 'number' && Number.isFinite(pct)
        ? boardSpec
          ? normalizeBoardScaleFor(boardSpec, pct)
          : normalizeBoardScale(pct)
        : boardSpec
          ? boardSpec.defaultScalePct
          : BOARD_DEFAULT_SCALE_PCT;
  } else if (family === 'box') {
    v =
      typeof pct === 'number' && Number.isFinite(pct)
        ? boxSpec
          ? normalizeBoxScaleFor(boxSpec, pct)
          : normalizeBoxScale(pct)
        : boxSpec
          ? boxSpec.defaultScalePct
          : BOX_DEFAULT_SCALE_PCT;
  } else if (family === 'thermo') {
    v =
      typeof pct === 'number' && Number.isFinite(pct)
        ? spec
          ? normalizeThermoScaleFor(spec, pct)
          : normalizeThermoScale(pct)
        : spec
          ? spec.defaultScalePct
          : 45;
  } else {
    v = typeof pct === 'number' && Number.isFinite(pct) ? normalizeScale(pct) : 100;
  }
  return Math.round((v / 100) * 1000) / 1000;
}

/** Deg del editor ⇒ módulo 360 canónico (R4; misma R3 de pos 6 paso 0.5°). */
export function rotationDegPayload(deg: unknown): number {
  return normalizeRotation(deg);
}

/**
 * ¿El draft es publicable? (§6: "al menos 1 variante con diseño y el mate
 * configurado; 3 variantes máximo"). Las configs llegan NORMALIZADAS — acá
 * solo se controla cantidad + ids válidos y sin duplicados.
 *
 * `max` permite que el publish actual exija UNA sola variante
 * (`PUBLISH_VARIANTS_MAX`) sin romper la validación legacy de A/B/C que usan
 * los payloads ya publicados.
 */
export function isPublishableDraft(
  variants: readonly LinkVariantDraft[],
  max: number = LINK_VARIANTS_MAX,
): boolean {
  if (variants.length < 1 || variants.length > max) return false;
  const ids = new Set(variants.map((v) => v.id));
  if (ids.size !== variants.length) return false;
  return variants.every((v) => isLinkVariantId(v.id) && v.label.trim().length > 0);
}

/**
 * Decisión del titular (nov-2026): por ahora el Enlace Comercial publica UN
 * SOLO diseño. El payload y el visor siguen leyendo links legacy con A/B/C.
 */
export const PUBLISH_VARIANTS_MAX = 1;
export const SINGLE_PUBLISH_VARIANT_LABEL = 'Diseño actual';

/** Variante única del publish: toma rotación/escala/espejo VIGENTES del editor. */
export function buildPublishVariant(design: {
  scale: number;
  rotation: number;
  mirror: boolean;
  family?: LinkProductFamily;
  /** Spec del producto thermo: default/rango propios (botella 72 %, [15,100]). */
  spec?: ThermoSpec | null;
  /** Spec de la caja: default/rango propios (85 %, [20,100]). */
  boxSpec?: BoxSpec | null;
  /** Spec de la tabla: default/rango propios (45 %, [10,100]). */
  boardSpec?: BoardSpec | null;
  /** Spec de la caja bolsa: default/rango propios (50 %, [12,100]). */
  mateboxSpec?: MateBoxSpec | null;
  /** Caja: true ⇒ el archivo admite tinte (SVG o imagen). */
  tintApplies?: boolean;
}): LinkVariantDraft {
  const scalePct =
    design.family === 'matebox'
      ? design.mateboxSpec
        ? normalizeMateBoxScaleFor(design.mateboxSpec, design.scale)
        : normalizeMateBoxScale(design.scale)
      : design.family === 'board'
        ? design.boardSpec
          ? normalizeBoardScaleFor(design.boardSpec, design.scale)
          : normalizeBoardScale(design.scale)
        : design.family === 'box'
          ? design.boxSpec
            ? normalizeBoxScaleFor(design.boxSpec, design.scale)
            : normalizeBoxScale(design.scale)
          : design.family === 'thermo'
            ? design.spec
              ? normalizeThermoScaleFor(design.spec, design.scale)
              : normalizeThermoScale(design.scale)
            : normalizeScale(design.scale);
  return {
    id: 'A',
    label: SINGLE_PUBLISH_VARIANT_LABEL,
    scalePct,
    rotationDeg: rotationDegPayload(design.rotation),
    mirror:
      design.family === 'box' || design.family === 'board' || design.family === 'matebox'
        ? false
        : Boolean(design.mirror),
    tintApplies: design.family === 'box' ? Boolean(design.tintApplies) : undefined,
  };
}

/** Armado puro del payload (R4). `assetUrl` ya lo subió el server. */
export function buildLinkPayload(input: {
  linkId: string;
  nowMs: number;
  expiresMs: number;
  workshop: LinkWorkshopBlock;
  mateConfig: LinkMateConfigBlock;
  variants: readonly LinkVariantDraft[];
  assetUrl: string;
  /** R7 10A: margen congelado por variante (el editor lo calcula por escala). */
  riskByVariant?: Partial<Record<LinkVariantId, LinkVariantRisk>>;
}): LinkPayload {
  const family = input.mateConfig.family ?? 'mate';
  const product = family === 'mate' ? null : resolveProduct(input.mateConfig.model);
  const spec = product && isThermoProduct(product) ? product.thermo : null;
  const boxSpec = product && isBoxProduct(product) ? product.box : null;
  const boardSpec = product && isBoardProduct(product) ? product.board : null;
  const mateboxSpec = product && isMateBoxProduct(product) ? product.matebox : null;
  return {
    schemaVersion: LINK_SCHEMA_VERSION,
    linkId: input.linkId,
    createdAt: new Date(input.nowMs).toISOString(),
    expiresAt: new Date(input.expiresMs).toISOString(),
    workshop: { ...input.workshop },
    mateConfig: { ...input.mateConfig },
    variants: input.variants.map((v) => ({
      id: v.id,
      label: normalizeVariantLabel(v.label),
      assetUrl: input.assetUrl,
      scale: scaleFractionFromPct(v.scalePct, family, spec, boxSpec, boardSpec, mateboxSpec),
      rotation: rotationDegPayload(v.rotationDeg),
      mirror:
        family === 'box' || family === 'board' || family === 'matebox' ? false : v.mirror,
      tintApplies: family === 'box' ? Boolean(v.tintApplies) : undefined,
      risk: input.riskByVariant?.[v.id] ?? null,
    })),
  };
}

/* -------------------------------------------------------------------------- */
/* Draft persistible del editor (projects.state.linkDraft)                     */
/* ---------------------------------------------------------------------------- */

/**
 * Fila del borrador de variantes que el PROJECT STATE persiste (decisión
 * 10A: labels y configs no se pierden al recargar). `included` controla si
 * esa fila va al publish (el payload solo recibe las incluidas). SOLO vive
 * en el jsonb del proyecto — jamás en el payload del link congelado.
 */
export interface StoredVariantRow extends LinkVariantDraft {
  included: boolean;
}

/**
 * Normalizador tolerante del jsonb (mismo criterio que normalizeState):
 * ≤3 filas, ids válidos y sin duplicados (primera ocurrencia gana), label
 * ≤40 con truncado elegante, escala/rotación a la canónica, `included`
 * booleano. Basura ⇒ fila ignorada; nada explota la carga del proyecto.
 */
export function normalizeVariantRows(
  raw: unknown,
  family: LinkProductFamily = 'mate',
  spec?: ThermoSpec | null,
  boxSpec?: BoxSpec | null,
  boardSpec?: BoardSpec | null,
  mateboxSpec?: MateBoxSpec | null,
): StoredVariantRow[] {
  if (!Array.isArray(raw)) return [];
  const rows: StoredVariantRow[] = [];
  const seen = new Set<LinkVariantId>();
  for (const item of raw.slice(0, LINK_VARIANTS_MAX)) {
    const candidate = (item ?? {}) as Record<string, unknown>;
    if (!isLinkVariantId(candidate.id) || seen.has(candidate.id)) continue;
    seen.add(candidate.id);
    const scalePct =
      family === 'matebox'
        ? mateboxSpec
          ? normalizeMateBoxScaleFor(mateboxSpec, candidate.scalePct)
          : normalizeMateBoxScale(candidate.scalePct)
        : family === 'board'
          ? boardSpec
            ? normalizeBoardScaleFor(boardSpec, candidate.scalePct)
            : normalizeBoardScale(candidate.scalePct)
          : family === 'box'
            ? boxSpec
              ? normalizeBoxScaleFor(boxSpec, candidate.scalePct)
              : normalizeBoxScale(candidate.scalePct)
            : family === 'thermo'
              ? spec
                ? normalizeThermoScaleFor(spec, candidate.scalePct)
                : normalizeThermoScale(candidate.scalePct)
              : normalizeScale(candidate.scalePct);
    rows.push({
      id: candidate.id as LinkVariantId,
      label: normalizeVariantLabel(candidate.label),
      scalePct,
      rotationDeg: rotationDegPayload(candidate.rotationDeg),
      mirror:
        family === 'box' || family === 'board' || family === 'matebox'
          ? false
          : Boolean(candidate.mirror),
      tintApplies: family === 'box' ? candidate.tintApplies === true : undefined,
      included: Boolean(candidate.included),
    });
  }
  return rows;
}

/** Variantes que van al publish (las incluidas, en orden A→C). */
export function includedRows(rows: readonly StoredVariantRow[]): StoredVariantRow['id'][] {
  return rows.filter((r) => r.included).map((r) => r.id);
}

/**
 * §3-R4 compat: un payload legado (schemaVersion ausente o 1) renderiza 1:1
 * (aceptando `textureDataUrl` inline). El visor decide con este helper.
 */
export function isLegacyPayload(raw: unknown): boolean {
  const v =
    raw !== null && typeof raw === 'object' ? (raw as { schemaVersion?: unknown }).schemaVersion : undefined;
  return v === undefined || v === 1;
}
