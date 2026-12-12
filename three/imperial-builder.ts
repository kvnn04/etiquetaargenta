/* ============================================================================
 * MATE IMPERIAL — geometría y materiales del prototipo `mate_imperial.html`
 * ----------------------------------------------------------------------------
 * El Imperial deja de ser un simple torno y pasa a tener las 4 piezas del
 * prototipo, conservando TODOS los contratos del simulador:
 *   1. Cuerpo de cuero con costura vertical (doble pespunte).
 *   2. Banda metálica lisa que envuelve el hombro del cuero.
 *   3. Virola metálica con CORONA SUPERIOR PLANA (rIn → rOut): sigue siendo
 *      la única superficie de grabado y de guías (R1 geométrica).
 *   4. Interior de calabaza curvo, visible por la boca.
 *   5. Base en cruz de cuero con 4 patas, disco central y costuras de unión.
 *
 * Mapeo de medidas (decisión del titular):
 *   · D_ext manda el radio exterior de la virola (rOut = D_ext / 2).
 *   · D_int manda la boca y el interior de calabaza (rIn = D_int / 2).
 *   · La altura total de ficha no cambia: la corona queda en
 *     `totalHeightMm + sealOverlapMm` (121 mm para el Imperial de 120 mm).
 *   · Las proporciones del prototipo se escalan por separado en X/Z (radio)
 *     y en Y (altura), de modo que D_ext/D_int deforman el diseño sin pasos.
 *
 * El prototipo usa unidades arbitrarias; acá TODO se devuelve en milímetros
 * (mundo Y=0 en el piso, igual que el resto del motor de mates).
 * ============================================================================ */

import {
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  LatheGeometry,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  RepeatWrapping,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MateProduct } from '@/lib/catalog';
import type { PbrMaterialParams } from '@/lib/color';
import {
  LEATHER_BODY_LATHE_SEGMENTS,
  LEATHER_BODY_LATHE_STEPS,
} from '@/lib/leather-engraving';
import { createLeatherBodyMaterial } from './leather-body-material';
import { LATHE_SEGMENTS } from './visual-skeleton';

/* -------------------------------------------------------------------------- */
/* Unidades del prototipo                                                     */
/* -------------------------------------------------------------------------- */

const U = {
  /** Piso de la base en cruz. */
  baseBottom: -1.52,
  /** Polo inferior del cuerpo de cuero. */
  bodyBottom: -1.42,
  /** Borde superior del cuero, oculto bajo la banda metálica. */
  bodyTop: 0.76,
  /** Centro de la panza. */
  bellyCenter: -0.18,
  /** Radio máximo de la panza. */
  bellyRadius: 1.34,
  /** Radio del hombro de cuero bajo la banda. */
  shoulderRadius: 1.24,
  /** Corona superior (altura total del prototipo). */
  crownTop: 1.292,
  /** Radio exterior máximo de la virola. */
  virolaOuter: 1.295,
  /** Boca / radio interior de la virola. */
  virolaInner: 0.95,
  /** Base inferior de la virola (arranca la banda). */
  virolaBottom: 1.145,
  /** Borde superior de la banda metálica. */
  bandTop: 1.15,
  /** Punto donde la base en cruz toca la curva del cuerpo. */
  baseTopContact: -0.68,
  /** Fondo del interior de calabaza. */
  gourdBottom: -0.52,
  /** Borde superior del interior de calabaza (bajo la virola). */
  gourdTop: 1.24,
  /** Unión entre las costuras del cuerpo y las de la base. */
  baseJunction: -1.398,
  /** Grosor de cada pata de la cruz (unidades). */
  baseThickness: 0.18,
  /** Radio del disco central de la base. */
  hubRadius: 0.24,
  /** Altura del disco central. */
  hubHeight: 0.14,
  /** Largo y radio de una puntada (unidades). */
  stitchLength: 0.044,
  stitchRadius: 0.0062,
  /** Separación lateral de las costuras respecto del canto de la pata. */
  stitchSideGap: 0.011,
} as const;

/* -------------------------------------------------------------------------- */
/* Dimensiones en mm                                                          */
/* -------------------------------------------------------------------------- */

