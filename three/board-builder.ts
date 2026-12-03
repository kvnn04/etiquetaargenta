/* ============================================================================
 * GEOMETRÍA DE LA TABLA DE ASADO
 * ----------------------------------------------------------------------------
 * Pieza planar de 580 × 360 × 35 mm con esquinas redondeadas (r24) y canaleta
 * perimetral antiderrame de 16 mm de ancho × 7.5 mm de profundidad. El área
 * interior (492 × 272 mm) es la superficie de grabado.
 *
 * Medidas del prototipo `simulador_3d_tabla_de_asado_.html` (1 u = 100 mm),
 * con el espesor comercial fijado en 35 mm.
 * ============================================================================ */

import * as THREE from 'three';
import type { BoardSpec } from '@/lib/catalog';
import { boardWoodById, type BoardWood, type BoardWoodId } from '@/lib/board';
import {
  CAMERA_FOV_DEG,
  TOP_VIEW_FIT_MARGIN,
  fitCameraDistanceMm,
} from '@/three/framing';

/**
 * Dirección de cámara del editor/visor: 3/4 elevada como el prototipo
 * (0, 4.4, 4.3) con 1 u = 100 mm, para leer el grabado sobre la tabla.
 */
export const BOARD_CAMERA_OFFSET_MM: readonly [number, number, number] = [0, 440, 430];

export interface BoardLayout {
  /** Base maciza hasta el piso de la canaleta. */
  baseHeightMm: number;
  /** Cara superior del borde y del área interior. */
  topYMm: number;
  /** Piso de la canaleta. */
  grooveFloorYMm: number;
  /** Plano del grabado (cara superior + ε). */
  printYMm: number;
}

export function boardLayout(spec: BoardSpec): BoardLayout {
  const baseHeightMm = Math.max(0, spec.thicknessMm - spec.grooveDepthMm);
  return {
    baseHeightMm,
    topYMm: spec.thicknessMm,
    grooveFloorYMm: baseHeightMm,
    /* 0.5 mm: la ficha usa una cámara lejana y el depth buffer no resuelve
     * 0.04 mm; sin este aire el grabado se entrevera con la madera. */
    printYMm: spec.thicknessMm + 0.5,
  };
}

export interface BoardFramingMm {
  centerYMm: number;
  maxRadiusMm: number;
  sphereRadiusMm: number;
}

/** Encuadre 3/4 del editor/visor: tabla completa. */
export function boardFramingMm(spec: BoardSpec): BoardFramingMm {
  const centerYMm = spec.thicknessMm / 2;
  const maxRadiusMm = Math.hypot(spec.widthMm / 2, spec.depthMm / 2);
  return {
    centerYMm,
    maxRadiusMm,
    sphereRadiusMm: Math.hypot(maxRadiusMm, spec.thicknessMm / 2),
  };
}

/**
 * Pose cenital de la ficha/Foto HD y de la vista "Ver grabado": cámara sobre
 * el centro de la tabla, con una inclinación mínima para conservar volumen.
 */
export function boardTopViewPoseMm(
  spec: BoardSpec,
  aspect: number,
  fovDeg = CAMERA_FOV_DEG,
): { target: [number, number, number]; position: [number, number, number]; distance: number } {
  const targetY = spec.thicknessMm;
  const distance = fitCameraDistanceMm(
    Math.hypot(spec.widthMm / 2, spec.depthMm / 2),
    aspect,
    fovDeg,
    TOP_VIEW_FIT_MARGIN,
  );
  return {
    target: [0, targetY, 0],
    position: [0, targetY + distance, distance * 0.002],
    distance,
  };
}

/* -------------------------------------------------------------------------- */
/* Geometrías                                                                 */
/* -------------------------------------------------------------------------- */

/** Rectángulo redondeado centrado en el origen (plano XY). */
export function roundedRectShape(widthMm: number, depthMm: number, radiusMm: number): THREE.Shape {
  const w = Math.max(0.01, widthMm);
  const h = Math.max(0.01, depthMm);
  const r = Math.max(0, Math.min(radiusMm, w / 2, h / 2));
  const x = -w / 2;
  const y = -h / 2;
  const s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function extrude(shape: THREE.Shape, depthMm: number): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, depthMm),
    bevelEnabled: false,
    curveSegments: 24,
  });
  // El shape vive en XY y se extruye en +Z; la pieza se acuesta con
  // rotation.x = -π/2 (el eje de extrusión pasa a +Y).
  geo.computeVertexNormals();
  return geo;
}

