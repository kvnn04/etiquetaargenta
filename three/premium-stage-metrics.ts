/* ============================================================================
 * MÉTRICAS DEL ESCENARIO PREMIUM — mesa, pedestal y focos.
 * ----------------------------------------------------------------------------
 * El escenario vive en milímetros, igual que los productos. Sus proporciones
 * salen del prototipo `escenario_3d_premium.html` (1 unidad ≈ 55 mm) para que
 * un mate chico y una tabla de asado grande compartan el mismo lenguaje:
 *
 *   · pedestal de mármol: 2,05× el radio visual del sujeto;
 *   · mesa de nogal: 2,05× el pedestal (misma relación que el prototipo);
 *   · focos: apenas fuera del borde de la mesa, a 1,12 radios por encima;
 *   · piso: 0,94 radios por debajo de la mesa (las patas de los trípodes).
 *
 * El radio visual contempla tanto el ancho como la altura del producto: un
 * termo alto necesita una mesa mayor aunque su radio horizontal sea chico.
 * Sin esto, los focos quedarían a la altura de la tapa y taparían el grabado.
 * ============================================================================ */

export interface PremiumStageMetrics {
  /** Radio del disco de mármol sobre el que apoya el producto. */
  pedestalRadiusMm: number;
  /** Espesor del mármol (del asiento hacia abajo). */
  pedestalHeightMm: number;
  /** Radio de la mesa redonda de nogal. */
  tableRadiusMm: number;
  /** Espesor del tablero de nogal. */
  tableThicknessMm: number;
  /** Y de la cara superior del tablero (negativa: el asiento es Y=0). */
  tableTopY: number;
  /** Y del piso donde apoyan los trípodes. */
  floorY: number;
  /** Distancia horizontal del centro a cada foco. */
  lampXZRadiusMm: number;
  /** Altura de la cabeza de cada foco sobre el asiento. */
  lampHeightMm: number;
  /** Altura a la que apuntan los cuatro focos (centro del producto). */
  lampTargetY: number;
  /** Radio del barril de cada foco. */
  lampHeadRadiusMm: number;
  /** Densidad de niebla exponencial (1/mm), proporcional al escenario. */
  fogDensity: number;
}

/** Piso de escala: evita un pedestal diminuto en mates muy chicos. */
export const PREMIUM_STAGE_MIN_VISUAL_RADIUS_MM = 32;
/** Piso del radio del mármol: siempre hay lugar para leer el borde. */
export const PREMIUM_STAGE_MIN_PEDESTAL_RADIUS_MM = 86;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function premiumStageMetrics(
  subjectRadiusMm: number,
  subjectHeightMm: number,
): PremiumStageMetrics {
  const radius = Number.isFinite(subjectRadiusMm) ? Math.max(0, subjectRadiusMm) : 0;
  const height = Number.isFinite(subjectHeightMm) ? Math.max(0, subjectHeightMm) : 0;

  /* El alto pesa menos que el ancho: la mesa acompaña la silueta, no la
   * convierte en una torre. 0,38× el alto alcanza para termos y botellas. */
  const visualRadiusMm = Math.max(
    PREMIUM_STAGE_MIN_VISUAL_RADIUS_MM,
    radius,
    height * 0.38,
  );

  const pedestalRadiusMm = Math.max(
    PREMIUM_STAGE_MIN_PEDESTAL_RADIUS_MM,
    visualRadiusMm * 1.55,
  );
  const pedestalHeightMm = clamp(pedestalRadiusMm * 0.115, 9, 58);
  const tableRadiusMm = pedestalRadiusMm * 2.05;
  const tableThicknessMm = clamp(tableRadiusMm * 0.085, 14, 82);
  const tableTopY = -pedestalHeightMm;
  const floorY = tableTopY - tableRadiusMm * 0.94;

  return {
    pedestalRadiusMm,
    pedestalHeightMm,
    tableRadiusMm,
    tableThicknessMm,
    tableTopY,
    floorY,
    lampXZRadiusMm: tableRadiusMm * 1.174,
    lampHeightMm: tableTopY + tableRadiusMm * 1.124,
    lampTargetY: Math.max(10, height * 0.45),
    lampHeadRadiusMm: tableRadiusMm * 0.0506,
    fogDensity: 0.17 / tableRadiusMm,
  };
}
