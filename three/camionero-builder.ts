/* ============================================================================
 * MATE CAMIONERO — cuerpo de madera y virola SIN banda metálica
 * ----------------------------------------------------------------------------
 * Decisiones del titular:
 *   1. El cuerpo sigue el tamaño de la virola: D_ext escala TODO el cuerpo
 *      (como el Imperial); D_int solo manda la boca. La altura no cambia.
 *   2. La banda metálica se elimina: la madera ocupa su lugar y se ensancha
 *      suavemente hasta el borde de la virola.
 *   3. La virola conserva un aro metálico corto (5 mm) con la corona plana de
 *      grabado y una solapa inferior que apoya sobre la madera.
 *
 * La silueta de catálogo (`CAMIONERO_SHAPE`) se conserva como referencia: a
 * los diámetros por defecto (D_ext 123 / D_int 95) el cuerpo mide exactamente
 * lo mismo que antes hasta el hombro. Arriba del hombro, el perfil de madera
 * reemplaza al faldón metálico de 16 mm con una transición suave.
 *
 * Contratos que NO cambian:
 *   · Corona plana en `totalHeightMm + sealOverlapMm` (133 mm para el
 *     Camionero de 132 mm) → grabado, guías, cámara y ficha.
 *   · D_ext/D_int siguen siendo las medidas autoritativas.
 *   · El interior de madera de 90 mm sigue naciendo en la boca (D_int / 2).
 * ============================================================================ */

import { LatheGeometry, Vector2 } from 'three';
import type { MateProduct } from '@/lib/catalog';
import {
  DEFAULT_EXT_DIAMETER_MM,
  DEFAULT_INT_DIAMETER_MM,
  LATHE_SEGMENTS,
  LATHE_SEAM_PHI_START,
} from './visual-skeleton';

/** Altura visible del aro metálico de la virola (mm). */
export const CAMIONERO_VIROLA_RIM_MM = 5;
/** Altura de mundo donde termina la silueta de catálogo y empieza el hombro. */
export const CAMIONERO_SHOULDER_START_MM = 110;
/** Radio del borde inferior de la virola respecto de D_ext/2. */
const VIROLA_BOTTOM_INSET_RATIO = 0.985;
/** Ancho mínimo de la solapa metálica que apoya sobre la madera (mm). */
const MIN_METAL_LEDGE_MM = 0.8;

export interface CamioneroDimensions {
  /** Corona de grabado (totalHeight + sealOverlap). */
  topY: number;
  /** Borde inferior del aro metálico y borde superior de la madera. */
  bodyTopY: number;
  /** Alias explícito del apoyo de la virola sobre el cuerpo. */
  virolaBottomY: number;
  /** Altura del aro metálico (mm). */
  rimHeight: number;
  /** Altura donde la silueta de catálogo pasa a ser hombro de madera. */
  spliceY: number;
  /** Radio de la boca (D_int / 2). */
  rIn: number;
  /** Radio exterior de la virola (D_ext / 2). */
  rOut: number;
  /** Radio del borde inferior de la virola, enrasado con la madera. */
  rTop: number;
  /** Factor radial aplicado a la silueta de catálogo. */
  scaleR: number;
  /** Radio máximo de la panza. */
  rBelly: number;
  /** Radio del cuerpo al empezar el hombro. */
  rShoulder: number;
}

interface WorldProfilePoint {
  /** Altura de mundo (base en Y=0). */
  y: number;
  /** Factor x del catálogo (relativo a D_int/2 por defecto). */
  x: number;
}

/** Silueta del catálogo en coordenadas de mundo, ordenada de base a boca. */
function worldProfile(product: MateProduct): WorldProfilePoint[] {
  const h = product.shape.totalHeightMm;
  return product.shape.points
    .filter((p) => p.x > 0 && p.y >= 0 && p.y <= h)
    .map((p) => ({ y: h - p.y, x: p.x }))
    .sort((a, b) => a.y - b.y);
}

/** Interpola el factor x de la silueta a una altura de mundo. */
function profileFactorAtY(points: WorldProfilePoint[], y: number): number {
  if (points.length === 0) return 0;
  const first = points[0]!;
  if (y <= first.y) return first.x;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]!;
    const next = points[i]!;
    if (y <= next.y) {
      const span = next.y - prev.y;
      if (span <= 0) return next.x;
      const t = (y - prev.y) / span;
      return prev.x + (next.x - prev.x) * t;
    }
  }
  return points[points.length - 1]!.x;
}

/**
 * Dimensiones del Camionero para cada par D_ext/D_int. La altura de ficha se
 * mantiene y D_ext escala el cuerpo completo; D_int solo abre o cierra la boca.
 */
