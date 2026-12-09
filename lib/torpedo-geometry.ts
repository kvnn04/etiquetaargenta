/* ============================================================================
 * MATE TORPEDO — geometría de referencia compartida
 * ----------------------------------------------------------------------------
 * Extraído de `Mate_torpedo.html`: perfil de cuero, banda metálica cónica,
 * unidades y cotas fijas del prototipo. Lo consumen el builder 3D, los
 * compositores de diseño y la Ficha HD. El producto NO escala con los sliders
 * globales: la escala es 45 mm por 1.244 unidades (base de la banda Ø90 mm).
 *
 * El cuero sube hasta `bodyTop` (0.64) y la banda metálica cónica lo cubre
 * desde 0.635 hasta la boca (1.21). El grabado principal vive sobre la pared
 * exterior de la banda, no sobre una corona plana.
 * ============================================================================ */

import type { MateProduct } from '@/lib/catalog';
import { TORPEDO_MM_PER_UNIT } from '@/lib/catalog';

export const TORPEDO_UNIT = {
  /** Piso de la base en cruz. */
  baseBottom: -1.52,
  /** Polo inferior del cuerpo de cuero. */
  bodyBottom: -1.42,
  /** Hombro del cuero: fin del perfil ovoide original y arranque de la banda. */
  bodyTop: 0.64,
  /** Centro de la panza. */
  bellyCenter: -0.18,
  /** Radio máximo de la panza. */
  bellyRadius: 1.32,
  /** Radio del hombro del cuero. */
  shoulderRadius: 1.242,
  /** Contacto de la base en cruz con el cuerpo. */
  baseTopContact: -0.68,
  /** Espesor de cada pata de la cruz. */
  baseThickness: 0.18,
  /** Radio y altura del disco central. */
  hubRadius: 0.24,
  hubHeight: 0.14,
  /** Unión de las costuras de la base. */
  baseJunction: -1.398,
  /** Altura total del prototipo (boca). */
  top: 1.21,
  /** Interior de calabaza. */
  gourdTop: 1.185,
  gourdBottom: -0.52,
  gourdMouthRadius: 0.885,
  /** Largo y radio de una puntada. */
  stitchLength: 0.042,
  stitchRadius: 0.0062,
} as const;

/**
 * Banda / virola metálica cónica del prototipo (unidades del HTML).
 * Perfil continuo: brida inferior, cono exterior y labio de la boca.
 */
export const TORPEDO_BAND_UNIT = {
  /** Arranque de la banda sobre el hombro del cuero. */
  baseY: 0.635,
  /** Fin de la brida vertical inferior. */
  flangeTopY: 0.667,
  /** Fin del cono exterior (arranca el labio). */
  coneTopY: 1.155,
  /** Boca: plano superior del labio. */
  lipTopY: 1.21,
  /** Radio exterior de la brida (el mayor del producto). */
  baseOuterR: 1.244,
  /** Radio exterior del cono arriba. */
  coneTopOuterR: 0.992,
  /** Labio superior: radios exterior e interior del plano de la boca. */
  lipOuterR: 0.955,
  lipInnerR: 0.915,
  /** Boca interior de la calabaza. */
  innerMouthR: 0.885,
  /** Pared interior: base y estante inferior. */
  innerBaseR: 1.185,
  innerShelfR: 0.935,
  innerShelfY: 1.14,
  /** Piel exterior engravable (apenas fuera del lathe, como el prototipo). */
  engravingBaseY: 0.667,
  engravingTopY: 1.155,
  engravingBaseR: 1.242,
  engravingTopR: 0.992,
} as const;

/** Altura de mundo (mm, piso Y=0) de una coordenada vertical del prototipo. */
export function torpedoWorldY(yUnit: number): number {
  return (yUnit - TORPEDO_UNIT.baseBottom) * TORPEDO_MM_PER_UNIT;
}

/** Radio de mundo (mm) de una coordenada radial del prototipo. */
export function torpedoWorldR(rUnit: number): number {
  return rUnit * TORPEDO_MM_PER_UNIT;
}

/** Perfil exacto del cuero del prototipo (radio en unidades). */
export function torpedoBodyRadiusUnit(yUnit: number): number {
  const { bodyBottom, bodyTop, bellyCenter, bellyRadius, shoulderRadius } = TORPEDO_UNIT;
  if (yUnit <= bodyBottom) return 0;
  if (yUnit >= bodyTop) return shoulderRadius;

  if (yUnit < bellyCenter) {
    const t = (yUnit - bodyBottom) / (bellyCenter - bodyBottom);
    const sphere = Math.sqrt(Math.max(0, 1 - (1 - t) ** 2));
    const taper = 0.9 + 0.1 * Math.sin(t * (Math.PI / 2));
    return bellyRadius * sphere * taper;
  }

  const u = (yUnit - bellyCenter) / (bodyTop - bellyCenter);
  const k = Math.sqrt(1 - (shoulderRadius / bellyRadius) ** 2);
  return bellyRadius * Math.sqrt(Math.max(0, 1 - (k * u) ** 2));
}

export interface TorpedoDimensions {
  /** Factor unidades → mm (radial y vertical). */
  scale: number;
  /** Altura de la boca (mundo Y): 98.75 mm. */
  topY: number;
  /** Radio de la boca interior: 32 mm (Ø64). */
  rIn: number;
  /** Radio exterior de la banda: 45 mm (Ø90). */
  rOut: number;
  bodyBottomY: number;
  bodyTopY: number;
  baseTopContactY: number;
  gourdTopY: number;
  gourdBottomY: number;
  baseThickness: number;
  hubRadius: number;
  hubHeight: number;

