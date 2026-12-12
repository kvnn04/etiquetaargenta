/* ============================================================================
 * CATÁLOGO DE PRODUCTOS — familias + productos
 * ----------------------------------------------------------------------------
 * El catálogo deja de ser una lista plana de mates: cada entrada declara su
 * FAMILIA y su CATEGORÍA. Los mates conservan exactamente el contrato histórico
 * (perfil de torno, anclaje a D_int, virola y grabado en corona). El termo
 * suma su propia geometría procedural y su zona de grabado lateral.
 *
 * Coordenadas de los mates (sin cambios):
 *   x = radio relativo a la boca (x=1.00 ⇒ R_boca = D_int/2)
 *   y = altura absoluta en mm desde la costura de la boca (0) a la base.
 *
 * Coordenadas del termo/botella: mm absolutos desde la base apoyada en Y=0. Los
 * perfiles se derivan de `3d_termo_matero_media_manija.html`,
 * `termo_system_1L_3d.html` y `3d_botella_bowling.html` con escala 36 mm/unidad;
 * la Deportiva usa 49.08 mm/unidad y el mate cónico 33.33 mm/unidad (90 mm de
 * alto total, como su prototipo `mate_acero_inoxidable_3d.html`).
 * ============================================================================ */

import { mateBoxDetailScale, mateBoxLayout, mateBoxVisualTopMm } from '@/lib/matebox';

export const CATALOG_VERSION = 16;

export type ProductFamily = 'mate' | 'thermo' | 'box' | 'board' | 'matebox';

export type ProductCategoryId =
  | 'mates'
  | 'termos'
  | 'vasos'
  | 'botellas'
  | 'tablas'
  | 'cajas';

export interface ProductCategory {
  id: ProductCategoryId;
  label: string;
  description: string;
}

/** Orden de presentación del catálogo. Las categorías vacías no se muestran. */
export const PRODUCT_CATEGORIES: readonly ProductCategory[] = [
  { id: 'mates', label: 'Mates', description: 'Camionero, Imperial y mates térmicos' },
  { id: 'termos', label: 'Termos', description: 'Acero, manija lateral y grabado' },
  { id: 'vasos', label: 'Vasos térmicos', description: 'Quencher y vasos con manija' },
  { id: 'botellas', label: 'Botellas', description: 'Bowling y Deportiva' },
  { id: 'tablas', label: 'Tablas de asado', description: 'Madera maciza con grabado láser' },
  { id: 'cajas', label: 'Cajas de presentación', description: 'Caja matera con tapa estampada' },
];

/** Ids del catálogo (cualquier string nuevo que se agregue al registro). */
export type MateModelId = string;

export interface MateShapePoint {
  /** Radio relativo a la boca: 1.00 = R_boca = D_int / 2. */
  x: number;
  /** Altura en mm desde la costura de la boca (0) hacia la base. */
  y: number;
}

export interface MateShape {
  totalHeightMm: number;
  /** 'intDiameter': la boca escala con D_int vigente. */
  anchor: 'intDiameter';
  /** mm del cuerpo ocultos bajo la virola para que nunca se vea una ranura. */
  sealOverlapMm: number;
  points: MateShapePoint[];
}

/**
 * Producto de medidas FIJAS (Mate Torpedo): ignora los sliders globales de
 * diámetro y se construye con las dimensiones del prototipo. `engraving…` fija
 * los radios del cono de la BANDA metálica cónica que recibe el grabado
 * principal como tira envolvente (radio del cono arriba y de la brida abajo).
 */
export interface MateFixedSpec {
  extDiameterMm: number;
  intDiameterMm: number;
  totalHeightMm: number;
  engravingInnerDiameterMm: number;
  engravingOuterDiameterMm: number;
  dimensionsLabel: string;
}

/** Variante de geometría procedural del termo/botella/mate térmico. */
export type ThermoGeometry =
  | 'media-manija'
  | 'system'
  | 'bowling'
  | 'sport'
  | 'recto'
  | 'clasico'
  | 'quencher';

/** Las botellas comparten el frente fijo y la ausencia de manija lateral. */
export function isBottleGeometry(geometry: ThermoGeometry): boolean {
  return geometry === 'bowling' || geometry === 'sport';
}

/**
 * Mates térmicos de acero inoxidable: cuerpo pintado, boca de acero y grabado
 * frontal. `recto` es el de pared cilíndrica; `clasico`, el cónico con virola.
 */
export function isMateThermoGeometry(geometry: ThermoGeometry): boolean {
  return geometry === 'recto' || geometry === 'clasico';
}

/**
 * Vaso térmico Quencher: cuerpo cilíndrico alto sobre una base cónica, manija
 * lateral y tapa acrílica. A diferencia de los termos, la manija es una sola
 * pieza y el arco libre de grabado es casi toda la vuelta (324°).
 */
export function isQuencherGeometry(geometry: ThermoGeometry): boolean {
  return geometry === 'quencher';
}

/**
 * Productos sin manija lateral cuyo grabado vive en un frente fijo (no dan la
 * vuelta al cuerpo): botellas y mates térmicos.
 */
export function hasFixedFrontGeometry(geometry: ThermoGeometry): boolean {
  return isBottleGeometry(geometry) || isMateThermoGeometry(geometry);
}

/** Contrato geométrico del termo/botella, en mm desde la base apoyada en Y=0. */
export interface ThermoSpec {
  /** Variante de perfil/manija que construye `three/thermo-builder`. */
  geometry: ThermoGeometry;
  /** Radio del cuerpo pintado. */
  radiusMm: number;
  /** Radio del cuello (botellas: alimenta hombro, aro y tapa). */
  neckRadiusMm: number;
  /** Altura total (base inferior → centro del domo de la tapa). */
  totalHeightMm: number;
  /** Zócalo de acero: base apoyada y unión con el cuerpo. */
  baseBottomMm: number;
  baseTopMm: number;
  /** Cuerpo pintado (cilindro recto o perfil cónico). */
  bodyBottomMm: number;
  bodyTopMm: number;
  shoulderTopMm: number;
  /** Collarín negro (termos), aro de silicona (Bowling) o cuello de acero (Deportiva). */
  collarBottomMm: number;
  collarTopMm: number;
  /** Tapa-vaso de acero. */
  lidBottomMm: number;
  lidTopMm: number;
  /** Zona vertical útil del grabado lateral. */
  engraveMinYMm: number;
  engraveMaxYMm: number;
  /** Ángulo del centro de la media manija (-π/2 = -X). */
  handleAngleRad: number;
  /** Arco bloqueado por la manija (~37°). En botellas/mates: el dorso. */
  handleBlockedArcRad: number;
  /** Radio nominal de la malla de grabado (cuerpo + ε; en el cónico, el centro). */
  engraveRadiusMm: number;
  /** Escala de grabado por defecto y rango del control. */
  defaultScalePct: number;
  minScalePct: number;
  maxScalePct: number;
  /** Capacidad comercial impresa en la ficha y el visor. */
  capacityLabel: string;
  /**
   * Radio máximo del conjunto para el encuadre (manija incluida). Si falta,
   * `thermoFramingMm` usa el radio del cuerpo o la media manija genérica.
   */
  maxRadiusMm?: number;
  /**
   * Altura visual máxima para el encuadre (sorbete incluido). Si falta, el
   * encuadre usa `totalHeightMm`.
   */
  visualTopMm?: number;
}

/**
 * Contrato geométrico de la caja de presentación, en mm desde la base apoyada
 * en Y=0. La tapa es fija y cerrada; el estampado vive en su cara superior.
 */
export interface BoxSpec {
  /** Cuerpo de la caja (sin tapa). */
  widthMm: number;
  depthMm: number;
  heightMm: number;
  /** Espesor de pared del cuerpo. */
  wallMm: number;
  /** Tapa: vuela 2 mm por lado sobre el cuerpo. */
  lidWidthMm: number;
  lidDepthMm: number;
  lidHeightMm: number;
  /** Espesor de la cara superior de la tapa (faldón = lidHeight - lidWall). */
  lidWallMm: number;
  /** Altura de la cara superior de la tapa (base Y=0). */
  lidTopYMm: number;
  /** Área imprimible: cara superior completa de la tapa. */
  printWidthMm: number;
  printHeightMm: number;
  defaultScalePct: number;
  minScalePct: number;
  maxScalePct: number;
  /** Medidas comerciales impresas en ficha y visor. */
  dimensionsLabel: string;
}

/**
 * Contrato geométrico de la tabla de asado, en mm. La tabla es una pieza
 * PLANAR: el grabado vive en la cara superior del área interior y la canaleta
 * perimetral antiderrame separa esa área del borde exterior.
 */
export interface BoardSpec {
  /** Medidas exteriores de la tabla. */
  widthMm: number;
  depthMm: number;
  thicknessMm: number;
  /** Borde exterior antes de la canaleta. */
  outerRimMm: number;
  /** Ancho de la canaleta antiderrame. */
  grooveWidthMm: number;
  /** Profundidad tallada de la canaleta. */
  grooveDepthMm: number;
  /** Radio de las esquinas exteriores. */
  cornerRadiusMm: number;
  /** Área interior útil (entre canaletas), donde se graba. */
  innerWidthMm: number;
  innerDepthMm: number;
  innerCornerRadiusMm: number;
  /** Margen de seguridad por lado sobre el área interior (2.5 %). */
  printMarginPct: number;
  defaultScalePct: number;
  minScalePct: number;
  maxScalePct: number;
  /** Medidas comerciales impresas en ficha y visor. */
  dimensionsLabel: string;
}

/**
 * Contrato geométrico de la Caja Bolsa Mate, en mm desde la base apoyada en
 * Y=0. El diseño vive ÚNICAMENTE en la cara frontal (printWidthMm ×
 * printHeightMm, con un margen uniforme de printMarginMm por lado).
 */
export interface MateBoxSpec {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  /** Área imprimible de la cara frontal (sin el margen de seguridad). */
  printWidthMm: number;
  printHeightMm: number;
  /** Margen uniforme del área útil: (widthMm − printWidthMm) / 2. */
  printMarginMm: number;
  defaultScalePct: number;
  minScalePct: number;
  maxScalePct: number;
  dimensionsLabel: string;
}

export interface CatalogProductBase {
  id: MateModelId;
  label: string;
  description: string;
  /** Productos futuros tras el paywall; los vigentes son FREE. */
  pro: boolean;
  family: ProductFamily;
  category: ProductCategoryId;
}

export interface MateProduct extends CatalogProductBase {
  family: 'mate';
  category: 'mates';
  shape: MateShape;
  /** Presente ⇒ el producto NO escala con D_ext/D_int (medidas del prototipo). */
  fixed?: MateFixedSpec;
}

export interface ThermoProduct extends CatalogProductBase {
  family: 'thermo';
  category: 'termos' | 'botellas' | 'mates' | 'vasos';
  thermo: ThermoSpec;
}

export interface BoxProduct extends CatalogProductBase {
  family: 'box';
  category: 'cajas';
  box: BoxSpec;
}

export interface BoardProduct extends CatalogProductBase {
  family: 'board';
  category: 'tablas';
  board: BoardSpec;
}

export interface MateBoxProduct extends CatalogProductBase {
  family: 'matebox';
  category: 'cajas';
  matebox: MateBoxSpec;
}

export type CatalogProduct =
  | MateProduct
  | ThermoProduct
  | BoxProduct
  | BoardProduct
  | MateBoxProduct;

export interface MateCatalog {
  catalogVersion: number;
  products: CatalogProduct[];
}

/* -------------------------------------------------------------------------- */
/* Perfiles existentes (sin cambios)                                          */
/* -------------------------------------------------------------------------- */

const CAMIONERO_SHAPE: MateShape = {
  totalHeightMm: 132,
  anchor: 'intDiameter',
  sealOverlapMm: 1.0,
  points: [
    { x: 1.0, y: 0 },
    { x: 1.05, y: 2 },
    { x: 1.12, y: 5 },
    { x: 1.165, y: 9 },
    { x: 1.18, y: 13 },
    { x: 1.18, y: 22 },
    { x: 1.19, y: 28 },
    { x: 1.205, y: 35 },
    { x: 1.222, y: 42 },
    { x: 1.24, y: 48 },
    { x: 1.258, y: 55 },
    { x: 1.266, y: 62 },
    { x: 1.268, y: 68 },
    { x: 1.262, y: 74 },
    { x: 1.25, y: 80 },
    { x: 1.226, y: 87 },
    { x: 1.19, y: 93 },
    { x: 1.13, y: 99 },
    { x: 1.05, y: 105 },
    { x: 1.005, y: 109 },
    { x: 0.965, y: 113 },
    { x: 0.97, y: 118 },
    { x: 0.99, y: 123 },
    { x: 1.0, y: 126 },
    { x: 0.997, y: 129 },
    { x: 0.99, y: 130.8 },
    { x: 0.97, y: 131.7 },
    { x: 0.97, y: 132 },
    { x: 0.0, y: 132 },
  ],
};