export interface ImperialDimensions {
  /** Altura de la corona (mundo Y): totalHeight + sealOverlap. */
  topY: number;
  /** Factor vertical unidades → mm. */
  scaleY: number;
  /** Factor radial unidades → mm. */
  scaleR: number;
  /** Radio de la boca (D_int / 2). */
  rIn: number;
  /** Radio exterior de la virola (D_ext / 2). */
  rOut: number;
  /** Radio del hombro de cuero (siempre por dentro de rOut). */
  rBodyTop: number;
  /** Radio máximo de la panza. */
  rBelly: number;
  bodyBottomY: number;
  bodyTopY: number;
  bandBottomY: number;
  bandTopY: number;
  virolaBottomY: number;
  baseTopContactY: number;
  gourdTopY: number;
  gourdBottomY: number;
  baseThickness: number;
  hubRadius: number;
  hubHeight: number;
}

/** Convierte una altura del prototipo (unidades) a mm de mundo. */
function unitToMmY(yUnit: number, scaleY: number): number {
  return (yUnit - U.baseBottom) * scaleY;
}

/**
 * Perfil del cuerpo del prototipo: radio (unidades) para una altura (unidades).
 * Es la MISMA curva de `getOuterBodyRadius` del HTML y la comparten el cuero,
 * la base en cruz y las costuras para que encastren sin escalones.
 */
function bodyRadiusUnit(yUnit: number): number {
  if (yUnit <= U.bodyBottom) return 0;
  if (yUnit >= U.bodyTop) return U.shoulderRadius;

  if (yUnit < U.bellyCenter) {
    const t = (yUnit - U.bodyBottom) / (U.bellyCenter - U.bodyBottom);
    const sphere = Math.sqrt(Math.max(0, 1 - (1 - t) ** 2));
    const taper = 0.88 + 0.12 * Math.sin(t * (Math.PI / 2));
    return U.bellyRadius * sphere * taper;
  }

  const t = (yUnit - U.bellyCenter) / (U.bodyTop - U.bellyCenter);
  const smoothClose = 0.5 - 0.5 * Math.cos(t * Math.PI);
  return U.bellyRadius - (U.bellyRadius - U.shoulderRadius) * smoothClose;
}

/**
 * Dimensiones del Imperial nuevas por cada par D_ext/D_int. La altura de la
 * ficha se mantiene: la corona siempre cae en `topY` y el piso en Y=0.
 */
export function imperialDimensions(
  product: MateProduct,
  intDiameterMm: number,
  extDiameterMm: number,
): ImperialDimensions {
  const topY = product.shape.totalHeightMm + product.shape.sealOverlapMm;
  const scaleY = topY / (U.crownTop - U.baseBottom);
  const scaleR = extDiameterMm / 2 / U.virolaOuter;

  const rIn = intDiameterMm / 2;
  const rOut = extDiameterMm / 2;
  /* El hombro del prototipo queda siempre dentro de la virola; el max() es una
   * guarda por si el par D_ext/D_int llega al límite de chapa mínima. */
  const rBodyTop = Math.max(rIn + 0.5, U.shoulderRadius * scaleR);

  return {
    topY,
    scaleY,
    scaleR,
    rIn,
    rOut,
    rBodyTop,
    rBelly: U.bellyRadius * scaleR,
    bodyBottomY: unitToMmY(U.bodyBottom, scaleY),
    bodyTopY: unitToMmY(U.bodyTop, scaleY),
    /* El prototipo apoya la banda casi en el borde del cuero (0.755 vs 0.76):
     * 0.8 mm de solape alcanzan para que no se vea ninguna ranura. */
    bandBottomY: unitToMmY(U.bodyTop, scaleY) - 0.8,
    bandTopY: unitToMmY(U.bandTop, scaleY),
    virolaBottomY: unitToMmY(U.virolaBottom, scaleY),
    baseTopContactY: unitToMmY(U.baseTopContact, scaleY),
    gourdTopY: unitToMmY(U.gourdTop, scaleY),
    gourdBottomY: unitToMmY(U.gourdBottom, scaleY),
    baseThickness: U.baseThickness * scaleR,
    hubRadius: U.hubRadius * scaleR,
    hubHeight: U.hubHeight * scaleY,
  };
}

