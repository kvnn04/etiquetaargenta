/* ============================================================================
 * MATE TORPEDO — geometría y materiales del prototipo `Mate_torpedo.html`
 * ----------------------------------------------------------------------------
 * Piezas:
 *   1. Cuerpo ovoide de cuero que sube hasta el hombro (y = 0.64 u).
 *   2. Interior de calabaza.
 *   3. Banda metálica cónica: perfil interior continuo + cono exterior que
 *      recibe el grabado principal (sin corona plana).
 *   4. Base en cruz forrada, disco central y costuras de unión.
 *
 * Medidas FIJAS: 45 mm / 1.244 u (base Ø90), boca Ø64 y altura 98.75 mm.
 * No hay escalado por D_ext/D_int: el producto entero se construye con la
 * escala del prototipo, igual que la ficha y el visor.
 * ============================================================================ */

import {
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  LatheGeometry,
  MeshStandardMaterial,
  Matrix4,
  Quaternion,
  RepeatWrapping,
  Shape,
  SRGBColorSpace,
  Texture,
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
import {
  buildMetalBasePlateGeometry,
  buildMetalBaseRegatonsGeometry,
  buildMetalBaseTrimGeometry,
  metalBaseMetrics,
  type MetalBaseMetrics,
} from './metal-base';
import { createLeatherBodyMaterial } from './leather-body-material';
import {
  TORPEDO_UNIT,
  torpedoBodyRadiusAtY,
  torpedoDimensions,
  torpedoMaxRadiusMm,
  torpedoWorldR,
  torpedoWorldY,
  type TorpedoDimensions,
} from '@/lib/torpedo-geometry';

export {
  torpedoDimensions,
  torpedoMaxRadiusMm,
  type TorpedoDimensions,
};

/* -------------------------------------------------------------------------- */
/* 1. Cuerpo de cuero                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Subdivisión alta del cuerpo para el displacement del grabado hundido:
 * 160 pasos verticales × 320 segmentos radiales (misma malla del prototipo).
 */
const BODY_LATHE_STEPS = LEATHER_BODY_LATHE_STEPS;
const BODY_LATHE_SEGMENTS = LEATHER_BODY_LATHE_SEGMENTS;

export function buildTorpedoBodyGeometry(dims: TorpedoDimensions): LatheGeometry {
  /* Muestreo uniforme en Y: la UV vertical del lathe queda alineada con la
   * máscara del diseño de cuerpo (4096×2048) en todo el cuero, que termina en
   * el hombro (`bodyTopY`) debajo de la banda metálica. */
  const steps = BODY_LATHE_STEPS;
  const points: Vector2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = dims.bodyBottomY + t * (dims.bodyTopY - dims.bodyBottomY);
    points.push(new Vector2(Math.max(0, torpedoBodyRadiusAtY(dims, y)), y));
  }
  /* `phiStart = π`: la costura de la UV (u=0/1) queda en la parte TRASERA y el
   * centro del diseño (u=0.5) mira al usuario, igual que el prototipo. La base
   * en cruz tiene simetría de 90°, así que la máscara inferior sigue alineada. */
  const geometry = new LatheGeometry(points, BODY_LATHE_SEGMENTS, Math.PI);
  geometry.computeVertexNormals();
  return geometry;
}

/* -------------------------------------------------------------------------- */
/* 2. Interior de calabaza                                                    */
/* -------------------------------------------------------------------------- */

export function buildTorpedoGourdGeometry(dims: TorpedoDimensions): LatheGeometry {
  const yTopInner = dims.gourdTopY;
  const yBottomInner = dims.gourdBottomY;
  const rTopInner = torpedoWorldR(TORPEDO_UNIT.gourdMouthRadius);
  const points: Vector2[] = [
    new Vector2(torpedoWorldR(0.94), yTopInner),
    new Vector2(rTopInner, yTopInner),
  ];

  const steps = 48;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const angle = t * (Math.PI / 2);
    const y = yBottomInner + (yTopInner - yBottomInner) * Math.cos(angle);
    const r = rTopInner * Math.cos(angle) ** 0.62;
    points.push(new Vector2(Math.max(0, r), y));
  }

  const geometry = new LatheGeometry(points, 72);
  geometry.computeVertexNormals();
  return geometry;
}