const IMPERIAL_SHAPE: MateShape = {
  totalHeightMm: 120,
  anchor: 'intDiameter',
  sealOverlapMm: 1.0,
  points: [
    { x: 1.0, y: 0 },
    { x: 1.05, y: 2 },
    { x: 1.1, y: 5 },
    { x: 1.13, y: 9 },
    { x: 1.15, y: 13 },
    { x: 1.17, y: 18 },
    { x: 1.2, y: 24 },
    { x: 1.232, y: 33 },
    { x: 1.258, y: 44 },
    { x: 1.274, y: 54 },
    { x: 1.285, y: 62 },
    { x: 1.282, y: 70 },
    { x: 1.265, y: 78 },
    { x: 1.238, y: 86 },
    { x: 1.2, y: 94 },
    { x: 1.16, y: 100 },
    { x: 1.125, y: 105 },
    { x: 1.105, y: 109 },
    { x: 1.105, y: 113 },
    { x: 1.1, y: 115 },
    { x: 1.08, y: 117 },
    { x: 1.04, y: 118.4 },
    { x: 0.99, y: 119.3 },
    { x: 0.98, y: 120 },
    { x: 0.0, y: 120 },
  ],
};

/* -------------------------------------------------------------------------- */
/* Termo Matero Media Manija                                                 */
/* -------------------------------------------------------------------------- */

/** Escala del prototipo HTML: 1 unidad = 36 mm. */
export const THERMO_MM_PER_UNIT = 36;

const THERMO_UNIT = {
  radius: 1.12,
  baseBottom: -3.38,
  baseTop: -2.91,
  bodyBottom: -2.84,
  bodyTop: 1.72,
  shoulderTop: 1.96,
  collarBottom: 1.95,
  collarTop: 2.37,
  lidBottom: 2.36,
  lidTop: 3.59,
  marginY: 0.14,
  handleAngle: -Math.PI / 2,
  handleBlockedArc: 0.64,
  engraveRadius: 1.1225,
} as const;

const THERMO_ENGRAVE_MIN_U = THERMO_UNIT.bodyBottom + THERMO_UNIT.marginY;
const THERMO_ENGRAVE_MAX_U = THERMO_UNIT.bodyTop - THERMO_UNIT.marginY;

