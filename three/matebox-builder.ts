/* ============================================================================
 * GEOMETRÍA DE LA CAJA BOLSA MATE
 * ----------------------------------------------------------------------------
 * Caja de cartón con solapas laterales, tapa con ranuras troqueladas y manija
 * de tela. El diseño vive SOLO en la cara frontal (+Z).
 *
 * Las medidas del prototipo `caja_mate_15x15x15_3d.html` (1 unidad = 10 mm) se
 * escalan con el ancho de cada spec: la caja de 21 cm conserva las proporciones
 * de manija, solapas y troquel. La base queda apoyada en Y=0.
 * ============================================================================ */

import * as THREE from 'three';
import type { MateBoxSpec } from '@/lib/catalog';
import { mateBoxLayout, mateBoxVisualTopMm, type MateBoxLayout } from '@/lib/matebox';
import {
  CAMERA_FOV_DEG,
  TOP_VIEW_FIT_MARGIN,
  fitCameraDistanceMm,
} from '@/three/framing';

/** 1 unidad del prototipo = 10 mm. */
export const MATEBOX_MM_PER_UNIT = 10;

/** Dirección 3/4 del editor/visor (prototipo 22,16,26 relativo al cubo). */
export const MATEBOX_CAMERA_OFFSET_MM: readonly [number, number, number] = [220, 150, 260];

export type { MateBoxLayout };

export interface MateBoxFramingMm {
  centerYMm: number;
  maxRadiusMm: number;
  sphereRadiusMm: number;
}

/** Encuadre 3/4 del editor/visor: cuerpo, solapas y manija completa. */
export function mateboxFramingMm(spec: MateBoxSpec): MateBoxFramingMm {
  const visualTopMm = mateBoxVisualTopMm(spec);
  const centerYMm = visualTopMm / 2;
  const maxRadiusMm = Math.hypot(spec.widthMm / 2 + 3, spec.depthMm / 2 + 3);
  return {
    centerYMm,
    maxRadiusMm,
    sphereRadiusMm: Math.hypot(maxRadiusMm, centerYMm),
  };
}

/**
 * Pose frontal de la ficha/Foto HD: cámara casi de frente a la cara impresa,
 * con la caja y la manija completas como referencia.
 */
export function mateboxFrontViewPoseMm(
  spec: MateBoxSpec,
  aspect: number,
  fovDeg = CAMERA_FOV_DEG,
): { target: [number, number, number]; position: [number, number, number]; distance: number } {
  const visualTopMm = mateBoxVisualTopMm(spec);
  const targetY = visualTopMm / 2;
  const radius = Math.hypot(spec.widthMm / 2 + 3, visualTopMm / 2);
  const distance = fitCameraDistanceMm(radius, aspect, fovDeg, TOP_VIEW_FIT_MARGIN);
  return {
    target: [0, targetY, 0],
    position: [0, targetY + distance * 0.08, distance + spec.depthMm / 2],
    distance,
  };
}

/* -------------------------------------------------------------------------- */
/* Geometrías                                                                 */
/* -------------------------------------------------------------------------- */

/** Curva de la manija del prototipo (CatmullRom). */
export function mateBoxHandleCurve(spec: MateBoxSpec): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(
    mateBoxLayout(spec).handlePoints.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  );
}

/** Cinta de tela extruida a lo largo de la curva. */
export function mateBoxHandleGeometry(spec: MateBoxSpec): THREE.ExtrudeGeometry {
  const layout = mateBoxLayout(spec);
  const rW = layout.handleHalfWidthMm;
  const rT = layout.handleHalfThicknessMm;
  const ribbon = new THREE.Shape();
  ribbon.moveTo(-rW, -rT);
  ribbon.lineTo(rW, -rT);
  ribbon.lineTo(rW, rT);
  ribbon.lineTo(-rW, rT);
  ribbon.closePath();
  const geo = new THREE.ExtrudeGeometry(ribbon, {
    steps: 64,
    bevelEnabled: false,
    extrudePath: mateBoxHandleCurve(spec),
  });
  geo.computeVertexNormals();
  return geo;
}

/* -------------------------------------------------------------------------- */
/* Textura de la tela de la manija                                            */
/* -------------------------------------------------------------------------- */

/**
 * Trama de tela del prototipo (128²): franjas horizontales oscuras y verticales
 * claras sobre blanco; el material la multiplica por el color de la manija.
 */
export function createMateBoxFabricCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let y = 0; y < 128; y += 4) ctx.fillRect(0, y, 128, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let x = 0; x < 128; x += 6) ctx.fillRect(x, 0, 2, 128);
  return canvas;
}

export function mateBoxFabricTexture(): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(createMateBoxFabricCanvas());
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 30);
  tex.anisotropy = 4;
  return tex;
}