/* -------------------------------------------------------------------------- */
/* 3. Banda metálica cónica (perfil + piel exterior de grabado)               */
/* -------------------------------------------------------------------------- */

/**
 * Perfil INTERIOR continuo de la banda del prototipo: brida inferior, cono
 * exterior y labio de la boca. Se construye en mm de mundo (base en Y=0) y la
 * malla usa doble cara porque el labio y la pared interior se ven desde la boca.
 */
export function buildTorpedoBandGeometry(dims: TorpedoDimensions): LatheGeometry {
  const profileUnits: ReadonlyArray<readonly [number, number]> = [
    [1.185, 0.635],
    [1.248, 0.635],
    [1.248, 0.667],
    [1.241, 0.671],
    [0.989, 1.155],
    [0.98, 1.19],
    [0.955, 1.21],
    [0.915, 1.21],
    [0.885, 1.186],
    [0.885, 1.14],
    [0.935, 1.14],
    [1.185, 0.635],
  ];
  const points = profileUnits.map(
    ([r, y]) => new Vector2(torpedoWorldR(r), torpedoWorldY(y)),
  );
  const geometry = new LatheGeometry(points, 96);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Piel EXTERIOR engravable: cono abierto independiente (como el prototipo),
 * del fin de la brida al inicio del labio. Conserva las UV cilíndricas de
 * `CylinderGeometry` (u recorre la circunferencia, v el alto de la banda): el
 * arte de la banda es una tira panorámica, no un diseño anular de virola.
 * `thetaStart = π` deja la costura de la UV atrás y el centro de la tira
 * (u = 0.5) mirando al frente, igual que el cuerpo de cuero.
 *
 * `radialOffsetMm` separa apenas la capa de grabado del metal para evitar
 * z-fighting (el material de grabado ya usa polygonOffset).
 */
export function buildTorpedoBandEngravingGeometry(
  dims: TorpedoDimensions,
  radialOffsetMm = 0,
): CylinderGeometry {
  const height = dims.bandEngravingTopY - dims.bandEngravingBaseY;
  const topR = dims.bandEngravingTopR + radialOffsetMm;
  const bottomR = dims.bandEngravingBaseR + radialOffsetMm;
  const geometry = new CylinderGeometry(
    topR,
    bottomR,
    height,
    256,
    64,
    true,
    Math.PI,
  );
  geometry.translate(0, dims.bandEngravingBaseY + height / 2, 0);
  geometry.computeVertexNormals();
  return geometry;
}

/* -------------------------------------------------------------------------- */
/* 4. Base en cruz + disco + costuras                                         */
/* -------------------------------------------------------------------------- */

export function buildTorpedoBaseGeometry(dims: TorpedoDimensions): BufferGeometry {
  const yTopContact = dims.baseTopContactY;
  const yBottom = 0;
  const thickness = dims.baseThickness;
  const bevelSize = 0.012 * dims.scale;
  const bevelThickness = 0.014 * dims.scale;
  const floorY = bevelSize;
  const rOuter = torpedoBodyRadiusAtY(dims, yTopContact);

  const shape = new Shape();
  shape.moveTo(0, floorY);
  shape.lineTo(rOuter, floorY);
  shape.lineTo(rOuter, yTopContact);

  const curveSteps = 36;
  for (let i = 1; i <= curveSteps; i++) {
    const t = i / curveSteps;
    const y = yTopContact + t * (yBottom - yTopContact);
    const rBody = Math.max(0.04 * dims.scale, torpedoBodyRadiusAtY(dims, y) - 0.012 * dims.scale);
    shape.lineTo(rBody, y);
  }
  shape.lineTo(0, floorY);

  const depth = Math.max(0.2, thickness - 2 * bevelThickness);
  const geometry = new ExtrudeGeometry(shape, {
    steps: 1,
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 3,
  });
  geometry.translate(0, 0, -depth / 2);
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
  if (!merged) throw new Error('No se pudo fusionar la base Torpedo');
  return merged;
}

/* -------------------------------------------------------------------------- */
/* 4b. Variantes de base metálica (con redonditos y en cruz sin ellos)        */
/* -------------------------------------------------------------------------- */

/**
 * Mismas piezas y cotas del prototipo que el Imperial, escaladas con el factor
 * radial fijo del Torpedo. La pata de cuero mide lo mismo en unidades, pero el
 * Torpedo es más chico (Ø90): fleje, tapa, collarines, aros y bolitas quedan
 * proporcionalmente a su tamaño.
 */
export type TorpedoBaseMetalMetrics = MetalBaseMetrics;

export function torpedoBaseMetalMetrics(
  dims: TorpedoDimensions,
  support: 'feet' | 'plate' = 'feet',
): TorpedoBaseMetalMetrics {
  return metalBaseMetrics({
    scaleR: dims.scale,
    legRadiusMm: torpedoBodyRadiusAtY(dims, dims.baseTopContactY),
    legHalfThicknessMm: dims.baseThickness / 2,
    support,
  });
}

/**
 * Variante sin redonditos: mismas piezas (fleje + tapa) pero apoya sobre la
 * cara inferior de la tapa metálica en lugar de las bolitas.
 */
export function torpedoCrossBaseMetrics(
  dims: TorpedoDimensions,
): TorpedoBaseMetalMetrics {
  return torpedoBaseMetalMetrics(dims, 'plate');
}

/**
 * Fleje cincelado de las variantes metálicas del Torpedo: las cuatro U se
 * unen con el mismo aro central que envuelve el nudo de cuero.
 */
export function buildTorpedoBaseTrimGeometry(
  dims: TorpedoDimensions,
): BufferGeometry {
  return buildMetalBaseTrimGeometry(
    torpedoBaseMetalMetrics(dims),
    dims.scale,
    dims.hubRadius,
  );
}

export function buildTorpedoBasePlateGeometry(
  dims: TorpedoDimensions,
): BufferGeometry {
  return buildMetalBasePlateGeometry(torpedoBaseMetalMetrics(dims), dims.scale);
}

export function buildTorpedoBaseRegatonsGeometry(
  dims: TorpedoDimensions,
): BufferGeometry {
  return buildMetalBaseRegatonsGeometry(torpedoBaseMetalMetrics(dims));
}

export function buildTorpedoHubGeometry(dims: TorpedoDimensions): CylinderGeometry {
  const geometry = new CylinderGeometry(dims.hubRadius, dims.hubRadius, dims.hubHeight, 36);
  geometry.translate(0, dims.hubHeight / 2, 0);
  return geometry;
}

function stitchPart(
  position: Vector3,
  tangent: Vector3,
  length: number,
  radius: number,
): BufferGeometry {
  const geometry = new CylinderGeometry(radius, radius, length, 8);
  const up = new Vector3(0, 1, 0);
  const quaternion = new Quaternion().setFromUnitVectors(up, tangent.clone().normalize());
  geometry.applyQuaternion(quaternion);
  geometry.translate(position.x, position.y, position.z);
  return geometry;
}

/** 24 costuras por pata + 5 del arco central; SIN pespunte vertical de cuerpo. */
export function buildTorpedoStitchesGeometry(dims: TorpedoDimensions): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const length = TORPEDO_UNIT.stitchLength * dims.scale;
  const radius = TORPEDO_UNIT.stitchRadius * dims.scale;
  const halfThick = dims.baseThickness / 2 + 0.011 * dims.scale;
  const hubRadius = dims.hubRadius;
  const yJunction = torpedoWorldY(TORPEDO_UNIT.baseJunction);
  const legAngle = Math.PI / 4;

  for (let leg = 0; leg < 4; leg++) {
    const angle = legAngle + leg * (Math.PI / 2);
    const rotation = new Matrix4().makeRotationY(angle);

    const unionStitches = 24;
    for (let s = 0; s < unionStitches; s++) {
      const t = (s + 0.5) / unionStitches;
      const y = dims.baseTopContactY + t * (yJunction - dims.baseTopContactY);
      const dy = 0.012 * dims.scale;
      const r = torpedoBodyRadiusAtY(dims, y) + 0.004 * dims.scale;
      const rNext = torpedoBodyRadiusAtY(dims, y - dy) + 0.004 * dims.scale;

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

    const thetaStart = Math.asin(Math.min(1, halfThick / hubRadius));
    const thetaEnd = Math.PI / 2 - thetaStart;
    const cornerStitches = 5;
    for (let s = 0; s < cornerStitches; s++) {
      const u = (s + 0.5) / cornerStitches;
      const theta = thetaStart + u * (thetaEnd - thetaStart);
      const rArc = hubRadius + 0.0045 * dims.scale;
      const p = new Vector3(rArc * Math.cos(theta), yJunction, rArc * Math.sin(theta));
      const tangent = new Vector3(-Math.sin(theta), 0, Math.cos(theta));
      p.applyMatrix4(rotation);
      tangent.applyMatrix4(rotation);
      parts.push(stitchPart(p, tangent, length, radius));
    }
  }

  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error('No se pudieron fusionar las costuras Torpedo');
  return merged;
}

/* -------------------------------------------------------------------------- */
/* Set completo                                                               */
/* -------------------------------------------------------------------------- */

export interface TorpedoGeometrySet {
  dims: TorpedoDimensions;
  body: LatheGeometry;
  gourd: LatheGeometry;
  band: LatheGeometry;
  bandEngraving: CylinderGeometry;
  base: BufferGeometry;
  hub: CylinderGeometry;
  stitches: BufferGeometry;
}

export function buildTorpedoGeometries(product: MateProduct): TorpedoGeometrySet {
  const dims = torpedoDimensions(product);
  return {
    dims,
    body: buildTorpedoBodyGeometry(dims),
    gourd: buildTorpedoGourdGeometry(dims),
    band: buildTorpedoBandGeometry(dims),
    bandEngraving: buildTorpedoBandEngravingGeometry(dims),
    base: buildTorpedoBaseGeometry(dims),
    hub: buildTorpedoHubGeometry(dims),
    stitches: buildTorpedoStitchesGeometry(dims),
  };
}

/* -------------------------------------------------------------------------- */
/* Materiales                                                                 */
/* -------------------------------------------------------------------------- */

let torpedoGourdTextureCache: Texture | null = null;

/** Interior de calabaza curada del prototipo. */
export function torpedoGourdTexture(): Texture | null {
  if (typeof document === 'undefined') return null;
  if (torpedoGourdTextureCache) return torpedoGourdTextureCache;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#96613d');
  grad.addColorStop(0.5, '#7c4c2d');
  grad.addColorStop(1, '#5a341c');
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
  torpedoGourdTextureCache = texture;
  return texture;
}

/** Cuero: mismo pipeline compartido que el Imperial. */
export function createTorpedoLeatherMaterial(pbr: PbrMaterialParams): MeshStandardMaterial {
  return createLeatherBodyMaterial(pbr);
}

export function createTorpedoGourdMaterial(): MeshStandardMaterial {
  return new MeshStandardMaterial({
    map: torpedoGourdTexture() ?? undefined,
    color: new Color('#764628'),
    roughness: 0.82,
    metalness: 0.02,
    side: DoubleSide,
  });
}

/** Banda metálica: PBR de la virola (preset o HEX), doble cara para el labio. */
export function createTorpedoBandMaterial(pbr: PbrMaterialParams): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: new Color(pbr.color),
    roughness: pbr.roughness,
    metalness: pbr.metalness,
    side: DoubleSide,
  });
}

/** Piel exterior de la banda: metal de una cara, sin tapas (cono abierto). */
export function createTorpedoBandOuterMaterial(pbr: PbrMaterialParams): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: new Color(pbr.color),
    roughness: pbr.roughness,
    metalness: pbr.metalness,
  });
}

export function createTorpedoStitchMaterial(): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: new Color('#d6c7b2'),
    roughness: 0.65,
    metalness: 0.04,
  });
}