const THERMO_SPEC: ThermoSpec = {
  geometry: 'media-manija',
  radiusMm: THERMO_UNIT.radius * THERMO_MM_PER_UNIT,
  neckRadiusMm: (THERMO_UNIT.radius - 0.035) * THERMO_MM_PER_UNIT,
  totalHeightMm: (THERMO_UNIT.lidTop - THERMO_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  baseBottomMm: 0,
  baseTopMm: (THERMO_UNIT.baseTop - THERMO_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  bodyBottomMm: (THERMO_UNIT.bodyBottom - THERMO_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  bodyTopMm: (THERMO_UNIT.bodyTop - THERMO_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  shoulderTopMm: (THERMO_UNIT.shoulderTop - THERMO_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  collarBottomMm: (THERMO_UNIT.collarBottom - THERMO_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  collarTopMm: (THERMO_UNIT.collarTop - THERMO_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  lidBottomMm: (THERMO_UNIT.lidBottom - THERMO_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  lidTopMm: (THERMO_UNIT.lidTop - THERMO_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  engraveMinYMm: (THERMO_ENGRAVE_MIN_U - THERMO_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  engraveMaxYMm: (THERMO_ENGRAVE_MAX_U - THERMO_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  handleAngleRad: THERMO_UNIT.handleAngle,
  handleBlockedArcRad: THERMO_UNIT.handleBlockedArc,
  engraveRadiusMm: THERMO_UNIT.engraveRadius * THERMO_MM_PER_UNIT,
  defaultScalePct: 45,
  minScalePct: 10,
  maxScalePct: 100,
  capacityLabel: '1.0 L',
};

/* -------------------------------------------------------------------------- */
/* Termo Matero System                                                       */
/* -------------------------------------------------------------------------- */

/** Misma escala del prototipo `termo_system_1L_3d.html`: 1 unidad = 36 mm. */
const THERMO_SYSTEM_UNIT = {
  radius: 1.18,
  baseBottom: -3.38,
  baseTop: -2.95,
  bodyBottom: -2.86,
  bodyTop: 1.56,
  shoulderTop: 1.92,
  lidBottom: 1.9,
  lidTop: 3.92,
  marginY: 0.14,
  handleAngle: Math.PI / 2,
  handleBlockedArc: 0.72,
  engraveRadius: 1.1825,
} as const;

const THERMO_SYSTEM_ENGRAVE_MIN_U = THERMO_SYSTEM_UNIT.bodyBottom + THERMO_SYSTEM_UNIT.marginY;
const THERMO_SYSTEM_ENGRAVE_MAX_U = THERMO_SYSTEM_UNIT.bodyTop - THERMO_SYSTEM_UNIT.marginY;

const THERMO_SYSTEM_SPEC: ThermoSpec = {
  geometry: 'system',
  radiusMm: THERMO_SYSTEM_UNIT.radius * THERMO_MM_PER_UNIT,
  neckRadiusMm: (THERMO_SYSTEM_UNIT.radius - 0.19) * THERMO_MM_PER_UNIT,
  totalHeightMm: (THERMO_SYSTEM_UNIT.lidTop - THERMO_SYSTEM_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  baseBottomMm: 0,
  baseTopMm: (THERMO_SYSTEM_UNIT.baseTop - THERMO_SYSTEM_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  bodyBottomMm:
    (THERMO_SYSTEM_UNIT.bodyBottom - THERMO_SYSTEM_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  bodyTopMm: (THERMO_SYSTEM_UNIT.bodyTop - THERMO_SYSTEM_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  shoulderTopMm:
    (THERMO_SYSTEM_UNIT.shoulderTop - THERMO_SYSTEM_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  // El System no tiene collarín negro: la tapa-vaso apoya directo en el hombro.
  collarBottomMm:
    (THERMO_SYSTEM_UNIT.lidBottom - THERMO_SYSTEM_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  collarTopMm:
    (THERMO_SYSTEM_UNIT.lidBottom - THERMO_SYSTEM_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  lidBottomMm:
    (THERMO_SYSTEM_UNIT.lidBottom - THERMO_SYSTEM_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  lidTopMm: (THERMO_SYSTEM_UNIT.lidTop - THERMO_SYSTEM_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  engraveMinYMm:
    (THERMO_SYSTEM_ENGRAVE_MIN_U - THERMO_SYSTEM_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  engraveMaxYMm:
    (THERMO_SYSTEM_ENGRAVE_MAX_U - THERMO_SYSTEM_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  handleAngleRad: THERMO_SYSTEM_UNIT.handleAngle,
  handleBlockedArcRad: THERMO_SYSTEM_UNIT.handleBlockedArc,
  engraveRadiusMm: THERMO_SYSTEM_UNIT.engraveRadius * THERMO_MM_PER_UNIT,
  defaultScalePct: 45,
  minScalePct: 10,
  maxScalePct: 100,
  capacityLabel: '1.0 L',
};

/* -------------------------------------------------------------------------- */
/* Botella Térmica Bowling                                                   */
/* -------------------------------------------------------------------------- */

/** Misma escala del prototipo `3d_botella_bowling.html`: 1 unidad = 36 mm. */
const BOTTLE_UNIT = {
  radius: 1.08,
  neckRadius: 0.56,
  baseBottom: -3.95,
  baseTop: -3.4,
  bodyBottom: -3.32,
  bodyTop: 0.82,
  neckStart: 2.78,
  neckEnd: 3.24,
  capStart: 3.32,
  capTop: 4.1,
  marginY: 0.22,
  engraveRadius: 1.0825,
  /** Frente fijo del prototipo: 114°. */
  frontArcDeg: 114,
} as const;

const BOTTLE_ENGRAVE_MIN_U = BOTTLE_UNIT.bodyBottom + BOTTLE_UNIT.marginY;
const BOTTLE_ENGRAVE_MAX_U = BOTTLE_UNIT.bodyTop - BOTTLE_UNIT.marginY;

const BOTTLE_SPEC: ThermoSpec = {
  geometry: 'bowling',
  radiusMm: BOTTLE_UNIT.radius * THERMO_MM_PER_UNIT,
  neckRadiusMm: BOTTLE_UNIT.neckRadius * THERMO_MM_PER_UNIT,
  totalHeightMm: (BOTTLE_UNIT.capTop - BOTTLE_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  baseBottomMm: 0,
  baseTopMm: (BOTTLE_UNIT.baseTop - BOTTLE_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  bodyBottomMm: (BOTTLE_UNIT.bodyBottom - BOTTLE_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  bodyTopMm: (BOTTLE_UNIT.bodyTop - BOTTLE_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  shoulderTopMm: (BOTTLE_UNIT.neckStart - BOTTLE_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  // La botella no tiene collarín: esta banda es el aro de silicona.
  collarBottomMm: (BOTTLE_UNIT.neckEnd - BOTTLE_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  collarTopMm: (BOTTLE_UNIT.capStart - BOTTLE_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  lidBottomMm: (BOTTLE_UNIT.capStart - BOTTLE_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  lidTopMm: (BOTTLE_UNIT.capTop - BOTTLE_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  engraveMinYMm: (BOTTLE_ENGRAVE_MIN_U - BOTTLE_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  engraveMaxYMm: (BOTTLE_ENGRAVE_MAX_U - BOTTLE_UNIT.baseBottom) * THERMO_MM_PER_UNIT,
  // El "arco bloqueado" es todo el dorso: el diseño vive en el frente fijo.
  handleAngleRad: Math.PI,
  handleBlockedArcRad: ((360 - BOTTLE_UNIT.frontArcDeg) * Math.PI) / 180,
  engraveRadiusMm: BOTTLE_UNIT.engraveRadius * THERMO_MM_PER_UNIT,
  defaultScalePct: 72,
  minScalePct: 15,
  maxScalePct: 100,
  capacityLabel: '500 ml',
};

/* -------------------------------------------------------------------------- */
/* Botella Deportiva con Pico y Mosquetón                                    */
/* -------------------------------------------------------------------------- */

/**
 * Escala del prototipo `botella térmica deportiva ..._3d.html`.
 * El HTML declara 165 mm de altura útil y el cuerpo abarca 4.1 unidades con
 * márgenes V 0.09–0.91 (3.362 unidades): 165 / 3.362 = 49.08 mm/unidad.
 * El resto de los prototipos usa 36 mm/unidad.
 */
export const SPORT_MM_PER_UNIT = 49.08;

const SPORT_UNIT = {
  /** Radio máximo del cuerpo (0.72 base + 0.0075 de conicidad). */
  radiusMax: 0.7275,
  bodyRadius: 0.72,
  neckRadius: 0.635,
  baseBottom: -2.35,
  bodyTop: 1.75,
  neckTop: 1.93,
  capTop: 2.42,
  /** Incluye el bisel del asa (0.028 u) sobre el arco de 1.01 u. */
  handleTop: 2.97,
  waist: 0.048,
  taper: 0.015,
  engraveVMin: 0.09,
  engraveVMax: 0.91,
  /** Frente fijo del prototipo: 114°. */
  frontArcDeg: 114,
} as const;

const SPORT_BODY_HEIGHT_U = SPORT_UNIT.bodyTop - SPORT_UNIT.baseBottom; // 4.1 u

/** Radio del cuerpo deportivo en unidades del prototipo (t=0 base, t=1 hombro). */
export function sportUnitRadiusAt(t: number): number {
  if (t < 0.03) {
    const bt = t / 0.03;
    return 0.65 + 0.07 * Math.sin(bt * Math.PI * 0.5);
  }
  if (t > 0.94) {
    const tt = (t - 0.94) / 0.06;
    return 0.72 - 0.09 * (1 - Math.cos(tt * Math.PI * 0.5));
  }
  const norm = (t - 0.03) / 0.91;
  const waist = Math.sin(norm * Math.PI) * SPORT_UNIT.waist;
  const slightTaper = (norm - 0.5) * SPORT_UNIT.taper;
  return SPORT_UNIT.bodyRadius - waist + slightTaper;
}

const SPORT_ENGRAVE_MIN_U =
  SPORT_UNIT.baseBottom + (1 - SPORT_UNIT.engraveVMax) * SPORT_BODY_HEIGHT_U;
const SPORT_ENGRAVE_MAX_U =
  SPORT_UNIT.baseBottom + (1 - SPORT_UNIT.engraveVMin) * SPORT_BODY_HEIGHT_U;
const SPORT_ENGRAVE_CENTER_U = (SPORT_ENGRAVE_MIN_U + SPORT_ENGRAVE_MAX_U) / 2;
const SPORT_ENGRAVE_RADIUS_U = sportUnitRadiusAt(
  (SPORT_ENGRAVE_CENTER_U - SPORT_UNIT.baseBottom) / SPORT_BODY_HEIGHT_U,
);

const SPORT_SPEC: ThermoSpec = {
  geometry: 'sport',
  radiusMm: SPORT_UNIT.radiusMax * SPORT_MM_PER_UNIT,
  neckRadiusMm: SPORT_UNIT.neckRadius * SPORT_MM_PER_UNIT,
  totalHeightMm: (SPORT_UNIT.handleTop - SPORT_UNIT.baseBottom) * SPORT_MM_PER_UNIT,
  baseBottomMm: 0,
  baseTopMm: 0.03 * SPORT_BODY_HEIGHT_U * SPORT_MM_PER_UNIT,
  bodyBottomMm: 0,
  bodyTopMm: SPORT_BODY_HEIGHT_U * SPORT_MM_PER_UNIT,
  // El hombro está incluido en el cuerpo; el cuello de acero arranca arriba.
  shoulderTopMm: SPORT_BODY_HEIGHT_U * SPORT_MM_PER_UNIT,
  collarBottomMm: SPORT_BODY_HEIGHT_U * SPORT_MM_PER_UNIT,
  collarTopMm: (SPORT_UNIT.neckTop - SPORT_UNIT.baseBottom) * SPORT_MM_PER_UNIT,
  lidBottomMm: (SPORT_UNIT.neckTop - SPORT_UNIT.baseBottom) * SPORT_MM_PER_UNIT,
  lidTopMm: (SPORT_UNIT.capTop - SPORT_UNIT.baseBottom) * SPORT_MM_PER_UNIT,
  engraveMinYMm: (SPORT_ENGRAVE_MIN_U - SPORT_UNIT.baseBottom) * SPORT_MM_PER_UNIT,
  engraveMaxYMm: (SPORT_ENGRAVE_MAX_U - SPORT_UNIT.baseBottom) * SPORT_MM_PER_UNIT,
  // El "arco bloqueado" es todo el dorso: el diseño vive en el frente fijo.
  handleAngleRad: Math.PI,
  handleBlockedArcRad: ((360 - SPORT_UNIT.frontArcDeg) * Math.PI) / 180,
  // Radio del cuerpo a la altura del centro del grabado (cintura cóncava).
  engraveRadiusMm: SPORT_ENGRAVE_RADIUS_U * SPORT_MM_PER_UNIT,
  defaultScalePct: 72,
  minScalePct: 15,
  maxScalePct: 100,
  capacityLabel: '500 ml',
};

/* -------------------------------------------------------------------------- */
/* Mate Recto Térmico de Acero Inoxidable                                     */
/* -------------------------------------------------------------------------- */

/**
 * Escala del prototipo `3d_mate_recto.html`: el cuerpo mide 2.33 unidades y el
 * total 2.50 unidades. Con 90 mm de alto total ⇒ 36 mm/unidad, el mismo factor
 * de los termos. El diámetro queda en 75.6 mm (radio 1.05 u).
 */
export const RECTO_MM_PER_UNIT = 36;

const RECTO_UNIT = {
  radius: 1.05,
  baseBottom: -1.25,
  bodyBottom: -0.68,
  bodyTop: 1.08,
  rimTop: 1.25,
  /** Zona segura del prototipo sobre la textura del cuerpo. */
  safeVMin: 0.25,
  safeVMax: 0.91,
  /** Frente fijo del prototipo: ±45° (90° en total). */
  frontArcDeg: 90,
  engraveRadius: 1.0525,
} as const;

const RECTO_BODY_HEIGHT_U = RECTO_UNIT.bodyTop - RECTO_UNIT.baseBottom;
const RECTO_ENGRAVE_MIN_U =
  RECTO_UNIT.baseBottom + RECTO_UNIT.safeVMin * RECTO_BODY_HEIGHT_U;
const RECTO_ENGRAVE_MAX_U =
  RECTO_UNIT.baseBottom + RECTO_UNIT.safeVMax * RECTO_BODY_HEIGHT_U;

const RECTO_SPEC: ThermoSpec = {
  geometry: 'recto',
  radiusMm: RECTO_UNIT.radius * RECTO_MM_PER_UNIT,
  // Radio interior del labio (0.99 u): la boca de acero no supera el cuerpo.
  neckRadiusMm: 0.99 * RECTO_MM_PER_UNIT,
  totalHeightMm: (RECTO_UNIT.rimTop - RECTO_UNIT.baseBottom) * RECTO_MM_PER_UNIT,
  baseBottomMm: 0,
  baseTopMm: 0,
  bodyBottomMm: (RECTO_UNIT.bodyBottom - RECTO_UNIT.baseBottom) * RECTO_MM_PER_UNIT,
  bodyTopMm: (RECTO_UNIT.bodyTop - RECTO_UNIT.baseBottom) * RECTO_MM_PER_UNIT,
  // Sin hombro ni collarín: el labio de acero ocupa el tramo superior.
  shoulderTopMm: (RECTO_UNIT.bodyTop - RECTO_UNIT.baseBottom) * RECTO_MM_PER_UNIT,
  collarBottomMm: (RECTO_UNIT.bodyTop - RECTO_UNIT.baseBottom) * RECTO_MM_PER_UNIT,
  collarTopMm: (RECTO_UNIT.rimTop - RECTO_UNIT.baseBottom) * RECTO_MM_PER_UNIT,
  // El mate no tiene tapa: las geometrías de tapa quedan vacías.
  lidBottomMm: (RECTO_UNIT.rimTop - RECTO_UNIT.baseBottom) * RECTO_MM_PER_UNIT,
  lidTopMm: (RECTO_UNIT.rimTop - RECTO_UNIT.baseBottom) * RECTO_MM_PER_UNIT,
  engraveMinYMm: (RECTO_ENGRAVE_MIN_U - RECTO_UNIT.baseBottom) * RECTO_MM_PER_UNIT,
  engraveMaxYMm: (RECTO_ENGRAVE_MAX_U - RECTO_UNIT.baseBottom) * RECTO_MM_PER_UNIT,
  // El "arco bloqueado" es todo el dorso: el diseño vive en el frente fijo.
  handleAngleRad: Math.PI,
  handleBlockedArcRad: ((360 - RECTO_UNIT.frontArcDeg) * Math.PI) / 180,
  engraveRadiusMm: RECTO_UNIT.engraveRadius * RECTO_MM_PER_UNIT,
  defaultScalePct: 65,
  minScalePct: 15,
  maxScalePct: 100,
  // Producto sin capacidad declarada: la ficha imprime alto y diámetro.
  capacityLabel: '—',
};

/* -------------------------------------------------------------------------- */
/* Mate Térmico de Acero Inoxidable (cónico, virola plateada)                 */
/* -------------------------------------------------------------------------- */

/**
 * Escala del prototipo `mate_acero_inoxidable_3d.html`: el cuerpo mide 2.47
 * unidades y el total 2.70. Con 90 mm de alto total ⇒ 33.333 mm/unidad; el
 * diámetro máximo (1.12 u) queda en 74.67 mm, la misma proporción que la foto.
 */
export const ACERO_MM_PER_UNIT = 90 / 2.7;

const ACERO_UNIT = {
  radius: 1.12,
  baseBottom: -1.35,
  bodyTop: 1.12,
  rimTop: 1.35,
  /**
   * Zona segura del prototipo sobre la textura del cuerpo. El spline del
   * prototipo se evalúa en V=0.255/0.775: esos cortes caen a 0.3134 u y
   * 2.2286 u sobre la base, entre la curva inferior y la garganta del cuello.
   */
  engraveMinU: 0.3134,
  engraveMaxU: 2.2286,
  /** Radio del cuerpo a la altura del centro del grabado + 0.12 mm de lift. */
  engraveRadius: 1.0416,
  /** Frente fijo del prototipo: ±45° (90° en total). */
  frontArcDeg: 90,
} as const;

const ACERO_SPEC: ThermoSpec = {
  geometry: 'clasico',
  radiusMm: ACERO_UNIT.radius * ACERO_MM_PER_UNIT,
  // Radio interior de la virola (1.00 u): la boca de acero queda por dentro.
  neckRadiusMm: 1.0 * ACERO_MM_PER_UNIT,
  totalHeightMm: (ACERO_UNIT.rimTop - ACERO_UNIT.baseBottom) * ACERO_MM_PER_UNIT,
  baseBottomMm: 0,
  baseTopMm: 0,
  // La base redondeada forma parte del cuerpo; no hay zócalo separado.
  bodyBottomMm: 0,
  bodyTopMm: (ACERO_UNIT.bodyTop - ACERO_UNIT.baseBottom) * ACERO_MM_PER_UNIT,
  // Sin hombro ni collarín: la virola de acero ocupa el tramo superior.
  shoulderTopMm: (ACERO_UNIT.bodyTop - ACERO_UNIT.baseBottom) * ACERO_MM_PER_UNIT,
  collarBottomMm: (ACERO_UNIT.bodyTop - ACERO_UNIT.baseBottom) * ACERO_MM_PER_UNIT,
  collarTopMm: (ACERO_UNIT.rimTop - ACERO_UNIT.baseBottom) * ACERO_MM_PER_UNIT,
  // El mate no tiene tapa: las geometrías de tapa quedan vacías.
  lidBottomMm: (ACERO_UNIT.rimTop - ACERO_UNIT.baseBottom) * ACERO_MM_PER_UNIT,
  lidTopMm: (ACERO_UNIT.rimTop - ACERO_UNIT.baseBottom) * ACERO_MM_PER_UNIT,
  engraveMinYMm: ACERO_UNIT.engraveMinU * ACERO_MM_PER_UNIT,
  engraveMaxYMm: ACERO_UNIT.engraveMaxU * ACERO_MM_PER_UNIT,
  // El "arco bloqueado" es todo el dorso: el diseño vive en el frente fijo.
  handleAngleRad: Math.PI,
  handleBlockedArcRad: ((360 - ACERO_UNIT.frontArcDeg) * Math.PI) / 180,
  engraveRadiusMm: ACERO_UNIT.engraveRadius * ACERO_MM_PER_UNIT,
  defaultScalePct: 65,
  minScalePct: 15,
  maxScalePct: 100,
  // Producto sin capacidad declarada: la ficha imprime alto y diámetro.
  capacityLabel: '—',
};

/* -------------------------------------------------------------------------- */
/* Vaso Térmico Quencher                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Escala del prototipo `3d_vaso_termico_quencher_.html`: el cuerpo (base
 * cónica + escalón + cilindro) mide 4.51 unidades y el total con tapa 4.91.
 * Con 49.08 mm/unidad —la misma proporción de la Botella Deportiva— el vaso
 * queda en ≈241 mm de alto y Ø 104 mm, como la opción "proporciones del
 * prototipo". La manija sobresale 0.855 u sobre el radio del cuerpo.
 */
export const QUENCHER_MM_PER_UNIT = 49.08;

const QUENCHER_UNIT = {
  upperRadius: 1.06,
  upperHeight: 2.65,
  upperCenterY: 0.72,
  lowerTopRadius: 0.84,
  lowerBottomRadius: 0.74,
  lowerHeight: 1.72,
  stepHeight: 0.14,
  rimHeight: 0.16,
  lidHeight: 0.26,
  /** La manija ocupa ±18° alrededor de +X; el resto (324°) es grabable. */
  handleExclusionDeg: 18,
  /** Margen vertical de seguridad del prototipo en el cilindro superior. */
  verticalMarginRatio: 0.032,
  /** Manija centrada en +X (costado derecho de la vista frontal). */
  handleAngle: Math.PI / 2,
  /** Radio de la malla de grabado: cilindro + 0.12 mm de lift. */
  engraveRadius: 1.0625,
} as const;

const QUENCHER_UPPER_TOP_U =
  QUENCHER_UNIT.upperCenterY + QUENCHER_UNIT.upperHeight / 2; // 2.045
const QUENCHER_UPPER_BOTTOM_U =
  QUENCHER_UNIT.upperCenterY - QUENCHER_UNIT.upperHeight / 2; // -0.605
const QUENCHER_STEP_BOTTOM_U = QUENCHER_UPPER_BOTTOM_U - QUENCHER_UNIT.stepHeight; // -0.745
const QUENCHER_BOTTOM_U = QUENCHER_STEP_BOTTOM_U - QUENCHER_UNIT.lowerHeight; // -2.465
const QUENCHER_RIM_TOP_U = QUENCHER_UPPER_TOP_U + QUENCHER_UNIT.rimHeight; // 2.205
const QUENCHER_LID_BOTTOM_U = QUENCHER_RIM_TOP_U - 0.02; // 2.185
const QUENCHER_LID_TOP_U = QUENCHER_LID_BOTTOM_U + QUENCHER_UNIT.lidHeight; // 2.445
const QUENCHER_ENGRAVE_MARGIN_U =
  QUENCHER_UNIT.upperHeight * QUENCHER_UNIT.verticalMarginRatio;
/** Extremo exterior de la manija: curva máxima (+0.06 u) + tubo (+0.145 u). */
const QUENCHER_HANDLE_OUTER_U =
  QUENCHER_UNIT.upperRadius + 0.72 + 0.06 + 0.145;
/** Punta del sorbete: centro a +0.55 u y media longitud 0.775 u, inclinado. */
const QUENCHER_STRAW_TOP_U =
  QUENCHER_LID_TOP_U + 0.55 + 0.775 * Math.cos(0.075);

const QUENCHER_SPEC: ThermoSpec = {
  geometry: 'quencher',
  radiusMm: QUENCHER_UNIT.upperRadius * QUENCHER_MM_PER_UNIT,
  // Radio interior de la tapa acrílica (0.99 u del cuerpo).
  neckRadiusMm: 1.05 * QUENCHER_MM_PER_UNIT,
  totalHeightMm: (QUENCHER_LID_TOP_U - QUENCHER_BOTTOM_U) * QUENCHER_MM_PER_UNIT,
  baseBottomMm: 0,
  baseTopMm: 0,
  // La base cónica y el cilindro son una sola pieza pintada; el disco de acero
  // cierra el fondo y el aro de acero corona el cilindro.
  bodyBottomMm: 0,
  bodyTopMm: (QUENCHER_UPPER_TOP_U - QUENCHER_BOTTOM_U) * QUENCHER_MM_PER_UNIT,
  shoulderTopMm: (QUENCHER_UPPER_TOP_U - QUENCHER_BOTTOM_U) * QUENCHER_MM_PER_UNIT,
  collarBottomMm: (QUENCHER_UPPER_TOP_U - QUENCHER_BOTTOM_U) * QUENCHER_MM_PER_UNIT,
  collarTopMm: (QUENCHER_RIM_TOP_U - QUENCHER_BOTTOM_U) * QUENCHER_MM_PER_UNIT,
  lidBottomMm: (QUENCHER_LID_BOTTOM_U - QUENCHER_BOTTOM_U) * QUENCHER_MM_PER_UNIT,
  lidTopMm: (QUENCHER_LID_TOP_U - QUENCHER_BOTTOM_U) * QUENCHER_MM_PER_UNIT,
  // Solo el cilindro superior es zona de grabado (margen 3.2 % arriba/abajo).
  engraveMinYMm:
    (QUENCHER_UPPER_BOTTOM_U + QUENCHER_ENGRAVE_MARGIN_U - QUENCHER_BOTTOM_U) *
    QUENCHER_MM_PER_UNIT,
  engraveMaxYMm:
    (QUENCHER_UPPER_TOP_U - QUENCHER_ENGRAVE_MARGIN_U - QUENCHER_BOTTOM_U) *
    QUENCHER_MM_PER_UNIT,
  handleAngleRad: QUENCHER_UNIT.handleAngle,
  handleBlockedArcRad: ((QUENCHER_UNIT.handleExclusionDeg * 2) * Math.PI) / 180,
  engraveRadiusMm: QUENCHER_UNIT.engraveRadius * QUENCHER_MM_PER_UNIT,
  defaultScalePct: 45,
  minScalePct: 10,
  maxScalePct: 100,
  // 40 oz ≈ 1.18 L; se imprime la capacidad comercial redondeada.
  capacityLabel: '1.2 L',
  // El encuadre debe cubrir la manija y el sorbete, que superan cuerpo y tapa.
  // Las alturas del prototipo son de escena: se llevan a la base Y=0 restando
  // el fondo (QUENCHER_BOTTOM_U), igual que el resto del spec.
  maxRadiusMm: QUENCHER_HANDLE_OUTER_U * QUENCHER_MM_PER_UNIT,
  visualTopMm: (QUENCHER_STRAW_TOP_U - QUENCHER_BOTTOM_U) * QUENCHER_MM_PER_UNIT,
};

/* -------------------------------------------------------------------------- */
/* Caja de Presentación Matera                                                */
/* -------------------------------------------------------------------------- */

/**
 * Medidas del prototipo `simulador_3d_caja_de_presentacion.html` (1 unidad =
 * 1 cm): caja 260 × 160 × 118 mm, tapa 264 × 164 × 36 mm y tapa superior a
 * 121.2 mm. El área imprimible es la cara superior completa (264 × 164 mm).
 */
export const BOX_MM_PER_UNIT = 10;

const BOX_UNIT = {
  width: 26.0,
  depth: 16.0,
  height: 11.8,
  wall: 0.35,
  lidWidth: 26.4,
  lidDepth: 16.4,
  lidHeight: 3.6,
  lidWall: 0.32,
} as const;

export const BOX_SPEC: BoxSpec = {
  widthMm: BOX_UNIT.width * BOX_MM_PER_UNIT,
  depthMm: BOX_UNIT.depth * BOX_MM_PER_UNIT,
  heightMm: BOX_UNIT.height * BOX_MM_PER_UNIT,
  wallMm: BOX_UNIT.wall * BOX_MM_PER_UNIT,
  lidWidthMm: BOX_UNIT.lidWidth * BOX_MM_PER_UNIT,
  lidDepthMm: BOX_UNIT.lidDepth * BOX_MM_PER_UNIT,
  lidHeightMm: BOX_UNIT.lidHeight * BOX_MM_PER_UNIT,
  lidWallMm: BOX_UNIT.lidWall * BOX_MM_PER_UNIT,
  lidTopYMm: (BOX_UNIT.height + BOX_UNIT.lidWall) * BOX_MM_PER_UNIT,
  printWidthMm: BOX_UNIT.lidWidth * BOX_MM_PER_UNIT,
  printHeightMm: BOX_UNIT.lidDepth * BOX_MM_PER_UNIT,
  defaultScalePct: 85,
  minScalePct: 20,
  maxScalePct: 100,
  dimensionsLabel: '260 × 160 × 118 mm',
};

/* -------------------------------------------------------------------------- */
/* Tabla de Asado                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Medidas del prototipo `simulador_3d_tabla_de_asado_.html` (1 unidad = 10 cm):
 * tabla 580 × 360 mm, borde exterior 28 mm, canaleta 16 mm de ancho y 7.5 mm de
 * profundidad, área interior 492 × 272 mm y esquinas exteriores r24. El
 * prototipo declara 36 mm de espesor; la decisión comercial fija 35 mm.
 */
export const BOARD_SPEC: BoardSpec = {
  widthMm: 580,
  depthMm: 360,
  thicknessMm: 35,
  outerRimMm: 28,
  grooveWidthMm: 16,
  grooveDepthMm: 7.5,
  cornerRadiusMm: 24,
  innerWidthMm: 580 - 2 * (28 + 16),
  innerDepthMm: 360 - 2 * (28 + 16),
  innerCornerRadiusMm: 6.4,
  printMarginPct: 2.5,
  defaultScalePct: 45,
  minScalePct: 10,
  maxScalePct: 100,
  dimensionsLabel: '580 × 360 × 35 mm',
};

/* -------------------------------------------------------------------------- */
/* Caja Bolsa Mate                                                            */
/* -------------------------------------------------------------------------- */

/**
 * Medidas del prototipo `caja_mate_15x15x15_3d.html` (1 unidad = 10 mm): cubo
 * de 15 u = 150 mm. La zona segura del prototipo (0.055–0.945 de la cara)
 * deja 8 mm por lado ⇒ área útil de 134 × 134 mm.
 */
export const MATEBOX_MM_PER_UNIT = 10;

const MATEBOX_UNIT = {
  size: 15,
} as const;

export const MATEBOX_SPEC: MateBoxSpec = {
  widthMm: MATEBOX_UNIT.size * MATEBOX_MM_PER_UNIT,
  depthMm: MATEBOX_UNIT.size * MATEBOX_MM_PER_UNIT,
  heightMm: MATEBOX_UNIT.size * MATEBOX_MM_PER_UNIT,
  printWidthMm: 134,
  printHeightMm: 134,
  printMarginMm: 8,
  defaultScalePct: 50,
  minScalePct: 12,
  maxScalePct: 100,
  dimensionsLabel: '150 × 150 × 150 mm',
};

/**
 * Caja alta 21 × 21 × 12 cm (ancho × alto × profundidad): frente cuadrado de
 * 210 × 210 mm, 120 mm de profundidad y el mismo margen uniforme de 8 mm.
 */
const MATEBOX_21_UNIT = {
  width: 21,
  depth: 12,
  height: 21,
} as const;

const MATEBOX_21_MARGIN_MM = 8;

export const MATEBOX_21_SPEC: MateBoxSpec = {
  widthMm: MATEBOX_21_UNIT.width * MATEBOX_MM_PER_UNIT,
  depthMm: MATEBOX_21_UNIT.depth * MATEBOX_MM_PER_UNIT,
  heightMm: MATEBOX_21_UNIT.height * MATEBOX_MM_PER_UNIT,
  printWidthMm:
    MATEBOX_21_UNIT.width * MATEBOX_MM_PER_UNIT - 2 * MATEBOX_21_MARGIN_MM,
  printHeightMm:
    MATEBOX_21_UNIT.height * MATEBOX_MM_PER_UNIT - 2 * MATEBOX_21_MARGIN_MM,
  printMarginMm: MATEBOX_21_MARGIN_MM,
  defaultScalePct: 50,
  minScalePct: 12,
  maxScalePct: 100,
  dimensionsLabel: '210 × 210 × 120 mm',
};

/* -------------------------------------------------------------------------- */
/* Mate Torpedo (medidas FIJAS del prototipo)                                */
/* -------------------------------------------------------------------------- */

/**
 * El Mate Torpedo NO escala con D_ext/D_int: reproduce las proporciones de
 * `Mate_torpedo.html` con escala 45 mm / 1.244 unidades (base Ø90 mm), boca
 * interna 0.885 u (Ø64 mm) y altura total 1.21 − (−1.52) = 2.73 u (≈98.75 mm).
 * Lleva una BANDA metálica cónica de 0.635 a 1.21 u: el grabado principal se
 * proyecta sobre su pared exterior, entre el cono superior (Ø≈71.8 mm) y la
 * brida inferior (Ø≈89.9 mm).
 */
export const TORPEDO_MM_PER_UNIT = 45 / 1.244;

export const TORPEDO_FIXED: MateFixedSpec = {
  extDiameterMm: 90,
  intDiameterMm: 64,
  totalHeightMm: (1.21 + 1.52) * TORPEDO_MM_PER_UNIT,
  engravingInnerDiameterMm: 2 * 0.992 * TORPEDO_MM_PER_UNIT,
  engravingOuterDiameterMm: 2 * 1.242 * TORPEDO_MM_PER_UNIT,
  dimensionsLabel: 'Ø 90 × 64 mm · 98.8 mm de alto',
};

/**
 * Silueta del catálogo (solo card/ficha): x normalizada al radio de la base
 * (45 mm), y en mm desde el piso. La geometría real del Torpedo vive en
 * `three/torpedo-builder` y usa las unidades exactas del prototipo.
 */
const TORPEDO_SHAPE: MateShape = {
  totalHeightMm: TORPEDO_FIXED.totalHeightMm,
  anchor: 'intDiameter',
  sealOverlapMm: 0,
  points: [
    { x: 0, y: 0 },
    { x: 0, y: 3.6 },
    { x: 0.431, y: 8.3 },
    { x: 0.603, y: 12.9 },
    { x: 0.729, y: 17.6 },
    { x: 0.827, y: 22.2 },
    { x: 0.905, y: 26.9 },
    { x: 0.966, y: 31.6 },
    { x: 1.011, y: 36.2 },
    { x: 1.042, y: 40.9 },
    { x: 1.058, y: 45.5 },
    { x: 1.061, y: 50.2 },
    { x: 1.058, y: 54.8 },
    { x: 1.053, y: 59.5 },
    { x: 1.044, y: 64.2 },
    { x: 1.032, y: 68.8 },
    { x: 1.017, y: 73.5 },
    /* Banda metálica cónica: brida Ø90 arriba del cuero y cono hasta la boca. */
    { x: 1.0, y: 77.95 },
    { x: 0.798, y: 96.8 },
    { x: 0.767, y: TORPEDO_FIXED.totalHeightMm },
    { x: 0.711, y: TORPEDO_FIXED.totalHeightMm },
  ],
};

/** Ids del Imperial original y de sus variantes de base metálica. */
export const IMPERIAL_MODEL_ID = 'imperial';
export const IMPERIAL_METAL_BASE_MODEL_ID = 'imperial-base-metalica';
/** Variante de base metálica en cruz, SIN redonditos. */
export const IMPERIAL_CROSS_BASE_MODEL_ID = 'imperial-base-metalica-sin-redonditos';
/** Id de la variante de base metálica del Torpedo (medidas fijas, Ø90). */
export const TORPEDO_METAL_BASE_MODEL_ID = 'torpedo-base-metalica';
/** Id de la variante de base metálica en cruz, SIN redonditos. */
export const TORPEDO_CROSS_BASE_MODEL_ID = 'torpedo-base-metalica-sin-redonditos';

const RAW_CATALOG: MateCatalog = {
  catalogVersion: CATALOG_VERSION,
  products: [
    {
      id: 'camionero',
      label: 'Camionero',
      description: 'Cintura alta, panza generosa y pie angosto',
      pro: false,
      family: 'mate',
      category: 'mates',
      shape: CAMIONERO_SHAPE,
    },
    {
      id: IMPERIAL_MODEL_ID,
      label: 'Imperial',
      description: 'Panza amplia, cuello corto y pie asentado',
      pro: false,
      family: 'mate',
      category: 'mates',
      shape: IMPERIAL_SHAPE,
    },
    {
      /* Variante INDEPENDIENTE: reusa el cuerpo/virola Imperial, pero la base
       * de cuero se envuelve con fleje cincelado, tapa inferior y regatones
       * con bolitas. El Imperial original conserva su malla intacta. */
      id: IMPERIAL_METAL_BASE_MODEL_ID,
      label: 'Imperial con base metálica con redonditos',
      description: 'Fleje cincelado, tapa inferior y cuatro bolitas de apoyo',
      pro: false,
      family: 'mate',
      category: 'mates',
      shape: IMPERIAL_SHAPE,
    },
    {
      /* Variante INDEPENDIENTE sin redonditos: conserva el cuerpo, la banda,
       * la virola y el grabado Imperial. Mantiene el fleje en U y la tapa
       * inferior en cruz, pero elimina los cuatro regatones; apoya sobre la
       * cara inferior de la tapa metálica. */
      id: IMPERIAL_CROSS_BASE_MODEL_ID,
      label: 'Imperial base metálica',
      description: 'Fleje cincelado y tapa inferior en cruz, sin redonditos',
      pro: false,
      family: 'mate',
      category: 'mates',
      shape: IMPERIAL_SHAPE,
    },
    {
      id: 'torpedo',
      label: 'Torpedo',
      description: 'Cuerpo de cuero, banda metálica cónica y base en cruz',
      pro: false,
      family: 'mate',
      category: 'mates',
      shape: TORPEDO_SHAPE,
      fixed: TORPEDO_FIXED,
    },
    {
      /* Variante INDEPENDIENTE del Torpedo: conserva cuerpo, banda cónica,
       * grabado y medidas fijas Ø90, y suma la misma base metálica del
       * Imperial (fleje en U, tapa en cruz y cuatro regatones con bolitas).
       * El Torpedo original mantiene sus 7 mallas intactas. */
      id: TORPEDO_METAL_BASE_MODEL_ID,
      label: 'Torpedo con base metálica con redonditos',
      description: 'Fleje cincelado, tapa inferior y cuatro bolitas de apoyo',
      pro: false,
      family: 'mate',
      category: 'mates',
      shape: TORPEDO_SHAPE,
      fixed: TORPEDO_FIXED,
    },
    {
      /* Variante INDEPENDIENTE sin redonditos: conserva el cuerpo, la banda
       * cónica, el grabado y las medidas fijas Ø90. Mantiene el fleje en U y
       * la tapa inferior en cruz, pero elimina los cuatro regatones; apoya
       * sobre la cara inferior de la tapa metálica. */
      id: TORPEDO_CROSS_BASE_MODEL_ID,
      label: 'Torpedo base metálica',
      description: 'Fleje cincelado y tapa inferior en cruz, sin redonditos',
      pro: false,
      family: 'mate',
      category: 'mates',
      shape: TORPEDO_SHAPE,
      fixed: TORPEDO_FIXED,
    },
    {
      id: 'mate-recto-termico',
      label: 'Mate Recto Térmico',
      description: 'Acero inoxidable, cuerpo pintado y grabado frontal',
      pro: false,
      family: 'thermo',
      category: 'mates',
      thermo: RECTO_SPEC,
    },
    {
      id: 'mate-acero-inoxidable',
      label: 'Mate Térmico de Acero Inoxidable',
      description: 'Cuerpo cónico, virola plateada y grabado frontal',
      pro: false,
      family: 'thermo',
      category: 'mates',
      thermo: ACERO_SPEC,
    },
    {
      id: 'termo-media-manija-1l',
      label: 'Termo Matero Media Manija',
      description: 'Cuerpo pintado, acero y grabado lateral',
      pro: false,
      family: 'thermo',
      category: 'termos',
      thermo: THERMO_SPEC,
    },
    {
      id: 'termo-system-1l',
      label: 'Termo Matero System',
      description: 'Cuerpo alto, tapa-vaso y manija táctica',
      pro: false,
      family: 'thermo',
      category: 'termos',
      thermo: THERMO_SYSTEM_SPEC,
    },
    {
      id: 'vaso-quencher-40oz',
      label: 'Vaso Térmico Quencher',
      description: 'Cuerpo alto, manija lateral y tapa acrílica con sorbete',
      pro: false,
      family: 'thermo',
      category: 'vasos',
      thermo: QUENCHER_SPEC,
    },
    {
      id: 'botella-bowling-500ml',
      label: 'Botella Térmica Bowling',
      description: 'Hombro bowling, aro de silicona y tapa de acero',
      pro: false,
      family: 'thermo',
      category: 'botellas',
      thermo: BOTTLE_SPEC,
    },
    {
      id: 'botella-deportiva-500ml',
      label: 'Botella Deportiva con Pico y Mosquetón',
      description: 'Cintura deportiva, tapa negra, pico rebatible y mosquetón',
      pro: false,
      family: 'thermo',
      category: 'botellas',
      thermo: SPORT_SPEC,
    },
    {
      id: 'caja-presentacion-matera',
      label: 'Caja de Presentación Matera',
      description: 'Cartón rígido, tapa cerrada y estampado en la cara superior',
      pro: false,
      family: 'box',
      category: 'cajas',
      box: BOX_SPEC,
    },
    {
      id: 'tabla-asado',
      label: 'Tabla de Asado',
      description: 'Madera maciza, canaleta antiderrame y grabado láser',
      pro: false,
      family: 'board',
      category: 'tablas',
      board: BOARD_SPEC,
    },
    {
      id: 'caja-bolsa-mate-15x15x15',
      label: 'Caja Bolsa Mate 15×15×15',
      description: 'Cubo de cartón, manija de tela y grabado o sticker al frente',
      pro: false,
      family: 'matebox',
      category: 'cajas',
      matebox: MATEBOX_SPEC,
    },
    {
      id: 'caja-bolsa-mate-21x21x12',
      label: 'Caja Bolsa Mate 21×21×12',
      description: 'Caja alta de cartón, manija de tela y grabado o sticker al frente',
      pro: false,
      family: 'matebox',
      category: 'cajas',
      matebox: MATEBOX_21_SPEC,
    },
  ],
};

/* -------------------------------------------------------------------------- */
/* Validación: una entrada corrupta se descarta y jamás deja la escena vacía. */
/* -------------------------------------------------------------------------- */

function isPositiveNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

function isValidMateProduct(p: MateProduct): boolean {
  if (!p.shape || typeof p.shape !== 'object') return false;
  const { points, totalHeightMm, sealOverlapMm } = p.shape;
  if (!Array.isArray(points) || points.length < 3) return false;
  if (!isPositiveNumber(totalHeightMm)) return false;
  if (typeof sealOverlapMm !== 'number' || sealOverlapMm < 0) return false;
  if (p.fixed !== undefined) {
    const f = p.fixed;
    if (
      !f ||
      typeof f !== 'object' ||
      !isPositiveNumber(f.extDiameterMm) ||
      !isPositiveNumber(f.intDiameterMm) ||
      !isPositiveNumber(f.totalHeightMm) ||
      !isPositiveNumber(f.engravingInnerDiameterMm) ||
      !isPositiveNumber(f.engravingOuterDiameterMm) ||
      f.engravingOuterDiameterMm <= f.engravingInnerDiameterMm ||
      typeof f.dimensionsLabel !== 'string' ||
      f.dimensionsLabel.trim() === ''
    ) {
      return false;
    }
  }
  return points.every(
    (pt) =>
      typeof pt?.x === 'number' &&
      Number.isFinite(pt.x) &&
      typeof pt?.y === 'number' &&
      Number.isFinite(pt.y) &&
      pt.y >= 0,
  );
}

function isValidThermoProduct(p: ThermoProduct): boolean {
  const t = p.thermo;
  if (!t || typeof t !== 'object') return false;
  return (
    isPositiveNumber(t.radiusMm) &&
    isPositiveNumber(t.neckRadiusMm) &&
    t.neckRadiusMm < t.radiusMm &&
    isPositiveNumber(t.totalHeightMm) &&
    isPositiveNumber(t.engraveRadiusMm) &&
    isPositiveNumber(t.minScalePct) &&
    isPositiveNumber(t.maxScalePct) &&
    t.maxScalePct > t.minScalePct &&
    isPositiveNumber(t.defaultScalePct) &&
    t.defaultScalePct >= t.minScalePct &&
    t.defaultScalePct <= t.maxScalePct &&
    typeof t.capacityLabel === 'string' &&
    t.capacityLabel.trim().length > 0 &&
    t.engraveMaxYMm > t.engraveMinYMm &&
    t.engraveMinYMm >= 0 &&
    t.engraveMaxYMm <= t.totalHeightMm
  );
}

function isValidBoxProduct(p: BoxProduct): boolean {
  const b = p.box;
  if (!b || typeof b !== 'object') return false;
  return (
    isPositiveNumber(b.widthMm) &&
    isPositiveNumber(b.depthMm) &&
    isPositiveNumber(b.heightMm) &&
    isPositiveNumber(b.wallMm) &&
    b.wallMm < b.widthMm / 2 &&
    b.wallMm < b.depthMm / 2 &&
    isPositiveNumber(b.lidWidthMm) &&
    isPositiveNumber(b.lidDepthMm) &&
    isPositiveNumber(b.lidHeightMm) &&
    isPositiveNumber(b.lidWallMm) &&
    b.lidWidthMm > b.widthMm &&
    b.lidDepthMm > b.depthMm &&
    b.lidWallMm < b.lidHeightMm &&
    isPositiveNumber(b.lidTopYMm) &&
    isPositiveNumber(b.printWidthMm) &&
    isPositiveNumber(b.printHeightMm) &&
    b.printWidthMm <= b.lidWidthMm &&
    b.printHeightMm <= b.lidDepthMm &&
    isPositiveNumber(b.minScalePct) &&
    isPositiveNumber(b.maxScalePct) &&
    b.maxScalePct > b.minScalePct &&
    isPositiveNumber(b.defaultScalePct) &&
    b.defaultScalePct >= b.minScalePct &&
    b.defaultScalePct <= b.maxScalePct &&
    typeof b.dimensionsLabel === 'string' &&
    b.dimensionsLabel.trim().length > 0
  );
}

function isValidBoardProduct(p: BoardProduct): boolean {
  const b = p.board;
  if (!b || typeof b !== 'object') return false;
  // El área interior debe coincidir con el ancho exterior menos los dos
  // bordes y las dos canaletas: si no, la silueta y el grabado divergen.
  const expectedInnerW = b.widthMm - 2 * (b.outerRimMm + b.grooveWidthMm);
  const expectedInnerD = b.depthMm - 2 * (b.outerRimMm + b.grooveWidthMm);
  return (
    isPositiveNumber(b.widthMm) &&
    isPositiveNumber(b.depthMm) &&
    isPositiveNumber(b.thicknessMm) &&
    isPositiveNumber(b.outerRimMm) &&
    isPositiveNumber(b.grooveWidthMm) &&
    isPositiveNumber(b.grooveDepthMm) &&
    b.grooveDepthMm < b.thicknessMm &&
    isPositiveNumber(b.cornerRadiusMm) &&
    isPositiveNumber(b.innerWidthMm) &&
    isPositiveNumber(b.innerDepthMm) &&
    Math.abs(b.innerWidthMm - expectedInnerW) < 0.01 &&
    Math.abs(b.innerDepthMm - expectedInnerD) < 0.01 &&
    isPositiveNumber(b.innerCornerRadiusMm) &&
    b.printMarginPct >= 0 &&
    b.printMarginPct < 50 &&
    isPositiveNumber(b.minScalePct) &&
    isPositiveNumber(b.maxScalePct) &&
    b.maxScalePct > b.minScalePct &&
    isPositiveNumber(b.defaultScalePct) &&
    b.defaultScalePct >= b.minScalePct &&
    b.defaultScalePct <= b.maxScalePct &&
    typeof b.dimensionsLabel === 'string' &&
    b.dimensionsLabel.trim().length > 0
  );
}

function isValidMateBoxProduct(p: MateBoxProduct): boolean {
  const b = p.matebox;
  if (!b || typeof b !== 'object') return false;
  // El área útil debe quedar exactamente centrada: margen × 2 + área = lado.
  return (
    isPositiveNumber(b.widthMm) &&
    isPositiveNumber(b.depthMm) &&
    isPositiveNumber(b.heightMm) &&
    isPositiveNumber(b.printWidthMm) &&
    isPositiveNumber(b.printHeightMm) &&
    b.printWidthMm <= b.widthMm &&
    b.printHeightMm <= b.heightMm &&
    b.printMarginMm > 0 &&
    Math.abs(b.printWidthMm + 2 * b.printMarginMm - b.widthMm) < 0.01 &&
    Math.abs(b.printHeightMm + 2 * b.printMarginMm - b.heightMm) < 0.01 &&
    isPositiveNumber(b.minScalePct) &&
    isPositiveNumber(b.maxScalePct) &&
    b.maxScalePct > b.minScalePct &&
    isPositiveNumber(b.defaultScalePct) &&
    b.defaultScalePct >= b.minScalePct &&
    b.defaultScalePct <= b.maxScalePct &&
    typeof b.dimensionsLabel === 'string' &&
    b.dimensionsLabel.trim().length > 0
  );
}

function isValidProduct(p: unknown): p is CatalogProduct {
  if (typeof p !== 'object' || p === null) return false;
  const prod = p as Partial<CatalogProduct>;
  if (typeof prod.id !== 'string' || prod.id.length === 0) return false;
  if (typeof prod.label !== 'string' || prod.label.trim() === '') return false;
  if (prod.family === 'mate') return isValidMateProduct(prod as MateProduct);
  if (prod.family === 'thermo') return isValidThermoProduct(prod as ThermoProduct);
  if (prod.family === 'box') return isValidBoxProduct(prod as BoxProduct);
  if (prod.family === 'board') return isValidBoardProduct(prod as BoardProduct);
  if (prod.family === 'matebox') return isValidMateBoxProduct(prod as MateBoxProduct);
  return false;
}

export interface ValidatedCatalog {
  products: CatalogProduct[];
  dropped: string[];
}

export function validateCatalog(catalog: MateCatalog): ValidatedCatalog {
  const products: CatalogProduct[] = [];
  const seen = new Set<string>();
  const dropped: string[] = [];
  for (const p of catalog.products) {
    if (!isValidProduct(p) || seen.has(p.id)) {
      dropped.push(
        typeof p === 'object' && p !== null && 'id' in p ? String((p as CatalogProduct).id) : '?',
      );
      continue;
    }
    seen.add(p.id);
    products.push(p);
  }
  return { products, dropped };
}

/** Catálogo listo al arranque (JSON estático). */
export const CATALOG: CatalogProduct[] = (() => {
  const { products, dropped } = validateCatalog(RAW_CATALOG);
  if (dropped.length > 0) {
    console.warn('[catalog] entradas corruptas descartadas:', dropped);
  }
  return products;
})();

export function isMateProduct(p: CatalogProduct): p is MateProduct {
  return p.family === 'mate';
}

/** Mate Torpedo: medidas fijas, independiente de D_ext/D_int. */
export type TorpedoProduct = MateProduct & {
  id:
    | typeof TORPEDO_MODEL_ID
    | typeof TORPEDO_METAL_BASE_MODEL_ID
    | typeof TORPEDO_CROSS_BASE_MODEL_ID;
};

/** Variante del Torpedo con base metálica y redonditos. */
export type TorpedoMetalBaseProduct = MateProduct & {
  id: typeof TORPEDO_METAL_BASE_MODEL_ID;
};

/** Variante del Torpedo con base metálica en cruz, SIN redonditos. */
export type TorpedoCrossBaseProduct = MateProduct & {
  id: typeof TORPEDO_CROSS_BASE_MODEL_ID;
};

/**
 * Mate Torpedo: original o cualquier variante de base metálica. Todos comparten
 * cuerpo, banda cónica, grabado y medidas fijas; la variante sólo suma la base.
 */
export function isTorpedoProduct(
  p: CatalogProduct | MateProduct,
): p is TorpedoProduct {
  return (
    p.family === 'mate' &&
    (p.id === TORPEDO_MODEL_ID ||
      p.id === TORPEDO_METAL_BASE_MODEL_ID ||
      p.id === TORPEDO_CROSS_BASE_MODEL_ID) &&
    Boolean(p.fixed)
  );
}

/** Variante «base metálica con redonditos» del Torpedo. */
export function isTorpedoMetalBaseProduct(
  p: CatalogProduct | MateProduct,
): p is TorpedoMetalBaseProduct {
  return p.family === 'mate' && p.id === TORPEDO_METAL_BASE_MODEL_ID;
}

/** Variante «base metálica en cruz, sin redonditos» del Torpedo. */
export function isTorpedoCrossBaseProduct(
  p: CatalogProduct | MateProduct,
): p is TorpedoCrossBaseProduct {
  return p.family === 'mate' && p.id === TORPEDO_CROSS_BASE_MODEL_ID;
}

/** Mate que corre el pipeline Imperial (original o variantes metálicas). */
export type ImperialProduct = MateProduct & {
  id:
    | typeof IMPERIAL_MODEL_ID
    | typeof IMPERIAL_METAL_BASE_MODEL_ID
    | typeof IMPERIAL_CROSS_BASE_MODEL_ID;
};

/** Variante «base metálica con redonditos». */
export type ImperialMetalBaseProduct = MateProduct & {
  id: typeof IMPERIAL_METAL_BASE_MODEL_ID;
};

/** Variante «base metálica en cruz, SIN redonditos». */
export type ImperialCrossBaseProduct = MateProduct & {
  id: typeof IMPERIAL_CROSS_BASE_MODEL_ID;
};

/**
 * Mate Imperial: cuero + banda metálica, misma malla y cuero que el Torpedo.
 * Incluye las variantes de base metálica: comparten cuerpo, virola, banda,
 * grabado y todos los contratos del pipeline Imperial.
 *
 * El predicado acota el ID (no sólo `MateProduct`) para que la rama negativa
 * siga siendo útil cuando el producto ya es un mate.
 */
export function isImperialProduct(
  p: CatalogProduct | MateProduct,
): p is ImperialProduct {
  return (
    p.family === 'mate' &&
    (p.id === IMPERIAL_MODEL_ID ||
      p.id === IMPERIAL_METAL_BASE_MODEL_ID ||
      p.id === IMPERIAL_CROSS_BASE_MODEL_ID)
  );
}

/** Variante «base metálica con redonditos» (fleje, tapa y regatones). */
export function isImperialMetalBaseProduct(
  p: CatalogProduct | MateProduct,
): p is ImperialMetalBaseProduct {
  return p.family === 'mate' && p.id === IMPERIAL_METAL_BASE_MODEL_ID;
}

/** Variante «base metálica en cruz, sin redonditos» del Imperial. */
export function isImperialCrossBaseProduct(
  p: CatalogProduct | MateProduct,
): p is ImperialCrossBaseProduct {
  return p.family === 'mate' && p.id === IMPERIAL_CROSS_BASE_MODEL_ID;
}

/** Modelos con cuerpo de cuero grabado (pipeline compartido Imperial/Torpedo). */
export function usesLeatherBody(p: CatalogProduct | MateProduct): boolean {
  return isImperialProduct(p) || isTorpedoProduct(p);
}

export function isThermoProduct(p: CatalogProduct): p is ThermoProduct {
  return p.family === 'thermo';
}

export function isBoxProduct(p: CatalogProduct): p is BoxProduct {
  return p.family === 'box';
}

export function isBoardProduct(p: CatalogProduct): p is BoardProduct {
  return p.family === 'board';
}

export function isMateBoxProduct(p: CatalogProduct): p is MateBoxProduct {
  return p.family === 'matebox';
}

/** Producto de cualquier familia. Fallback del catálogo: camionero. */
export function getCatalogProduct(id: MateModelId): CatalogProduct | null {
  return CATALOG.find((p) => p.id === id) ?? null;
}

/** Compatibilidad histórica: sólo devuelve mates. */
export function getProduct(id: MateModelId): MateProduct | null {
  const p = getCatalogProduct(id);
  return p && isMateProduct(p) ? p : null;
}

/** Fallback del catálogo: producto por defecto de un proyecto nuevo. */
export const DEFAULT_MATE_MODEL: MateModelId = 'camionero';

/** Ids de los termos/botella (atajo para el editor y la UI). */
export const THERMO_MODEL_ID = 'termo-media-manija-1l';
export const THERMO_SYSTEM_MODEL_ID = 'termo-system-1l';
export const BOTTLE_MODEL_ID = 'botella-bowling-500ml';
export const SPORT_BOTTLE_MODEL_ID = 'botella-deportiva-500ml';
export const RECTO_MATE_MODEL_ID = 'mate-recto-termico';
export const ACERO_MATE_MODEL_ID = 'mate-acero-inoxidable';
export const QUENCHER_MODEL_ID = 'vaso-quencher-40oz';
export const TORPEDO_MODEL_ID = 'torpedo';
export const BOX_MODEL_ID = 'caja-presentacion-matera';
export const BOARD_MODEL_ID = 'tabla-asado';
export const MATEBOX_MODEL_ID = 'caja-bolsa-mate-15x15x15';
export const MATEBOX_21_MODEL_ID = 'caja-bolsa-mate-21x21x12';

/* -------------------------------------------------------------------------- */
/* Visibilidad de los helpers de color por producto                           */
/* -------------------------------------------------------------------------- */

/**
 * Camionero, Imperial y Torpedo dejaron de mostrar la paleta de «Colores
 * rápidos» tanto en el cuerpo como en la virola/banda: quedan los presets y el
 * color personalizado.
 */
const PRODUCTS_WITHOUT_QUICK_COLORS = new Set<string>([
  'camionero',
  IMPERIAL_MODEL_ID,
  IMPERIAL_METAL_BASE_MODEL_ID,
  IMPERIAL_CROSS_BASE_MODEL_ID,
  TORPEDO_MODEL_ID,
  TORPEDO_METAL_BASE_MODEL_ID,
  TORPEDO_CROSS_BASE_MODEL_ID,
]);

/**
 * Productos sin fila de «Recientes» en su selector de color: Camionero,
 * Imperial, Torpedo y los siete térmicos (mates, termos, vaso y botellas).
 */
const PRODUCTS_WITHOUT_RECENT_COLORS = new Set<string>([
  'camionero',
  IMPERIAL_MODEL_ID,
  IMPERIAL_METAL_BASE_MODEL_ID,
  IMPERIAL_CROSS_BASE_MODEL_ID,
  TORPEDO_MODEL_ID,
  TORPEDO_METAL_BASE_MODEL_ID,
  TORPEDO_CROSS_BASE_MODEL_ID,
  RECTO_MATE_MODEL_ID,
  ACERO_MATE_MODEL_ID,
  THERMO_MODEL_ID,
  THERMO_SYSTEM_MODEL_ID,
  QUENCHER_MODEL_ID,
  BOTTLE_MODEL_ID,
  SPORT_BOTTLE_MODEL_ID,
]);

/** ¿El producto muestra la paleta rápida de colores? */
export function showsQuickColorPalette(product: CatalogProduct): boolean {
  return !PRODUCTS_WITHOUT_QUICK_COLORS.has(product.id);
}

/** ¿El producto muestra la fila de colores recientes? */
export function showsRecentColors(product: CatalogProduct): boolean {
  return !PRODUCTS_WITHOUT_RECENT_COLORS.has(product.id);
}

/**
 * Resuelve cualquier producto del catálogo. Un id de termo devuelve el termo;
 * un id desconocido cae al mate por defecto.
 */
export function resolveProduct(id: string | null | undefined): CatalogProduct {
  return getCatalogProduct(id ?? '') ?? getCatalogProduct(DEFAULT_MATE_MODEL)!;
}

/**
 * Compatibilidad con el motor de mates: si el id pertenece a otra familia,
 * devuelve el mate por defecto. Los consumidores nuevos usan resolveProduct.
 */
export function resolveMateModel(id: string | null | undefined): MateProduct {
  const p = getCatalogProduct(id ?? '');
  if (p && isMateProduct(p)) return p;
  return getProduct(DEFAULT_MATE_MODEL)!;
}

export function resolveThermoProduct(id: string | null | undefined): ThermoProduct {
  const p = getCatalogProduct(id ?? '');
  if (p && isThermoProduct(p)) return p;
  return getCatalogProduct(THERMO_MODEL_ID) as ThermoProduct;
}

export function resolveBoxProduct(id: string | null | undefined): BoxProduct {
  const p = getCatalogProduct(id ?? '');
  if (p && isBoxProduct(p)) return p;
  return getCatalogProduct(BOX_MODEL_ID) as BoxProduct;
}

export function resolveBoardProduct(id: string | null | undefined): BoardProduct {
  const p = getCatalogProduct(id ?? '');
  if (p && isBoardProduct(p)) return p;
  return getCatalogProduct(BOARD_MODEL_ID) as BoardProduct;
}

export function resolveMateBoxProduct(id: string | null | undefined): MateBoxProduct {
  const p = getCatalogProduct(id ?? '');
  if (p && isMateBoxProduct(p)) return p;
  return getCatalogProduct(MATEBOX_MODEL_ID) as MateBoxProduct;
}

/* -------------------------------------------------------------------------- */
/* Geometría de referencia de los mates                                       */
/* -------------------------------------------------------------------------- */

/** R_boca = D_int / 2 (x=1.00 ancla a la D_int vigente). */
export function bodyTopRadiusMm(product: MateProduct, intDiameterMm: number): number {
  return (product.shape.points[0]!.x * intDiameterMm) / 2;
}

/** Radio (mm) del perfil a una altura `yMm` desde la costura. */
export function radiusAtHeightMm(
  product: MateProduct,
  yMm: number,
  intDiameterMm: number,
): number {
  const pts = product.shape.points;
  const r = intDiameterMm / 2;
  const clamped = Math.min(Math.max(yMm, 0), product.shape.totalHeightMm);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    if (clamped >= a.y && clamped <= b.y) {
      const t = b.y === a.y ? 0 : (clamped - a.y) / (b.y - a.y);
      return (a.x + t * (b.x - a.x)) * r;
    }
  }
  return pts[pts.length - 1]!.x * r;
}

/** Radio máximo del perfil (encuadre de cámara / análisis visual). */
export function maxRadiusMm(product: MateProduct, intDiameterMm: number): number {
  const r = intDiameterMm / 2;
  return Math.max(...product.shape.points.map((p) => p.x)) * r;
}

/* -------------------------------------------------------------------------- */
/* Silueta SVG para las cards                                                 */
/* -------------------------------------------------------------------------- */

export interface Silhouette {
  path: string;
  viewBox: string;
  usedWidthPx: number;
}

function thermoSilhouette(product: ThermoProduct, width: number, height: number, pad: number): Silhouette {
  const t = product.thermo;
  const usableW = width - pad * 2;
  const usableH = height - pad * 2;
  const maxR = isQuencherGeometry(t.geometry)
    ? (t.maxRadiusMm ?? t.radiusMm * 1.87) // manija del vaso incluida
    : isBottleGeometry(t.geometry) || isMateThermoGeometry(t.geometry)
      ? t.radiusMm * 1.06 // sin manija lateral: el cuerpo manda
      : t.radiusMm * 1.32; // aire para la manija
  // El Quencher dibuja el sorbete por encima de la tapa: la silueta usa su
  // altura visual para que la punta no quede recortada.
  const visualTop = t.visualTopMm ?? t.totalHeightMm;
  const yPx = (y: number) => pad + (1 - y / visualTop) * usableH;
  const xPx = (x: number) => width / 2 + (x / maxR) * (usableW / 2);
  const r = t.radiusMm;
  const shoulder = t.bodyTopMm;

  if (t.geometry === 'sport') {
    const S = SPORT_MM_PER_UNIT;
    const rn = t.neckRadiusMm;
    const bodyH = t.bodyTopMm - t.baseBottomMm;
    const right: Array<[number, number]> = [
      [0, t.baseBottomMm],
      [r * 0.9, t.baseBottomMm],
    ];
    // Cuerpo acinturado: muestrea el mismo perfil que la malla 3D.
    for (let i = 0; i <= 20; i++) {
      const u = i / 20;
      right.push([
        (sportUnitRadiusAt(u) / SPORT_UNIT.radiusMax) * r,
        t.baseBottomMm + bodyH * u,
      ]);
    }
    // Cuello de acero y tapa negra.
    right.push(
      [rn, t.collarTopMm],
      [rn * 0.97, t.lidBottomMm],
      [rn * 0.93, t.lidTopMm],
      // Asa superior (arco macizo en la silueta).
      [rn * 1.02, t.lidBottomMm + 0.78 * S],
      [rn * 0.9, t.lidBottomMm + 0.98 * S],
      [rn * 0.55, t.lidBottomMm + 1.03 * S],
      [0, t.totalHeightMm],
    );
    const pts = [...right, ...right.slice(1, -1).reverse().map(([x, y]) => [-x, y] as [number, number])];
    const path = `M ${pts.map(([x, y]) => `${xPx(x).toFixed(2)},${yPx(y).toFixed(2)}`).join(' L ')} Z`;
    return { path, viewBox: `0 0 ${width} ${height}`, usedWidthPx: usableW };
  }

  if (t.geometry === 'recto') {
    const r = t.radiusMm;
    const yBody = t.bodyBottomMm;
    const yTop = t.bodyTopMm;
    // Base redondeada, pared recta y labio de acero que se curva hacia adentro.
    const right: Array<[number, number]> = [
      [0, t.baseBottomMm],
      [r * 0.686, t.baseBottomMm],
      [r * 0.838, t.baseBottomMm + 2.52],
      [r * 0.962, t.baseBottomMm + 10.44],
      [r, yBody],
      [r, yTop],
      [r * 1.033, yTop + 1.08],
      [r * 1.052, yTop + 3.24],
      [r * 1.005, t.totalHeightMm],
      [r * 0.62, t.totalHeightMm - 1.2],
      [0, t.totalHeightMm - 2.4],
    ];
    const pts = [
      ...right,
      ...right.slice(1, -1).reverse().map(([x, y]) => [-x, y] as [number, number]),
    ];
    const path = `M ${pts.map(([x, y]) => `${xPx(x).toFixed(2)},${yPx(y).toFixed(2)}`).join(' L ')} Z`;
    return { path, viewBox: `0 0 ${width} ${height}`, usedWidthPx: usableW };
  }

  if (t.geometry === 'clasico') {
    const r = t.radiusMm;
    // Unidades del prototipo: 1.12 u = radio máximo del cuerpo.
    const S = r / 1.12;
    const y0 = t.baseBottomMm;
    /* Perfil del spline del prototipo, muestreado a 20 tramos. x ya está
     * normalizado al radio máximo; y va en unidades desde la base. */
    const bodyProfile: ReadonlyArray<readonly [number, number]> = [
      [0.7679, 0.0],
      [0.8063, 0.0196],
      [0.86, 0.0522],
      [0.9077, 0.1101],
      [0.9505, 0.1912],
      [0.9863, 0.2992],
      [1.0014, 0.4476],
      [0.9911, 0.6468],
      [0.9683, 0.872],
      [0.9458, 1.0966],
      [0.9196, 1.3338],
      [0.8934, 1.5623],
      [0.8714, 1.758],
      [0.85, 1.9299],
      [0.8389, 2.0746],
      [0.8494, 2.1837],
      [0.8779, 2.2593],
      [0.9074, 2.3211],
      [0.9298, 2.3823],
      [0.9502, 2.4345],
      [0.9643, 2.47],
    ];
    const right: Array<[number, number]> = [[0, y0]];
    for (const [xr, yu] of bodyProfile) right.push([xr * r, y0 + yu * S]);
    // Virola de acero: banda exterior, borde superior y labio interior.
    right.push(
      [(1.095 / 1.12) * r, y0 + 2.48 * S],
      [(1.095 / 1.12) * r, y0 + 2.68 * S],
      [(1.075 / 1.12) * r, y0 + 2.7 * S],
      [(1.02 / 1.12) * r, y0 + 2.7 * S],
      [(1.0 / 1.12) * r, y0 + 2.67 * S],
      [(0.85 / 1.12) * r, y0 + 2.55 * S],
      [0, y0 + 2.51 * S],
    );
    const pts = [
      ...right,
      ...right.slice(1, -1).reverse().map(([x, y]) => [-x, y] as [number, number]),
    ];
    const path = `M ${pts.map(([x, y]) => `${xPx(x).toFixed(2)},${yPx(y).toFixed(2)}`).join(' L ')} Z`;
    return { path, viewBox: `0 0 ${width} ${height}`, usedWidthPx: usableW };
  }

  if (t.geometry === 'quencher') {
    // Unidades del prototipo: 1.06 u = radio del cilindro superior.
    const S = r / 1.06;
    const y0 = t.baseBottomMm;
    const upperBottom = t.bodyTopMm - 2.65 * S;
    const handleTop = t.bodyTopMm - 0.3 * S;
    const handleBot = upperBottom + 0.34 * S;
    const handleOuter = 1.84 * S;
    const lidR = 0.99 * 1.06 * S;
    const rimR = 1.064 * S;
    const strawTop = t.lidTopMm + (0.55 + 0.775) * S;
    const strawR = 0.068 * S;
    const pts: Array<[number, number]> = [
      [0, y0],
      [0.74 * S, y0],
      [0.74 * S, y0 + 0.12 * S],
      [0.84 * S, y0 + 1.72 * S],
      [1.06 * S, y0 + 1.86 * S],
      [1.06 * S, handleBot],
      // Manija como protuberancia cerrada sobre el costado derecho.
      [handleOuter, (handleTop + handleBot) / 2],
      [1.06 * S, handleTop],
      [1.06 * S, t.bodyTopMm],
      [rimR, t.collarTopMm],
      [lidR, t.lidBottomMm],
      [lidR, t.lidTopMm],
      [strawR, strawTop],
      [-strawR, strawTop],
      [-lidR, t.lidTopMm],
      [-lidR, t.lidBottomMm],
      [-rimR, t.collarTopMm],
      [-1.06 * S, t.bodyTopMm],
      [-1.06 * S, y0 + 1.86 * S],
      [-0.84 * S, y0 + 1.72 * S],
      [-0.74 * S, y0 + 0.12 * S],
      [-0.74 * S, y0],
    ];
    const path = `M ${pts.map(([x, y]) => `${xPx(x).toFixed(2)},${yPx(y).toFixed(2)}`).join(' L ')} Z`;
    return { path, viewBox: `0 0 ${width} ${height}`, usedWidthPx: usableW };
  }

  if (t.geometry === 'bowling') {
    const rn = t.neckRadiusMm;
    const capR = rn + 1.008;
    const right: Array<[number, number]> = [
      [0, t.baseBottomMm],
      [r * 0.78, t.baseBottomMm],
      [r, t.baseTopMm],
      [r, t.bodyTopMm],
    ];
    for (let i = 1; i <= 6; i++) {
      const s = i / 6;
      const ease = 0.5 - 0.5 * Math.cos(Math.PI * s);
      right.push([
        r - (r - rn) * Math.pow(ease, 0.92),
        t.bodyTopMm + (t.shoulderTopMm - t.bodyTopMm) * s,
      ]);
    }
    right.push(
      [rn, t.shoulderTopMm + 5.4],
      [rn + 0.54, t.shoulderTopMm + 10.8],
      [rn + 0.54, t.collarBottomMm],
      [capR, t.lidBottomMm],
      [capR, t.lidTopMm - 6.48],
      [capR * 0.7, t.lidTopMm],
      [0, t.lidTopMm],
    );
    const pts = [...right, ...right.slice(1, -1).reverse().map(([x, y]) => [-x, y] as [number, number])];
    const path = `M ${pts.map(([x, y]) => `${xPx(x).toFixed(2)},${yPx(y).toFixed(2)}`).join(' L ')} Z`;
    return { path, viewBox: `0 0 ${width} ${height}`, usedWidthPx: usableW };
  }

  const pts: Array<[number, number]> =
    t.geometry === 'system'
      ? [
          [-r * 0.99, t.baseBottomMm + 6],
          [-r * 0.99, t.bodyBottomMm],
          [-r, t.bodyBottomMm],
          [-r, shoulder],
          [-r * 0.85, t.shoulderTopMm],
          [-r * 0.82, t.lidBottomMm],
          [-r * 0.885, t.lidBottomMm],
          [-r * 0.82, t.lidBottomMm + 12.6],
          [-r * 0.593, t.lidTopMm],
          [0, t.lidTopMm],
          [r * 0.593, t.lidTopMm],
          [r * 0.82, t.lidBottomMm + 12.6],
          [r * 0.885, t.lidBottomMm],
          [r * 0.82, t.lidBottomMm],
          [r * 0.85, t.shoulderTopMm],
          [r, shoulder],
          [r, t.bodyBottomMm],
          [r * 0.99, t.bodyBottomMm],
          [r * 0.99, t.baseBottomMm + 6],
        ]
      : [
          [-r, t.baseBottomMm + 8],
          [-r, t.bodyBottomMm],
          [-r, shoulder],
          [-r * 0.72, t.shoulderTopMm],
          [-r * 0.72, t.collarTopMm],
          [-r * 0.92, t.lidBottomMm],
          [-r * 0.92, t.lidTopMm - 18],
          [-r * 0.62, t.lidTopMm],
          [0, t.lidTopMm],
          [r * 0.62, t.lidTopMm],
          [r * 0.92, t.lidTopMm - 18],
          [r * 0.92, t.lidBottomMm],
          [r * 0.72, t.collarTopMm],
          [r * 0.72, t.shoulderTopMm],
          [r, shoulder],
          [r, t.bodyBottomMm],
          [r, t.baseBottomMm + 8],
        ];
  const path = `M ${pts.map(([x, y]) => `${xPx(x).toFixed(2)},${yPx(y).toFixed(2)}`).join(' L ')} Z`;
  return { path, viewBox: `0 0 ${width} ${height}`, usedWidthPx: usableW };
}

function boxSilhouette(product: BoxProduct, width: number, height: number, pad: number): Silhouette {
  const b = product.box;
  const usableW = width - pad * 2;
  const usableH = height - pad * 2;
  const scale = Math.min(usableW / b.lidWidthMm, usableH / b.lidTopYMm);
  const xPx = (x: number) => width / 2 + x * scale;
  const yPx = (y: number) => height - pad - y * scale;
  const bodyHalf = b.widthMm / 2;
  const lidHalf = b.lidWidthMm / 2;
  const lidBottom = b.lidTopYMm - b.lidHeightMm;
  const pts: Array<[number, number]> = [
    [-bodyHalf, 0],
    [bodyHalf, 0],
    [bodyHalf, Math.min(b.heightMm, lidBottom)],
    [lidHalf, lidBottom],
    [lidHalf, b.lidTopYMm],
    [-lidHalf, b.lidTopYMm],
    [-lidHalf, lidBottom],
    [-bodyHalf, Math.min(b.heightMm, lidBottom)],
  ];
  const path = `M ${pts.map(([x, y]) => `${xPx(x).toFixed(2)},${yPx(y).toFixed(2)}`).join(' L ')} Z`;
  return { path, viewBox: `0 0 ${width} ${height}`, usedWidthPx: usableW };
}

/** Rectángulo redondeado en coordenadas SVG (centro, tamaño y radio). */
function roundedRectPath(
  cx: number,
  cy: number,
  w: number,
  h: number,
  r: number,
): string {
  const x = cx - w / 2;
  const y = cy - h / 2;
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  return [
    `M ${(x + rr).toFixed(2)},${y.toFixed(2)}`,
    `H ${(x + w - rr).toFixed(2)}`,
    `A ${rr.toFixed(2)},${rr.toFixed(2)} 0 0 1 ${(x + w).toFixed(2)},${(y + rr).toFixed(2)}`,
    `V ${(y + h - rr).toFixed(2)}`,
    `A ${rr.toFixed(2)},${rr.toFixed(2)} 0 0 1 ${(x + w - rr).toFixed(2)},${(y + h).toFixed(2)}`,
    `H ${(x + rr).toFixed(2)}`,
    `A ${rr.toFixed(2)},${rr.toFixed(2)} 0 0 1 ${x.toFixed(2)},${(y + h - rr).toFixed(2)}`,
    `V ${(y + rr).toFixed(2)}`,
    `A ${rr.toFixed(2)},${rr.toFixed(2)} 0 0 1 ${(x + rr).toFixed(2)},${y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

/** Tabla vista desde arriba: rectángulo redondeado 580 × 360. */
function boardSilhouette(product: BoardProduct, width: number, height: number, pad: number): Silhouette {
  const b = product.board;
  const usableW = width - pad * 2;
  const usableH = height - pad * 2;
  const scale = Math.min(usableW / b.widthMm, usableH / b.depthMm);
  const drawW = b.widthMm * scale;
  const drawH = b.depthMm * scale;
  const path = roundedRectPath(
    width / 2,
    height / 2,
    drawW,
    drawH,
    b.cornerRadiusMm * scale,
  );
  return { path, viewBox: `0 0 ${width} ${height}`, usedWidthPx: drawW };
}

/** Caja bolsa vista de frente: cuerpo, solapas, tapa y manija de tela. */
function mateboxSilhouette(
  product: MateBoxProduct,
  width: number,
  height: number,
  pad: number,
): Silhouette {
  const b = product.matebox;
  const layout = mateBoxLayout(b);
  const k = mateBoxDetailScale(b);
  const usableW = width - pad * 2;
  const usableH = height - pad * 2;
  const visualTopMm = mateBoxVisualTopMm(b);
  const visualWidthMm = b.widthMm + 2 * 3 * k;
  const scale = Math.min(usableW / visualWidthMm, usableH / visualTopMm);
  const cx = width / 2;
  const baseY = height - pad;
  const xPx = (x: number) => cx + x * scale;
  const yPx = (y: number) => baseY - y * scale;

  const half = b.widthMm / 2;
  const lidHalf = half + layout.lidOverhangXMm;
  const flapHalf = half + layout.flapThicknessMm;
  const lidTop = layout.lidTopYMm;
  const attach = Math.abs(layout.handlePoints[0]![0]);
  const shoulder = Math.abs(layout.handlePoints[2]![0]);
  const top = visualTopMm;

  const body = [
    `M ${xPx(-flapHalf).toFixed(2)},${yPx(0).toFixed(2)}`,
    `L ${xPx(flapHalf).toFixed(2)},${yPx(0).toFixed(2)}`,
    `L ${xPx(flapHalf).toFixed(2)},${yPx(b.heightMm - 3 * k).toFixed(2)}`,
    `L ${xPx(lidHalf).toFixed(2)},${yPx(b.heightMm).toFixed(2)}`,
    `L ${xPx(lidHalf).toFixed(2)},${yPx(lidTop).toFixed(2)}`,
    `L ${xPx(-lidHalf).toFixed(2)},${yPx(lidTop).toFixed(2)}`,
    `L ${xPx(-lidHalf).toFixed(2)},${yPx(b.heightMm).toFixed(2)}`,
    `L ${xPx(-flapHalf).toFixed(2)},${yPx(b.heightMm - 3 * k).toFixed(2)}`,
    'Z',
  ].join(' ');

  const handle = [
    `M ${xPx(-attach).toFixed(2)},${yPx(b.heightMm).toFixed(2)}`,
    `C ${xPx(-attach - 2 * k).toFixed(2)},${yPx(b.heightMm + 34 * k).toFixed(2)}`,
    `${xPx(-shoulder).toFixed(2)},${yPx(top).toFixed(2)}`,
    `${xPx(0).toFixed(2)},${yPx(top).toFixed(2)}`,
    `C ${xPx(shoulder).toFixed(2)},${yPx(top).toFixed(2)}`,
    `${xPx(attach + 2 * k).toFixed(2)},${yPx(b.heightMm + 34 * k).toFixed(2)}`,
    `${xPx(attach).toFixed(2)},${yPx(b.heightMm).toFixed(2)}`,
    `L ${xPx(attach - 3 * k).toFixed(2)},${yPx(b.heightMm).toFixed(2)}`,
    `C ${xPx(attach - 4 * k).toFixed(2)},${yPx(b.heightMm + 30 * k).toFixed(2)}`,
    `${xPx(21 * k).toFixed(2)},${yPx(top - 4 * k).toFixed(2)}`,
    `${xPx(0).toFixed(2)},${yPx(top - 4 * k).toFixed(2)}`,
    `C ${xPx(-21 * k).toFixed(2)},${yPx(top - 4 * k).toFixed(2)}`,
    `${xPx(-attach + 4 * k).toFixed(2)},${yPx(b.heightMm + 30 * k).toFixed(2)}`,
    `${xPx(-attach + 3 * k).toFixed(2)},${yPx(b.heightMm).toFixed(2)}`,
    'Z',
  ].join(' ');

  return {
    path: `${body} ${handle}`,
    viewBox: `0 0 ${width} ${height}`,
    usedWidthPx: visualWidthMm * scale,
  };
}

export function silhouetteOf(
  product: CatalogProduct,
  { width = 64, height = 80, pad = 6 }: { width?: number; height?: number; pad?: number } = {},
): Silhouette {
  if (isThermoProduct(product)) return thermoSilhouette(product, width, height, pad);
  if (isBoxProduct(product)) return boxSilhouette(product, width, height, pad);
  if (isBoardProduct(product)) return boardSilhouette(product, width, height, pad);
  if (isMateBoxProduct(product)) return mateboxSilhouette(product, width, height, pad);

  const shape = product.shape;
  const usableW = width - pad * 2;
  const usableH = height - pad * 2;

  const yPx = (yMm: number) => pad + (yMm / shape.totalHeightMm) * usableH;
  const maxRel = Math.max(
    ...CATALOG.filter(isMateProduct).flatMap((p) => p.shape.points.map((p2) => p2.x)),
  );
  const xPx = (x: number) => width / 2 + (x / maxRel) * (usableW / 2);

  const outline = shape.points;
  const right: string[] = [];
  const left: string[] = [];
  for (const p of outline) right.push(`${xPx(p.x).toFixed(2)},${yPx(p.y).toFixed(2)}`);
  for (const p of [...outline].reverse()) left.push(`${xPx(-p.x).toFixed(2)},${yPx(p.y).toFixed(2)}`);
  const path = `M ${[...right, ...left].join(' L ')} Z`;
  return { path, viewBox: `0 0 ${width} ${height}`, usedWidthPx: usableW };
}
