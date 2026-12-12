/* ============================================================================
 * BASE METÁLICA — geometría compartida (con o sin redonditos)
 * ----------------------------------------------------------------------------
 * Piezas del prototipo común al Imperial y al Torpedo:
 *   · fleje cincelado en U, una banda por pata de la cruz;
 *   · opcional: aro central que envuelve el nudo y une las cuatro U;
 *   · tapa inferior en cruz, abierta entre patas;
 *   · opcional: cuatro regatones (collarín, dos aros y bolita de apoyo).
 *
 * La variante «sin redonditos» conserva el fleje y la tapa, y apoya sobre la
 * cara inferior de la tapa metálica. La variante con redonditos suma los
 * regatones y apoya sobre las bolitas.
 *
 * Coordenadas del prototipo, relativas a yBottom (borde inferior de la base
 * en cruz, Y=0 en el mundo):
 *   · fleje: alto 0.105, centrado en yBottom + 0.105/2 − 0.004;
 *   · tapa: cara superior en yBottom − 0.004, espesor 0.012;
 *   · regatón: grupo en yBottom − 0.004; collarín de alto 0.068 / radio 0.072
 *     desde el grupo hacia abajo; aros en −0.016 y −0.048; bolita de radio
 *     0.092 centrada en −0.068 − 0.092·0.62.
 *
 * Todas las medidas se escalan por el factor radial del producto (scaleR), de
 * modo que el Imperial (D_ext variable) y el Torpedo (Ø90 fijo) usan la misma
 * pieza en proporción a su tamaño. El material NO se define acá: cada producto
 * pasa la MISMA instancia de metal de su banda/virola en editor, visor y ficha.
 * ============================================================================ */