/** Radio del cuerpo (mm) a una altura de mundo dada. */
export function imperialBodyRadiusAtY(dims: ImperialDimensions, yMm: number): number {
  const yUnit = yMm / dims.scaleY + U.baseBottom;
  return bodyRadiusUnit(yUnit) * dims.scaleR;
}

/** Radio máximo real del conjunto (para encuadrar cámara y ficha). */
export function imperialMaxRadiusMm(dims: ImperialDimensions): number {
  return Math.max(dims.rOut, dims.rBelly);
}

/* -------------------------------------------------------------------------- */
/* 1. Cuerpo de cuero                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Subdivisión alta del cuerpo para el displacement del grabado hundido:
 * 160 pasos verticales × 320 segmentos radiales (misma malla del prototipo).
 * Las piezas metálicas conservan `LATHE_SEGMENTS`.
 */
const BODY_LATHE_STEPS = LEATHER_BODY_LATHE_STEPS;
const BODY_LATHE_SEGMENTS = LEATHER_BODY_LATHE_SEGMENTS;

/**
 * Lathe del cuerpo forrado: arranca en el polo inferior (radio 0), recorre la
 * panza y muere en el hombro bajo la banda metálica. El borde superior queda
 * abierto a propósito: la banda lo tapa y el interior lo cierra la calabaza.
 */
export function buildImperialBodyGeometry(dims: ImperialDimensions): LatheGeometry {
  const steps = BODY_LATHE_STEPS;
  const points: Vector2[] = [new Vector2(0, dims.bodyBottomY)];

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const yUnit = U.bodyBottom + t * (U.bodyTop - U.bodyBottom);
    const y = unitToMmY(yUnit, dims.scaleY);
    const r = i === steps ? dims.rBodyTop : bodyRadiusUnit(yUnit) * dims.scaleR;
    points.push(new Vector2(Math.max(0, r), y));
  }

  return new LatheGeometry(points, BODY_LATHE_SEGMENTS, Math.PI);
}

/* -------------------------------------------------------------------------- */
/* 2. Interior de calabaza                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Superficie cóncava de calabaza curada: boca bajo la virola y descenso suave
 * hasta el fondo, sin anillos ni escalones. La malla es DoubleSide para que se
 * lea desde cualquier ángulo de órbita.
 */
export function buildImperialGourdGeometry(dims: ImperialDimensions): LatheGeometry {
  /* El labio sube hasta la altura del prototipo y se mete 0.4 mm dentro del
   * espesor de la virola: así no queda ninguna ranura visible entre la pared
   * metálica y la calabaza al mirar dentro de la boca. */
  const topR = Math.max(0.5, dims.rIn + 0.4);
  const lipBottomY = dims.virolaBottomY - 0.2;
  const points: Vector2[] = [
    new Vector2(topR, dims.gourdTopY),
    new Vector2(topR, lipBottomY),
  ];
  const steps = 48;
  const curveHeight = lipBottomY - dims.gourdBottomY;

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const angle = t * (Math.PI / 2);
    const y = dims.gourdBottomY + curveHeight * Math.cos(angle);
    const r = topR * Math.cos(angle) ** 0.62;
    points.push(new Vector2(Math.max(0, r), y));
  }

  return new LatheGeometry(points, 72, Math.PI);
}

/* -------------------------------------------------------------------------- */
/* 3. Virola metálica (corona plana de grabado)                               */
/* -------------------------------------------------------------------------- */

/**
 * Anillo metálico cerrado. La cara superior es PLANA y va de rIn a rOut en
 * `topY`: es exactamente la corona que consumen `buildVirolaTopGeometry`,
 * el grabado y las guías. El perfil exterior repite el bulbo del prototipo.
 */