  /* Banda metálica cónica. */
  bandBaseY: number;
  bandFlangeTopY: number;
  bandConeTopY: number;
  /** Plano de la boca (mismo valor que `topY`). */
  bandLipTopY: number;
  bandBaseOuterR: number;
  bandConeTopOuterR: number;
  bandLipOuterR: number;
  bandLipInnerR: number;
  bandInnerMouthR: number;
  bandInnerBaseR: number;
  bandInnerShelfR: number;
  bandInnerShelfY: number;

  /* Piel exterior que recibe el grabado principal. */
  bandEngravingBaseY: number;
  bandEngravingTopY: number;
  bandEngravingBaseR: number;
  bandEngravingTopR: number;
  /** Largo de la generatriz del cono (mm). */
  bandEngravingSlantMm: number;
  /** Perímetro medio del cono (mm) para proporción del arte. */
  bandEngravingCircumferenceMm: number;
  /** Alto vertical de la banda, de la brida a la boca (mm). */
  bandHeightMm: number;
}

/**
 * Cotas fijas del Torpedo. Si el producto declara `fixed`, manda ese contrato
 * (así la ficha y el editor comparten exactamente los mismos números).
 */
export function torpedoDimensions(product: MateProduct): TorpedoDimensions {
  const fixed = product.fixed;
  const scale = TORPEDO_MM_PER_UNIT;
  const topY = fixed?.totalHeightMm ?? torpedoWorldY(TORPEDO_UNIT.top);
  const bandEngravingBaseY = torpedoWorldY(TORPEDO_BAND_UNIT.engravingBaseY);
  const bandEngravingTopY = torpedoWorldY(TORPEDO_BAND_UNIT.engravingTopY);
  const bandEngravingBaseR = torpedoWorldR(TORPEDO_BAND_UNIT.engravingBaseR);
  const bandEngravingTopR = torpedoWorldR(TORPEDO_BAND_UNIT.engravingTopR);
  const bandEngravingSlantMm = Math.hypot(
    bandEngravingBaseR - bandEngravingTopR,
    bandEngravingTopY - bandEngravingBaseY,
  );
  const bandEngravingCircumferenceMm =
    2 * Math.PI * ((bandEngravingBaseR + bandEngravingTopR) / 2);

  return {
    scale,
    topY,
    rIn: (fixed?.intDiameterMm ?? 2 * TORPEDO_BAND_UNIT.innerMouthR * scale) / 2,
    rOut: (fixed?.extDiameterMm ?? 2 * TORPEDO_BAND_UNIT.baseOuterR * scale) / 2,
    bodyBottomY: torpedoWorldY(TORPEDO_UNIT.bodyBottom),
    bodyTopY: torpedoWorldY(TORPEDO_UNIT.bodyTop),
    baseTopContactY: torpedoWorldY(TORPEDO_UNIT.baseTopContact),
    gourdTopY: torpedoWorldY(TORPEDO_UNIT.gourdTop),
    gourdBottomY: torpedoWorldY(TORPEDO_UNIT.gourdBottom),
    baseThickness: TORPEDO_UNIT.baseThickness * scale,
    hubRadius: TORPEDO_UNIT.hubRadius * scale,
    hubHeight: TORPEDO_UNIT.hubHeight * scale,

    bandBaseY: torpedoWorldY(TORPEDO_BAND_UNIT.baseY),
    bandFlangeTopY: torpedoWorldY(TORPEDO_BAND_UNIT.flangeTopY),
    bandConeTopY: torpedoWorldY(TORPEDO_BAND_UNIT.coneTopY),
    bandLipTopY: topY,
    bandBaseOuterR: torpedoWorldR(TORPEDO_BAND_UNIT.baseOuterR),
    bandConeTopOuterR: torpedoWorldR(TORPEDO_BAND_UNIT.coneTopOuterR),
    bandLipOuterR: torpedoWorldR(TORPEDO_BAND_UNIT.lipOuterR),
    bandLipInnerR: torpedoWorldR(TORPEDO_BAND_UNIT.lipInnerR),
    bandInnerMouthR: torpedoWorldR(TORPEDO_BAND_UNIT.innerMouthR),
    bandInnerBaseR: torpedoWorldR(TORPEDO_BAND_UNIT.innerBaseR),
    bandInnerShelfR: torpedoWorldR(TORPEDO_BAND_UNIT.innerShelfR),
    bandInnerShelfY: torpedoWorldY(TORPEDO_BAND_UNIT.innerShelfY),

    bandEngravingBaseY,
    bandEngravingTopY,
    bandEngravingBaseR,
    bandEngravingTopR,
    bandEngravingSlantMm,
    bandEngravingCircumferenceMm,
    bandHeightMm: topY - torpedoWorldY(TORPEDO_BAND_UNIT.baseY),
  };
}

/** Radio del cuero (mm) a una altura de mundo dada. El cuero termina en `bodyTopY`. */
export function torpedoBodyRadiusAtY(dims: TorpedoDimensions, yMm: number): number {
  const yUnit = yMm / dims.scale + TORPEDO_UNIT.baseBottom;
  return torpedoBodyRadiusUnit(yUnit) * dims.scale;
}

/** Radio máximo real del conjunto (cuerpo incluido) para el encuadre. */
export function torpedoMaxRadiusMm(dims: TorpedoDimensions): number {
  return Math.max(dims.rOut, TORPEDO_UNIT.bellyRadius * dims.scale);
}
