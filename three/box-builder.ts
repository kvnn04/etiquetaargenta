/* ============================================================================
 * GEOMETRÍA DE LA CAJA DE PRESENTACIÓN MATERA
 * ----------------------------------------------------------------------------
 * Caja cerrada: cuerpo 260 × 160 × 118 mm + tapa 264 × 164 × 36 mm que vuela
 * 2 mm por lado y baja 32.8 mm de faldón sobre el cuerpo. La cara superior de
 * la tapa queda a 121.2 mm y es la superficie de estampado.
 *
 * Medidas del prototipo `simulador_3d_caja_de_presentacion.html` (1 u = 10 mm).
 * ============================================================================ */

import type { BoxSpec } from '@/lib/catalog';
import {
  CAMERA_FIT_MARGIN,
  CAMERA_FOV_DEG,
  TOP_VIEW_FIT_MARGIN,
  TOP_VIEW_OFFSET_MM,
  fitCameraDistanceMm,
} from '@/three/framing';

/** Aristas del cuerpo y de la tapa (mismos tonos del prototipo). */
export const BOX_EDGE_COLOR = '#2D2D30';
export const BOX_LID_EDGE_COLOR = '#3F3F46';

/**
 * Dirección de cámara de la vista general (editor/visor): 3/4 elevada ≈30°,
 * como el prototipo (24, 24, 34), para que la tapa estampada se lea de frente.
 * La dirección de los mates (≈9°) deja la tapa casi de canto.
 */
export const BOX_CAMERA_OFFSET_MM: readonly [number, number, number] = [0, 150, 260];

export interface BoxLayout {
  /** Centro del cuerpo (base Y=0). */
  bodyCenterYMm: number;
  /** Centro del panel superior de la tapa. */
  lidPlateCenterYMm: number;
  /** Centro del faldón de la tapa. */
  skirtCenterYMm: number;
  /** Alto visible del faldón (tapa menos panel). */
  skirtHeightMm: number;
  /** Y de la cara superior de la tapa. */
  lidTopYMm: number;
  /** Y del plano de estampado (cara superior + ε). */
  printYMm: number;
}

export function boxLayout(spec: BoxSpec): BoxLayout {
  const skirtHeightMm = Math.max(0, spec.lidHeightMm - spec.lidWallMm);
  const lidTopYMm = spec.lidTopYMm;
  return {
    bodyCenterYMm: spec.heightMm / 2,
    lidPlateCenterYMm: lidTopYMm - spec.lidWallMm / 2,
    skirtCenterYMm: lidTopYMm - spec.lidWallMm - skirtHeightMm / 2,
    skirtHeightMm,
    lidTopYMm,
    /* Mismo aire que la tabla: evita z-fighting en la ficha/Foto HD. */
    printYMm: lidTopYMm + 0.5,
  };
}

export interface BoxFramingMm {
  centerYMm: number;
  maxRadiusMm: number;
  sphereRadiusMm: number;
}

/** Encuadre 3/4 del editor/visor: caja completa, tapa incluida. */
export function boxFramingMm(spec: BoxSpec): BoxFramingMm {
  const centerYMm = spec.lidTopYMm / 2;
  const maxRadiusMm = Math.hypot(spec.lidWidthMm / 2, spec.lidDepthMm / 2);
  return {
    centerYMm,
    maxRadiusMm,
    sphereRadiusMm: Math.hypot(maxRadiusMm, spec.lidTopYMm / 2),
  };
}

/**
 * Pose cenital de la vista "Ver estampado" del editor: cámara sobre la tapa,
 * con la misma inclinación ≈15° del resto de las vistas de grabado. La ficha
 * usa `boxProductViewPoseMm` (3/4, caja parada).
 */
export function boxTopViewPoseMm(
  spec: BoxSpec,
  aspect: number,
  fovDeg = CAMERA_FOV_DEG,
): { target: [number, number, number]; position: [number, number, number]; distance: number } {
  const targetY = spec.lidTopYMm;
  const distance = fitCameraDistanceMm(
    Math.hypot(spec.lidWidthMm / 2, spec.lidDepthMm / 2),
    aspect,
    fovDeg,
    TOP_VIEW_FIT_MARGIN,
  );
  const [ox, oy, oz] = TOP_VIEW_OFFSET_MM;
  const len = Math.hypot(ox, oy, oz) || 1;
  return {
    target: [0, targetY, 0],
    position: [
      (ox / len) * distance,
      targetY + (oy / len) * distance,
      (oz / len) * distance,
    ],
    distance,
  };
}

/**
 * Pose 3/4 de la ficha/Foto HD: la caja queda apoyada sobre su base y la
 * cámara mira el frente y la tapa, con la misma dirección del editor/visor.
 * El encuadre usa la esfera envolvente completa (cuerpo + tapa).
 */
export function boxProductViewPoseMm(
  spec: BoxSpec,
  aspect: number,
  fovDeg = CAMERA_FOV_DEG,
): { target: [number, number, number]; position: [number, number, number]; distance: number } {
  const framing = boxFramingMm(spec);
  const distance = fitCameraDistanceMm(
    framing.sphereRadiusMm,
    aspect,
    fovDeg,
    CAMERA_FIT_MARGIN,
  );
  const [ox, oy, oz] = BOX_CAMERA_OFFSET_MM;
  const len = Math.hypot(ox, oy, oz) || 1;
  return {
    target: [0, framing.centerYMm, 0],
    position: [
      (ox / len) * distance,
      framing.centerYMm + (oy / len) * distance,
      (oz / len) * distance,
    ],
    distance,
  };
}