export function buildImperialVirolaGeometry(dims: ImperialDimensions): LatheGeometry {
  const h = dims.topY - dims.virolaBottomY;
  /* Proporciones del prototipo (base 1.258 / máximo 1.295 = 0.9714) para que
   * el arranque de la virola quede enrasado con el borde de la banda. */
  const profile = [
    new Vector2(dims.rIn, dims.virolaBottomY),
    new Vector2(dims.rOut * 0.9714, dims.virolaBottomY),
    new Vector2(dims.rOut * 0.9846, dims.virolaBottomY + h * 0.32),
    new Vector2(dims.rOut * 0.9977, dims.virolaBottomY + h * 0.6),
    new Vector2(dims.rOut, dims.virolaBottomY + h * 0.82),
    new Vector2(dims.rOut, dims.topY),
    new Vector2(dims.rIn, dims.topY),
    new Vector2(dims.rIn, dims.virolaBottomY),
  ];
  return new LatheGeometry(profile, LATHE_SEGMENTS, Math.PI);
}

/* Radios de la cara exterior de la banda: los comparten la malla y el
 * desarrollo físico que consume el Normal Map del relieve. */
const IMPERIAL_BAND_OUTER_BOTTOM_EXTRA = 0.15;
const IMPERIAL_BAND_OUTER_TOP_FACTOR = 0.97;

/**
 * Banda metálica lisa entre la virola y el cuero. Es un anillo macizo que se
 * superpone al hombro del cuerpo: no hay ranura visible entre metal y cuero.
 */
export function buildImperialBandGeometry(dims: ImperialDimensions): LatheGeometry {
  /* Espesor de pared y radios del prototipo: 1.18→1.241 abajo, 1.20→1.256
   * arriba. El borde inferior queda enrasado con el hombro del cuero. */
  const innerBottom = dims.rBodyTop - 2.8;
  const outerBottom = dims.rBodyTop + IMPERIAL_BAND_OUTER_BOTTOM_EXTRA;
  const innerTop = dims.rOut * 0.9266;
  const outerTop = dims.rOut * IMPERIAL_BAND_OUTER_TOP_FACTOR;
  const profile = [
    new Vector2(innerBottom, dims.bandBottomY),
    new Vector2(outerBottom, dims.bandBottomY),
    new Vector2(outerTop, dims.bandTopY),
    new Vector2(innerTop, dims.bandTopY),
    new Vector2(innerBottom, dims.bandBottomY),
  ];
  return new LatheGeometry(profile, LATHE_SEGMENTS, Math.PI);
}

/** Medidas reales de la cara exterior de la banda (desarrollo del relieve). */
export interface ImperialBandMetrics {
  /** Perímetro medio de la cara exterior, en mm. */
  circumferenceMm: number;
  /** Alto sobre la generatriz exterior (incluye la inclinación del cono), mm. */
  slantMm: number;
}

/**
 * Desarrollo de la cara exterior de la banda: el Normal Map del relieve usa
 * estas medidas para que el bisel tenga una pendiente física y no dependa de
 * la resolución de la textura.
 */
export function imperialBandMetrics(dims: ImperialDimensions): ImperialBandMetrics {
  const outerBottom = dims.rBodyTop + IMPERIAL_BAND_OUTER_BOTTOM_EXTRA;
  const outerTop = dims.rOut * IMPERIAL_BAND_OUTER_TOP_FACTOR;
  return {
    circumferenceMm: 2 * Math.PI * ((outerBottom + outerTop) / 2),
    slantMm: Math.hypot(
      outerTop - outerBottom,
      dims.bandTopY - dims.bandBottomY,
    ),
  };
}

/* -------------------------------------------------------------------------- */
/* 4. Base en cruz                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Una pata de la cruz: se extruye el perfil radial (X = radio, Y = altura) y
 * se repite a 45°, 135°, 225° y 315°. La cara interior sigue la curva exacta
 * del cuerpo (con 0.5 mm de luz) para que la unión no tenga escalón.
 */