import {
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Path,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const BASE_METAL_U = {
  trimHeight: 0.105,
  trimBottomOffset: -0.004,
  trimThickness: 0.038,
  trimBeadThickness: 0.012,
  trimBeadHeight: 0.022,
  trimBeadInset: 0.85,
  trimClearance: 0.004,
  /* Chapa fina: la tapa no debe enterrar el aro superior del regatón. */
  plateThickness: 0.012,
  plateOverhang: 0.006,
  footGroupOffset: -0.004,
  collarHeight: 0.068,
  collarRadius: 0.072,
  ringOffsets: [-0.016, -0.048] as const,
  ringTubeRadius: 0.009,
  ballRadius: 0.092,
  ballDropFactor: 0.62,
  footInsetFactor: 0.25,
} as const;

export interface MetalBaseMetrics {
  /** Borde inferior de la base de cuero (mundo). */
  yBottomMm: number;
  /** Radio del extremo exterior de cada pata de cuero. */
  legRadiusMm: number;
  /** Mitad del espesor de la pata (lateral). */
  legHalfThicknessMm: number;
  /** Fleje cincelado. */
  trimHeightMm: number;
  trimBottomY: number;
  trimCenterY: number;
  trimTopY: number;
  trimThicknessMm: number;
  trimBeadThicknessMm: number;
  trimBeadHeightMm: number;
  /** Tapa metálica inferior en cruz. */
  plateThicknessMm: number;
  plateTopY: number;
  plateBottomY: number;
  /** Regatones: collarín, dos aros y bolita. */
  footGroupY: number;
  collarHeightMm: number;
  collarRadiusMm: number;
  collarBottomY: number;
  ringTubeRadiusMm: number;
  ringMajorRadiusMm: number;
  ringYs: readonly [number, number];
  ballRadiusMm: number;
  ballCenterY: number;
  ballBottomY: number;
  footRadialMm: number;
  footOuterRadiusMm: number;
  /** Elevación para que el apoyo elegido (bolitas o tapa) quede en Y=0. */
  productLiftMm: number;
}

/** Apoyo de la base metálica: regatones con bolitas o la tapa en cruz. */
export type MetalBaseSupport = 'feet' | 'plate';

export interface MetalBaseMetricInput {
  /** Factor radial unidades → mm del producto. */
  scaleR: number;
  /** Radio del extremo exterior de la pata de cuero. */
  legRadiusMm: number;
  /** Mitad del espesor lateral de la pata de cuero. */
  legHalfThicknessMm: number;
  /** Borde inferior de la base de cuero (por defecto Y=0). */
  yBottomMm?: number;
  /**
   * Apoyo del producto. `feet` (default) eleva hasta la bolita más baja;
   * `plate` eleva hasta la cara inferior de la tapa metálica.
   */
  support?: MetalBaseSupport;
}

/**
 * Métricas de la base metálica en mm de mundo. Todas las alturas usan
 * `scaleR` (igual que `baseThickness`) para que collarines, aros y bolitas
 * sean esferas/cilindros perfectos aunque la escala vertical difiera.
 */
export function metalBaseMetrics(input: MetalBaseMetricInput): MetalBaseMetrics {
  const scale = input.scaleR;
  const yBottomMm = input.yBottomMm ?? 0;
  const support = input.support ?? 'feet';
  const legRadiusMm = Math.max(0.1, input.legRadiusMm);

  const trimHeightMm = BASE_METAL_U.trimHeight * scale;
  const trimBottomY = yBottomMm + BASE_METAL_U.trimBottomOffset * scale;
  const trimCenterY = trimBottomY + trimHeightMm / 2;
  const trimTopY = trimBottomY + trimHeightMm;

  const plateThicknessMm = BASE_METAL_U.plateThickness * scale;
  const plateTopY = yBottomMm + BASE_METAL_U.trimBottomOffset * scale;
  const plateBottomY = plateTopY - plateThicknessMm;

  const footGroupY = yBottomMm + BASE_METAL_U.footGroupOffset * scale;
  const collarHeightMm = BASE_METAL_U.collarHeight * scale;
  const collarRadiusMm = BASE_METAL_U.collarRadius * scale;
  const collarBottomY = footGroupY - collarHeightMm;
  const ringTubeRadiusMm = BASE_METAL_U.ringTubeRadius * scale;
  const ringMajorRadiusMm = collarRadiusMm + 0.002 * scale;
  const ringYs = BASE_METAL_U.ringOffsets.map(
    (offset) => footGroupY + offset * scale,
  ) as unknown as readonly [number, number];

  const ballRadiusMm = BASE_METAL_U.ballRadius * scale;
  const ballCenterY =
    footGroupY - collarHeightMm - ballRadiusMm * BASE_METAL_U.ballDropFactor;
  const ballBottomY = ballCenterY - ballRadiusMm;
  const footRadialMm = Math.max(
    0,
    legRadiusMm - ballRadiusMm * BASE_METAL_U.footInsetFactor,
  );

  return {
    yBottomMm,
    legRadiusMm,
    legHalfThicknessMm: input.legHalfThicknessMm,
    trimHeightMm,
    trimBottomY,
    trimCenterY,
    trimTopY,
    trimThicknessMm: BASE_METAL_U.trimThickness * scale,
    trimBeadThicknessMm: BASE_METAL_U.trimBeadThickness * scale,
    trimBeadHeightMm: BASE_METAL_U.trimBeadHeight * scale,
    plateThicknessMm,
    plateTopY,
    plateBottomY,
    footGroupY,
    collarHeightMm,
    collarRadiusMm,
    collarBottomY,
    ringTubeRadiusMm,
    ringMajorRadiusMm,
    ringYs,
    ballRadiusMm,
    ballCenterY,
    ballBottomY,
    footRadialMm,
    footOuterRadiusMm: footRadialMm + ballRadiusMm,
    productLiftMm: Math.max(0, support === 'feet' ? -ballBottomY : -plateBottomY),
  };
}

/** Añade a `points` un arco de circunferencia, sin incluir el punto inicial. */
function pushMetalArc(
  points: Vector2[],
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number,
  segments: number,
): void {
  for (let i = 1; i <= segments; i++) {
    const angle = startAngle + ((endAngle - startAngle) * i) / segments;
    points.push(
      new Vector2(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius),
    );
  }
}

/**
 * Perfil en planta de UN brazo del fleje: una U abierta hacia el centro que
 * abraza los dos laterales y la punta de la pata de cuero. Las cuatro U se
 * rotan a 45°/135°/225°/315° y se solapan bajo el disco central; al no unirlas
 * con un anillo perimetral, los huecos entre los brazos de la cruz quedan
 * abiertos (no se genera ninguna tapa triangular entre patas).
 */
function metalURibbonShape(
  innerX: number,
  innerZ: number,
  thickness: number,
  scale: number,
): Shape {
  const outerX = innerX + thickness;
  const outerZ = innerZ + thickness;
  const outerRadius = Math.max(thickness * 1.4, 0.02 * scale);
  const innerRadius = Math.max(thickness * 0.35, 0.008 * scale);
  const points: Vector2[] = [
    new Vector2(0, -outerZ),
    new Vector2(outerX - outerRadius, -outerZ),
  ];
  pushMetalArc(
    points,
    outerX - outerRadius,
    -outerZ + outerRadius,
    outerRadius,
    -Math.PI / 2,
    0,
    4,
  );
  points.push(new Vector2(outerX, outerZ - outerRadius));
  pushMetalArc(
    points,
    outerX - outerRadius,
    outerZ - outerRadius,
    outerRadius,
    0,
    Math.PI / 2,
    4,
  );
  points.push(new Vector2(0, outerZ));
  points.push(new Vector2(0, innerZ));
  points.push(new Vector2(innerX - innerRadius, innerZ));
  pushMetalArc(
    points,
    innerX - innerRadius,
    innerZ - innerRadius,
    innerRadius,
    Math.PI / 2,
    0,
    4,
  );
  points.push(new Vector2(innerX, -innerZ + innerRadius));
  pushMetalArc(
    points,
    innerX - innerRadius,
    -innerZ + innerRadius,
    innerRadius,
    0,
    -Math.PI / 2,
    4,
  );
  points.push(new Vector2(0, -innerZ));
  return new Shape(points);
}

/** Luz mínima entre el metal y el cuero, en mm de mundo. */
function metalTrimClearance(scaleR: number): number {
  return Math.max(0.18, BASE_METAL_U.trimClearance * scaleR);
}

/**
 * Perfil anular cerrado para el nudo central. Se construye con segmentos
 * explícitos (no con `absarc`) porque la extrusión usa `curveSegments: 1`.
 */
function metalAnnulusShape(
  innerRadius: number,
  outerRadius: number,
  segments = 72,
): Shape {
  const shape = new Shape();
  for (let i = 0; i < segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    const x = Math.cos(angle) * outerRadius;
    const y = Math.sin(angle) * outerRadius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  /* Hueco en sentido horario, opuesto al contorno exterior. */
  const hole = new Path();
  for (let i = 0; i < segments; i++) {
    const angle = -(i / segments) * Math.PI * 2;
    const x = Math.cos(angle) * innerRadius;
    const y = Math.sin(angle) * innerRadius;
    if (i === 0) hole.moveTo(x, y);
    else hole.lineTo(x, y);
  }
  hole.closePath();
  shape.holes.push(hole);
  return shape;
}

function extrudeMetalRibbon(
  shape: Shape,
  height: number,
  centerY: number,
): BufferGeometry {
  const bevelThickness = Math.min(0.12, height * 0.08);
  /* El bisel suma espesor ARRIBA y ABAJO: se descuenta del `depth` para que la
   * pieza mida exactamente `height` (el fleje debe conservar sus 0.105 u). */
  const depth = Math.max(height * 0.2, height - 2 * bevelThickness);
  const geometry = new ExtrudeGeometry(shape, {
    steps: 1,
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize: bevelThickness * 0.9,
    bevelSegments: 1,
    curveSegments: 1,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  geometry.translate(0, centerY - (box.min.y + box.max.y) / 2, 0);
  return geometry;
}

function rotateMetalArm(
  geometry: BufferGeometry,
  angleRad: number,
): BufferGeometry {
  const clone = geometry.clone();
  clone.rotateY(angleRad);
  return clone;
}

/**
 * Aro central que envuelve el nudo de cuero donde se unen las cuatro patas.
 * Repite el fleje de las patas (misma altura, espesor radial y cordón
 * cincelado) y se fusiona con las cuatro U para que la base se lea como una
 * sola pieza continua, sin cuero visible en la intersección.
 */
export function buildMetalBaseHubBandGeometry(
  metrics: MetalBaseMetrics,
  scaleR: number,
  hubRadiusMm: number,
): BufferGeometry {
  const innerRadius =
    Math.max(0.1, hubRadiusMm) + metalTrimClearance(scaleR);
  const outerRadius = innerRadius + metrics.trimThicknessMm;

  const main = extrudeMetalRibbon(
    metalAnnulusShape(innerRadius, outerRadius),
    metrics.trimHeightMm,
    metrics.trimCenterY,
  );

  /* Mismo cordón que el fleje: sobresale apenas del canto exterior. */
  const beadInset = metrics.trimThicknessMm * BASE_METAL_U.trimBeadInset;
  const beadInner = innerRadius + beadInset;
  const bead = extrudeMetalRibbon(
    metalAnnulusShape(beadInner, beadInner + metrics.trimBeadThicknessMm),
    metrics.trimBeadHeightMm,
    metrics.trimCenterY,
  );

  const merged = mergeGeometries([main, bead], false);
  main.dispose();
  bead.dispose();
  if (!merged) {
    throw new Error('No se pudo fusionar el aro central de la base metálica');
  }
  return merged;
}

/**
 * Fleje cincelado: cuatro bandas en U de 0.105 u de alto, una por pata, con un
 * cordón central en relieve. Cada U abraza los laterales y la punta de su pata
 * y queda abierta hacia el centro: los huecos entre los brazos de la cruz se
 * mantienen libres, sin ninguna tapa triangular entre patas. El facetado del
 * bevel (normales planas) da el aspecto de metal trabajado sin otro material.
 *
 * Si se pasa `hubRadiusMm`, se suma un aro cerrado alrededor del nudo central
 * y se fusiona con las cuatro U; es el modo que usa la variante sin redonditos.
 */
export function buildMetalBaseTrimGeometry(
  metrics: MetalBaseMetrics,
  scaleR: number,
  hubRadiusMm?: number,
): BufferGeometry {
  /* Luz mínima para que el metal no comparta plano con el cuero; el bisel de
   * la extrusión termina de cerrar cualquier ranura. */
  const clearance = metalTrimClearance(scaleR);

  const mainShape = metalURibbonShape(
    metrics.legRadiusMm + clearance,
    metrics.legHalfThicknessMm + clearance,
    metrics.trimThicknessMm,
    scaleR,
  );
  const main = extrudeMetalRibbon(
    mainShape,
    metrics.trimHeightMm,
    metrics.trimCenterY,
  );

  /* Cordón que sobresale del cuerpo del fleje: lee como moldura cincelada. */
  const beadInset = metrics.trimThicknessMm * BASE_METAL_U.trimBeadInset;
  const beadShape = metalURibbonShape(
    metrics.legRadiusMm + clearance + beadInset,
    metrics.legHalfThicknessMm + clearance + beadInset,
    metrics.trimBeadThicknessMm,
    scaleR,
  );
  const bead = extrudeMetalRibbon(
    beadShape,
    metrics.trimBeadHeightMm,
    metrics.trimCenterY,
  );

  const arm = mergeGeometries([main, bead], false);
  main.dispose();
  bead.dispose();
  if (!arm) throw new Error('No se pudo fusionar el fleje de la base metálica');

  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    parts.push(rotateMetalArm(arm, Math.PI / 4 + i * (Math.PI / 2)));
  }
  arm.dispose();

  if (hubRadiusMm !== undefined && hubRadiusMm > 0) {
    parts.push(buildMetalBaseHubBandGeometry(metrics, scaleR, hubRadiusMm));
  }

  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('No se pudo fusionar la base metálica');

  /* Normales planas: el bisel y el cordón se leen facetados, como cincelados. */
  merged.deleteAttribute('normal');
  merged.computeVertexNormals();
  return merged;
}

/**
 * Tapa inferior en cruz: cierra la base de cuero por debajo. Las cuatro patas
 * de metal se solapan en el centro (quedan ocultas por el disco de cuero) y
 * sobresalen apenas del canto para que se lea como una pieza de metal.
 */
export function buildMetalBasePlateGeometry(
  metrics: MetalBaseMetrics,
  scaleR: number,
): BufferGeometry {
  const overhang = Math.max(0.12, BASE_METAL_U.plateOverhang * scaleR);
  const length = metrics.legRadiusMm + overhang;
  const halfWidth = metrics.legHalfThicknessMm + overhang;
  const cornerRadius = Math.min(halfWidth * 0.8, 0.05 * scaleR);
  const shape = new Shape();
  shape.moveTo(0, -halfWidth);
  shape.lineTo(length - cornerRadius, -halfWidth);
  shape.absarc(
    length - cornerRadius,
    -halfWidth + cornerRadius,
    cornerRadius,
    -Math.PI / 2,
    0,
    false,
  );
  shape.lineTo(length, halfWidth - cornerRadius);
  shape.absarc(
    length - cornerRadius,
    halfWidth - cornerRadius,
    cornerRadius,
    0,
    Math.PI / 2,
    false,
  );
  shape.lineTo(0, halfWidth);
  shape.closePath();

  const arm = extrudeMetalRibbon(
    shape,
    metrics.plateThicknessMm,
    (metrics.plateTopY + metrics.plateBottomY) / 2,
  );
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    parts.push(rotateMetalArm(arm, Math.PI / 4 + i * (Math.PI / 2)));
  }
  arm.dispose();

  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('No se pudo fusionar la tapa de la base metálica');
  merged.deleteAttribute('normal');
  merged.computeVertexNormals();
  return merged;
}

/**
 * Regatones de las 4 puntas: collarín cilíndrico, dos aros toroidales y una
 * bolita de apoyo. Todo cuelga por debajo de yBottom y usa la MISMA instancia
 * de material que la banda/virola en los tres renderizadores.
 */
export function buildMetalBaseRegatonsGeometry(
  metrics: MetalBaseMetrics,
): BufferGeometry {
  const parts: BufferGeometry[] = [];

  for (let i = 0; i < 4; i++) {
    const angle = Math.PI / 4 + i * (Math.PI / 2);
    const x = metrics.footRadialMm;

    const collar = new CylinderGeometry(
      metrics.collarRadiusMm,
      metrics.collarRadiusMm,
      metrics.collarHeightMm,
      32,
    );
    collar.translate(x, metrics.footGroupY - metrics.collarHeightMm / 2, 0);

    const rings = metrics.ringYs.map((ringY) => {
      const ring = new TorusGeometry(
        metrics.ringMajorRadiusMm,
        metrics.ringTubeRadiusMm,
        10,
        32,
      );
      ring.rotateX(Math.PI / 2);
      ring.translate(x, ringY, 0);
      return ring;
    });

    const ball = new SphereGeometry(metrics.ballRadiusMm, 32, 24);
    ball.translate(x, metrics.ballCenterY, 0);

    const foot = mergeGeometries([collar, ...rings, ball], false);
    collar.dispose();
    for (const ring of rings) ring.dispose();
    ball.dispose();
    if (!foot) throw new Error('No se pudo fusionar un regatón de la base metálica');
    foot.rotateY(angle);
    parts.push(foot);
  }

  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('No se pudieron fusionar los regatones de la base metálica');
  return merged;
}