/** Base maciza: ocupa el piso de la canaleta (35 − 7.5 = 27.5 mm). */
export function boardBaseGeometry(spec: BoardSpec): THREE.ExtrudeGeometry {
  return extrude(
    roundedRectShape(spec.widthMm, spec.depthMm, spec.cornerRadiusMm),
    boardLayout(spec).baseHeightMm,
  );
}

/** Borde exterior: anillo entre el contorno y el borde exterior de la canaleta. */
export function boardFrameGeometry(spec: BoardSpec): THREE.ExtrudeGeometry {
  const layout = boardLayout(spec);
  const outer = roundedRectShape(spec.widthMm, spec.depthMm, spec.cornerRadiusMm);
  const grooveOuterW = spec.widthMm - 2 * spec.outerRimMm;
  const grooveOuterD = spec.depthMm - 2 * spec.outerRimMm;
  const grooveOuterR = Math.max(2, spec.cornerRadiusMm - spec.outerRimMm * 0.4);
  outer.holes.push(roundedRectShape(grooveOuterW, grooveOuterD, grooveOuterR));
  return extrude(outer, spec.thicknessMm - layout.baseHeightMm);
}

/** Área interior elevada (hasta la cara superior). */
export function boardInnerGeometry(spec: BoardSpec): THREE.ExtrudeGeometry {
  const layout = boardLayout(spec);
  return extrude(
    roundedRectShape(spec.innerWidthMm, spec.innerDepthMm, spec.innerCornerRadiusMm),
    spec.thicknessMm - layout.baseHeightMm,
  );
}

/* -------------------------------------------------------------------------- */
/* Textura de madera procedural                                               */
/* -------------------------------------------------------------------------- */

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

/**
 * Canvas de veta de madera (1024 × 640) con vetas onduladas y nudos. Se usa
 * como textura de las caras superiores y laterales; cada mesh ajusta su
 * repeat/offset para cubrir su propia huella.
 */
export function createBoardWoodCanvas(wood: BoardWoodId): HTMLCanvasElement {
  const cfg: BoardWood = boardWoodById(wood);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = cfg.hex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const rand = seededRandom(
    cfg.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 17),
  );

  // Vetas longitudinales: curvas suaves sobre el ancho de la tabla.
  for (let i = 0; i < 90; i++) {
    const y0 = rand() * canvas.height;
    const amp = 3 + rand() * 16;
    const phase = rand() * Math.PI * 2;
    const freq = 1.2 + rand() * 2.6;
    ctx.beginPath();
    for (let x = -20; x <= canvas.width + 20; x += 8) {
      const y = y0 + Math.sin((x / canvas.width) * Math.PI * freq + phase) * amp;
      if (x === -20) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = i % 3 === 0 ? cfg.grainDark : cfg.grainLight;
    ctx.globalAlpha = 0.055 + rand() * 0.12;
    ctx.lineWidth = 0.6 + rand() * 2.1;
    ctx.stroke();
  }

  // Nudos: elipses concéntricas oscuras.
  for (let k = 0; k < 5; k++) {
    const cx = rand() * canvas.width;
    const cy = rand() * canvas.height;
    const rw = 8 + rand() * 22;
    const rh = 3 + rand() * 7;
    for (let j = 0; j < 4; j++) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rw + j * 4, rh + j * 2, rand() * 0.4 - 0.2, 0, Math.PI * 2);
      ctx.strokeStyle = cfg.grainDark;
      ctx.globalAlpha = 0.12 - j * 0.02;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  // Poros finos.
  ctx.globalAlpha = 0.05;
  ctx.fillStyle = cfg.grainDark;
  for (let i = 0; i < 1100; i++) {
    ctx.fillRect(rand() * canvas.width, rand() * canvas.height, 1 + rand() * 2, 1);
  }
  ctx.globalAlpha = 1;
  return canvas;
}

export function boardWoodTexture(wood: BoardWoodId, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(createBoardWoodCanvas(wood));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}