export function camioneroDimensions(
  product: MateProduct,
  intDiameterMm: number,
  extDiameterMm: number,
): CamioneroDimensions {
  const topY = product.shape.totalHeightMm + product.shape.sealOverlapMm;
  const rIn = intDiameterMm / 2;
  const rOut = extDiameterMm / 2;
  /* La silueta de catálogo se calibró con los diámetros por defecto: a ese par
   * el cuerpo mide exactamente lo mismo que el torno original. */
  const scaleR = rOut / (DEFAULT_EXT_DIAMETER_MM / 2);
  const profile = worldProfile(product);
  const rBelly =
    Math.max(...profile.map((p) => p.x)) *
    (DEFAULT_INT_DIAMETER_MM / 2) *
    scaleR;

  const rimHeight = CAMIONERO_VIROLA_RIM_MM;
  const virolaBottomY = topY - rimHeight;
  const spliceY = Math.min(
    CAMIONERO_SHOULDER_START_MM,
    Math.max(0, virolaBottomY - 2),
  );
  const rShoulder =
    profileFactorAtY(profile, spliceY) *
    (DEFAULT_INT_DIAMETER_MM / 2) *
    scaleR;
  /* El borde de la madera y el borde inferior de la virola comparten radio:
   * la solapa metálica nunca queda flotando ni deja una ranura. */
  const rTop = Math.max(rIn + MIN_METAL_LEDGE_MM, rOut * VIROLA_BOTTOM_INSET_RATIO);

  return {
    topY,
    bodyTopY: virolaBottomY,
    virolaBottomY,
    rimHeight,
    spliceY,
    rIn,
    rOut,
    rTop,
    scaleR,
    rBelly,
    rShoulder,
  };
}

/** Radio máximo real del conjunto (para encuadrar cámara y ficha). */
export function camioneroMaxRadiusMm(dims: CamioneroDimensions): number {
  return Math.max(dims.rOut, dims.rBelly);
}

/**
 * Cuerpo de madera: base plana, panza, cintura de catálogo y hombro suave que
 * muere enrasado con el borde inferior de la virola. Abierto arriba: la
 * solapa metálica y el interior de madera cierran la boca.
 */
export function buildCamioneroBodyGeometry(
  product: MateProduct,
  dims: CamioneroDimensions,
): LatheGeometry {
  const profile = worldProfile(product);
  const rFactor = (DEFAULT_INT_DIAMETER_MM / 2) * dims.scaleR;
  const points: Vector2[] = [new Vector2(0, 0)];

  for (const p of profile) {
    if (p.y > dims.spliceY) break;
    points.push(new Vector2(Math.max(0, p.x * rFactor), p.y));
  }

  /* Si la silueta no tiene un punto exacto en el empalme, se interpola para
   * que el hombro arranque sin escalón. */
  const last = points[points.length - 1]!;
  if (last.y < dims.spliceY) {
    points.push(
      new Vector2(
        Math.max(0, profileFactorAtY(profile, dims.spliceY) * rFactor),
        dims.spliceY,
      ),
    );
  }

  /* Hombro: curva de pendiente nula en ambos extremos (sin arista visible). */
  const flareSteps = 28;
  for (let i = 1; i <= flareSteps; i++) {
    const t = i / flareSteps;
    const smooth = t * t * (3 - 2 * t);
    const y = dims.spliceY + t * (dims.bodyTopY - dims.spliceY);
    const r = dims.rShoulder + (dims.rTop - dims.rShoulder) * smooth;
    points.push(new Vector2(Math.max(0, r), y));
  }

  return new LatheGeometry(points, LATHE_SEGMENTS, LATHE_SEAM_PHI_START);
}

/**
 * Virola del Camionero: aro metálico corto (sin banda). La malla aporta la
 * pared exterior y la solapa inferior; la corona plana sigue siendo la malla
 * compartida `buildVirolaTopGeometry` (grabado y guías).
 *
 * Perfil: solapa inferior (rIn → rTop) + pared exterior (rTop → rOut). Queda
 * abierta en el borde superior (lo cubre la corona) y en el borde interior
 * (lo cubre la pared de madera de la boca).
 */
export function buildCamioneroVirolaRimGeometry(
  dims: CamioneroDimensions,
): LatheGeometry {
  const profile = [
    new Vector2(dims.rIn, dims.virolaBottomY),
    new Vector2(dims.rTop, dims.virolaBottomY),
    new Vector2(dims.rOut, dims.topY),
  ];
  return new LatheGeometry(profile, LATHE_SEGMENTS, LATHE_SEAM_PHI_START);
}