export function buildImperialBaseGeometry(dims: ImperialDimensions): BufferGeometry {
  const bevelSize = Math.min(0.6, dims.baseThickness * 0.07);
  const bevelThickness = Math.min(0.7, dims.baseThickness * 0.08);
  const floorY = bevelSize; // el bisel baja hasta Y=0 (piso)
  const rOuter = Math.max(0.1, imperialBodyRadiusAtY(dims, dims.baseTopContactY));
  const shape = new Shape();

  shape.moveTo(0, floorY);
  shape.lineTo(rOuter, floorY);
  shape.lineTo(rOuter, dims.baseTopContactY);

  /* Cara interior: acompaña la panza desde el contacto hasta el polo inferior. */
  const curveSteps = 36;
  for (let i = 1; i <= curveSteps; i++) {
    const t = i / curveSteps;
    const y = dims.baseTopContactY + t * (dims.bodyBottomY - dims.baseTopContactY);
    const rBody = Math.max(0.02, imperialBodyRadiusAtY(dims, y) - 0.5);
    shape.lineTo(rBody, y);
  }
  shape.lineTo(0, floorY);

  const depth = Math.max(0.2, dims.baseThickness - 2 * bevelThickness);
  const geometry = new ExtrudeGeometry(shape, {
    steps: 1,
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 2,
  });
  // Centrar el espesor total (depth + 2·bevel) alrededor de Z=0.
  geometry.translate(0, 0, -depth / 2);
  // Normales suaves uniformes: el cuero no muestra aristas de extrusión.
  geometry.deleteAttribute('normal');
  geometry.computeVertexNormals();

  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const clone = geometry.clone();
    clone.applyMatrix4(new Matrix4().makeRotationY(Math.PI / 4 + i * (Math.PI / 2)));
    parts.push(clone);
  }
  geometry.dispose();

  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('No se pudo fusionar la base Imperial');
  return merged;
}

/** Disco central de cuero donde convergen las 4 patas. */
export function buildImperialHubGeometry(dims: ImperialDimensions): CylinderGeometry {
  const geometry = new CylinderGeometry(
    dims.hubRadius,
    dims.hubRadius,
    dims.hubHeight,
    40,
  );
  geometry.translate(0, dims.hubHeight / 2, 0);
  return geometry;
}

/* -------------------------------------------------------------------------- */
/* 4b. Variante «base metálica con redonditos»                                */
/* -------------------------------------------------------------------------- */
/*
 * Coordenadas del prototipo, relativas a yBottom (borde inferior de la base
 * en cruz, Y=0 en el mundo):
 *   · fleje: alto 0.105, centrado en yBottom + 0.105/2 − 0.004;
 *   · regatón: grupo en yBottom − 0.004; collarín de alto 0.068 / radio 0.072
 *     desde el grupo hacia abajo; aros en −0.016 y −0.048; bolita de radio
 *     0.092 centrada en −0.068 − 0.092·0.62.
 * El producto completo se eleva `productLiftMm` para que las bolitas apoyen
 * en Y=0 (ver `three/framing.ts`); el Imperial original no usa nada de esto.
 */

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

export interface ImperialBaseMetalMetrics {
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
  /** Elevación del producto para que la bolita más baja apoye en Y=0. */
  productLiftMm: number;
}

/**
 * Métricas de la base metálica en mm de mundo. Todas las alturas usan
 * `scaleR` (igual que `baseThickness`) para que collarines, aros y bolitas
 * sean esferas/cilindros perfectos aunque `scaleY` difiera de `scaleR`.
 */
export function imperialBaseMetalMetrics(
  dims: ImperialDimensions,
): ImperialBaseMetalMetrics {
  const scale = dims.scaleR;
  const yBottomMm = 0;
  const legRadiusMm = Math.max(
    0.1,
    imperialBodyRadiusAtY(dims, dims.baseTopContactY),
  );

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
    legHalfThicknessMm: dims.baseThickness / 2,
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
    productLiftMm: Math.max(0, -ballBottomY),
  };
}

