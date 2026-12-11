/* ============================================================================
 * MATERIAL DE CUERO COMPARTIDO — Imperial y Torpedo
 * ----------------------------------------------------------------------------
 * ÚNICA implementación del PBR del cuerpo de cuero para ambos modelos:
 *   · cuerpo liso ⇒ negro profundo + grano procedural en bumpMap;
 *   · cuerpo grabado ⇒ map (color + AO + luz rasante), bumpMap + displacementMap
 *     sobre la MISMA textura de altura (hundido físico) y roughnessMap que
 *     diferencia la superficie satinada (~0.65) del fondo mate (~0.95).
 *
 * El desplazamiento usa `displacementBias = -displacementScale * 0.92` para que
 * el cuero intacto quede en su radio y el trazo se hunda hacia adentro.
 * ============================================================================ */

import {
  CanvasTexture,
  ClampToEdgeWrapping,
  MeshStandardMaterial,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import type { PbrMaterialParams } from '@/lib/color';
import {
  LEATHER_BODY_BUMP_SCALE_FACTOR,
  LEATHER_BODY_DISPLACEMENT_BIAS_FACTOR,
  leatherGrainCanvas,
  type LeatherBodyEngravingTargets,
} from '@/lib/leather-engraving';

/** La tesela de grano (512²) se repite 4×2 en la UV del cuerpo. */
export const LEATHER_GRAIN_REPEAT_X = 4;
export const LEATHER_GRAIN_REPEAT_Y = 2;

/**
 * Fuerza del grano en el cuero liso. Se calibra contra el bump del cuerpo
 * grabado (amplitud del grano × factor de bump) para que ambos se vean igual.
 */
export const LEATHER_GRAIN_BUMP_SCALE = 0.14;

let grainTextureCache: CanvasTexture | null = null;

/**
 * Textura de grano compartida para el cuero SIN diseño. Se crea una vez por
 * sesión; el material del cuerpo grabado compone el grano dentro de su propio
 * mapa de altura.
 */
export function leatherGrainBumpTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (grainTextureCache) return grainTextureCache;

  const texture = new CanvasTexture(leatherGrainCanvas());
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(LEATHER_GRAIN_REPEAT_X, LEATHER_GRAIN_REPEAT_Y);
  texture.colorSpace = NoColorSpace;
  texture.anisotropy = 8;
  grainTextureCache = texture;
  return texture;
}

function colorTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.anisotropy = 8;
  return texture;
}

function dataTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** Material del cuero liso: color del preset/HEX + grano compartido. */
export function createLeatherBodyMaterial(pbr: PbrMaterialParams): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: pbr.color,
    roughness: pbr.roughness,
    metalness: pbr.metalness,
    bumpMap: leatherGrainBumpTexture() ?? undefined,
    bumpScale: LEATHER_GRAIN_BUMP_SCALE,
  });
}

export interface EngravedLeatherBodyMaterialInput {
  pbr: PbrMaterialParams;
  maps: LeatherBodyEngravingTargets;
  /** Profundidad del slider (unidades del prototipo). */
  depth: number;
  /** Milímetros por unidad del modelo (Imperial `scaleY` / Torpedo `scale`). */
  depthMmPerUnit: number;
}

/**
 * Material del cuerpo grabado. El color base ya está horneado en `maps.color`;
 * la altura se comparte entre bump y displacement para que el bisel de
 * superficie y el hundimiento geométrico sean el mismo relieve.
 */
export function createEngravedLeatherBodyMaterial(
  input: EngravedLeatherBodyMaterialInput,
): MeshStandardMaterial {
  const heightTexture = dataTexture(input.maps.height);
  const depthMm = input.depth * input.depthMmPerUnit;

  return new MeshStandardMaterial({
    color: '#ffffff',
    map: colorTexture(input.maps.color),
    bumpMap: heightTexture,
    bumpScale: input.depth * LEATHER_BODY_BUMP_SCALE_FACTOR,
    displacementMap: heightTexture,
    displacementScale: depthMm,
    displacementBias: -depthMm * LEATHER_BODY_DISPLACEMENT_BIAS_FACTOR,
    roughnessMap: dataTexture(input.maps.roughness),
    roughness: 1,
    metalness: input.pbr.metalness,
  });
}