/** Añade a `points` un arco de circunferencia, sin incluir el punto inicial. */
function pushImperialMetalArc(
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
function imperialMetalURibbonShape(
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
  pushImperialMetalArc(
    points,
    outerX - outerRadius,
    -outerZ + outerRadius,
    outerRadius,
    -Math.PI / 2,
    0,
    4,
  );
  points.push(new Vector2(outerX, outerZ - outerRadius));
  pushImperialMetalArc(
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
  pushImperialMetalArc(
    points,
    innerX - innerRadius,
    innerZ - innerRadius,
    innerRadius,
    Math.PI / 2,
    0,
    4,
  );
  points.push(new Vector2(innerX, -innerZ + innerRadius));
  pushImperialMetalArc(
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

function extrudeImperialMetalRibbon(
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

function rotateImperialMetalArm(
  geometry: BufferGeometry,
  angleRad: number,
): BufferGeometry {
  const clone = geometry.clone();
  clone.rotateY(angleRad);
  return clone;
}

/**
 * Fleje cincelado: cuatro bandas en U de 0.105 u de alto, una por pata, con un
 * cordón central en relieve. Cada U abraza los laterales y la punta de su pata
 * y queda abierta hacia el centro: los huecos entre los brazos de la cruz se
 * mantienen libres, sin ninguna tapa triangular entre patas. El facetado del
 * bevel (normales planas) da el aspecto de metal trabajado sin otro material.
 */
export function buildImperialBaseTrimGeometry(
  dims: ImperialDimensions,
): BufferGeometry {
  const metrics = imperialBaseMetalMetrics(dims);
  /* Luz mínima para que el metal no comparta plano con el cuero; el bisel de
   * la extrusión termina de cerrar cualquier ranura. */
  const clearance = Math.max(0.18, BASE_METAL_U.trimClearance * dims.scaleR);

  const mainShape = imperialMetalURibbonShape(
    metrics.legRadiusMm + clearance,
    metrics.legHalfThicknessMm + clearance,
    metrics.trimThicknessMm,
    dims.scaleR,
  );
  const main = extrudeImperialMetalRibbon(
    mainShape,
    metrics.trimHeightMm,
    metrics.trimCenterY,
  );

  /* Cordón que sobresale del cuerpo del fleje: lee como moldura cincelada. */
  const beadInset = metrics.trimThicknessMm * BASE_METAL_U.trimBeadInset;
  const beadShape = imperialMetalURibbonShape(
    metrics.legRadiusMm + clearance + beadInset,
    metrics.legHalfThicknessMm + clearance + beadInset,
    metrics.trimBeadThicknessMm,
    dims.scaleR,
  );
  const bead = extrudeImperialMetalRibbon(
    beadShape,
    metrics.trimBeadHeightMm,
    metrics.trimCenterY,
  );

  const arm = mergeGeometries([main, bead], false);
  main.dispose();
  bead.dispose();
  if (!arm) throw new Error('No se pudo fusionar el fleje Imperial');

  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    parts.push(rotateImperialMetalArm(arm, Math.PI / 4 + i * (Math.PI / 2)));
  }
  arm.dispose();

  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('No se pudo fusionar la base metálica Imperial');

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
export function buildImperialBasePlateGeometry(
  dims: ImperialDimensions,
): BufferGeometry {
  const metrics = imperialBaseMetalMetrics(dims);
  const overhang = Math.max(0.12, BASE_METAL_U.plateOverhang * dims.scaleR);
  const length = metrics.legRadiusMm + overhang;
  const halfWidth = metrics.legHalfThicknessMm + overhang;
  const cornerRadius = Math.min(halfWidth * 0.8, 0.05 * dims.scaleR);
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

  const arm = extrudeImperialMetalRibbon(
    shape,
    metrics.plateThicknessMm,
    (metrics.plateTopY + metrics.plateBottomY) / 2,
  );
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    parts.push(rotateImperialMetalArm(arm, Math.PI / 4 + i * (Math.PI / 2)));
  }
  arm.dispose();

  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('No se pudo fusionar la tapa Imperial');
  merged.deleteAttribute('normal');
  merged.computeVertexNormals();
  return merged;
}

/**
 * Regatones de las 4 puntas: collarín cilíndrico, dos aros toroidales y una
 * bolita de apoyo. Todo cuelga por debajo de yBottom y usa la MISMA instancia
 * de material que la virola en los tres renderizadores.
 */
export function buildImperialBaseRegatonsGeometry(
  dims: ImperialDimensions,
): BufferGeometry {
  const metrics = imperialBaseMetalMetrics(dims);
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
    if (!foot) throw new Error('No se pudo fusionar un regatón Imperial');
    foot.rotateY(angle);
    parts.push(foot);
  }

  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('No se pudo fusionar los regatones Imperial');
  return merged;
}

/* -------------------------------------------------------------------------- */
/* 5. Costuras                                                                */
/* -------------------------------------------------------------------------- */

/** Cilindro corto orientado según la tangente de la puntada. */
function stitchPart(position: Vector3, tangent: Vector3, length: number, radius: number): BufferGeometry {
  const geometry = new CylinderGeometry(radius, radius, length, 6);
  const up = new Vector3(0, 1, 0);
  const quaternion = new Quaternion().setFromUnitVectors(up, tangent.clone().normalize());
  geometry.applyQuaternion(quaternion);
  geometry.translate(position.x, position.y, position.z);
  return geometry;
}

/**
 * Todas las puntadas del Imperial en UNA sola malla (1 draw call):
 *  · doble pespunte vertical del cuerpo, alineado con la pata de 45°;
 *  · costuras diagonales de unión entre cada pata y la panza;
 *  · arco de costura en la unión de cada pata con el disco central.
 */
export function buildImperialStitchesGeometry(dims: ImperialDimensions): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const length = U.stitchLength * dims.scaleR;
  const radius = U.stitchRadius * dims.scaleR;
  const sideGap = U.stitchSideGap * dims.scaleR;
  const halfThick = dims.baseThickness / 2 + sideGap;
  const legAngle = Math.PI / 4;
  const cosA = Math.cos(legAngle);
  const sinA = Math.sin(legAngle);
  const yJunction = unitToMmY(U.baseJunction, dims.scaleY);

  /* --- Cuerpo: dos líneas verticales que empalman con la pata de 45°. --- */
  const yStart = dims.bandBottomY - 1;
  const yEnd = dims.baseTopContactY;
  const bodyStitches = 36;
  for (const sideSign of [-1, 1]) {
    const zOffset = sideSign * halfThick;
    for (let s = 0; s < bodyStitches; s++) {
      const t = (s + 0.5) / bodyStitches;
      const y = yStart + t * (yEnd - yStart);
      const dy = 0.01 * dims.scaleY;
      const rSurface = imperialBodyRadiusAtY(dims, y) + 0.0035 * dims.scaleR;
      const rNext = imperialBodyRadiusAtY(dims, y - dy) + 0.0035 * dims.scaleR;
      const xLocal = Math.sqrt(Math.max(0.01, rSurface * rSurface - zOffset * zOffset));
      const xNext = Math.sqrt(Math.max(0.01, rNext * rNext - zOffset * zOffset));
      const pos = new Vector3(
        xLocal * cosA + zOffset * sinA,
        y,
        -xLocal * sinA + zOffset * cosA,
      );
      const posNext = new Vector3(
        xNext * cosA + zOffset * sinA,
        y - dy,
        -xNext * sinA + zOffset * cosA,
      );
      const tangent = posNext.clone().sub(pos).normalize();
      const sideVec = new Vector3(sinA, 0, cosA);
      tangent.addScaledVector(sideVec, sideSign * 0.28).normalize();
      parts.push(stitchPart(pos, tangent, length, radius));
    }
  }

  /* --- Base: costuras de unión y arcos del disco central. --- */
  const unionStitches = 24;
  const cornerStitches = 5;
  const hubRadius = dims.hubRadius;
  const thetaStart = Math.asin(Math.min(1, halfThick / hubRadius));
  const thetaEnd = Math.PI / 2 - thetaStart;

  for (let leg = 0; leg < 4; leg++) {
    const angle = legAngle + leg * (Math.PI / 2);
    const rotation = new Matrix4().makeRotationY(angle);

    for (let s = 0; s < unionStitches; s++) {
      const t = (s + 0.5) / unionStitches;
      const y = dims.baseTopContactY + t * (yJunction - dims.baseTopContactY);
      const dy = 0.012 * dims.scaleY;
      const r = imperialBodyRadiusAtY(dims, y) + 0.004 * dims.scaleR;
      const rNext = imperialBodyRadiusAtY(dims, y - dy) + 0.004 * dims.scaleR;

      for (const sideSign of [-1, 1]) {
        const zOffset = sideSign * halfThick;
        const p1 = new Vector3(r, y, zOffset);
        const p2 = new Vector3(rNext, y - dy, zOffset);
        const tangent = p2.clone().sub(p1).normalize();
        tangent.z += sideSign * 0.35;
        tangent.normalize();
        p1.applyMatrix4(rotation);
        tangent.applyMatrix4(rotation);
        parts.push(stitchPart(p1, tangent, length, radius));
      }
    }

    for (let s = 0; s < cornerStitches; s++) {
      const u = (s + 0.5) / cornerStitches;
      const theta = thetaStart + u * (thetaEnd - thetaStart);
      const rArc = hubRadius + 0.25;
      const p = new Vector3(
        rArc * Math.cos(theta),
        yJunction,
        rArc * Math.sin(theta),
      );
      const tangent = new Vector3(-Math.sin(theta), 0, Math.cos(theta));
      p.applyMatrix4(rotation);
      tangent.applyMatrix4(rotation);
      parts.push(stitchPart(p, tangent, length, radius));
    }
  }

  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('No se pudo fusionar las costuras Imperial');
  return merged;
}

/* -------------------------------------------------------------------------- */
/* Set completo (editor, visor y ficha comparten EXACTAMENTE estas mallas)    */
/* -------------------------------------------------------------------------- */

export interface ImperialGeometrySet {
  dims: ImperialDimensions;
  body: LatheGeometry;
  gourd: LatheGeometry;
  virola: LatheGeometry;
  band: LatheGeometry;
  base: BufferGeometry;
  hub: CylinderGeometry;
  stitches: BufferGeometry;
}

export function buildImperialGeometries(
  product: MateProduct,
  intDiameterMm: number,
  extDiameterMm: number,
): ImperialGeometrySet {
  const dims = imperialDimensions(product, intDiameterMm, extDiameterMm);
  return {
    dims,
    body: buildImperialBodyGeometry(dims),
    gourd: buildImperialGourdGeometry(dims),
    virola: buildImperialVirolaGeometry(dims),
    band: buildImperialBandGeometry(dims),
    base: buildImperialBaseGeometry(dims),
    hub: buildImperialHubGeometry(dims),
    stitches: buildImperialStitchesGeometry(dims),
  };
}

/* -------------------------------------------------------------------------- */
/* Materiales                                                                 */
/* -------------------------------------------------------------------------- */

let gourdTextureCache: Texture | null = null;

/**
 * Interior de calabaza curada: degradé marrón + vetas verticales orgánicas.
 * El material lo usa como `map`; el color base queda blanco para no apagarlo.
 */
export function imperialGourdTexture(): Texture | null {
  if (typeof document === 'undefined') return null;
  if (gourdTextureCache) return gourdTextureCache;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#A06A42');
  grad.addColorStop(0.5, '#7C4C2D');
  grad.addColorStop(1, '#5A341C');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 450; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const w = 1 + Math.random() * 2;
    const h = 8 + Math.random() * 24;
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(55, 28, 12, 0.14)' : 'rgba(180, 125, 80, 0.10)';
    ctx.fillRect(x, y, w, h);
  }

  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  gourdTextureCache = texture;
  return texture;
}

/** Material de cuero: mismo pipeline compartido que el Torpedo. */
export function createImperialLeatherMaterial(pbr: PbrMaterialParams): MeshStandardMaterial {
  return createLeatherBodyMaterial(pbr);
}

/** Material del interior de calabaza (no depende del color del cuerpo). */
export function createImperialGourdMaterial(): MeshStandardMaterial {
  return new MeshStandardMaterial({
    map: imperialGourdTexture() ?? undefined,
    /* Mismo tinte del prototipo: sin él la calabaza se lava con la luz del
     * estudio y parece una tapa clara en vez del interior de la boca. */
    color: new Color('#764628'),
    roughness: 0.85,
    metalness: 0.02,
    side: DoubleSide,
  });
}

/** Hilo encerado crudo/tostado de las costuras. */
export function createImperialStitchMaterial(): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: new Color('#D6C7B2'),
    roughness: 0.65,
    metalness: 0.04,
  });
}

/** Metal de virola + banda: mismo PBR de la virola en las dos piezas. */
export function createImperialMetalMaterial(pbr: PbrMaterialParams): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: new Color(pbr.color),
    metalness: pbr.metalness,
    roughness: pbr.roughness,
    side: DoubleSide,
  });
}
