/* ============================================================================
 * MATERIAL DE CUERO COMPARTIDO — Imperial y Torpedo
 * ----------------------------------------------------------------------------
 * ÚNICA implementación del PBR del cuerpo de cuero para ambos modelos:
 *   · cuerpo liso ⇒ negro profundo + grano procedural en bumpMap;
 *   · cuerpo grabado ⇒ map (color + AO + luz rasante), bumpMap + displacementMap
 *     sobre la MISMA textura de altura (hundido físico), normalMap del relieve
 *     completo (bisel + grano) y roughnessMap que diferencia la superficie
 *     satinada (~0.65) del fondo mate (~0.95).
 *
 * El cuero se aísla del IBL del estudio (`envMapIntensity` bajo): la luz
 * envolvente lavaba el negro y rellenaba las sombras del surco. El contraste
 * rasante lo aporta una direccional dedicada de la escena.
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
  Vector2,
} from 'three';
import type { PbrMaterialParams } from '@/lib/color';
import {
  LEATHER_BODY_BUMP_SCALE_FACTOR,
  LEATHER_BODY_DISPLACEMENT_BIAS_FACTOR,
  leatherGrainCanvas,
  type LeatherBodyEngravingTargets,
} from '@/lib/leather-engraving';

/** La tesela de grano (1024²) se repite 6×4 en la UV del cuerpo, como el HTML. */
export const LEATHER_GRAIN_REPEAT_X = 6;
export const LEATHER_GRAIN_REPEAT_Y = 4;

/**
 * Fuerza del grano en el cuero liso. Es la MISMA constante adimensional del
 * prototipo (`bumpScale: 0.006`): un valor más alto convierte la superficie
 * negra en una mancha de ruido blando en vez de grano fino y definido.
 */
export const LEATHER_GRAIN_BUMP_SCALE = 0.006;

/**
 * Anisotropía de las texturas del cuerpo. Three la recorta al máximo real de
 * la GPU; el prototipo usa exactamente ese máximo para que el grabado no se
 * deshaga en mipmaps al mirar el cuerpo de perfil.
 */
export const LEATHER_BODY_TEXTURE_ANISOTROPY = 16;

/**
 * El cuero queda prácticamente fuera del IBL del estudio. El entorno suave
 * rellenaba los surcos y hacía que el negro se leyera como gris.
 */
export const LEATHER_BODY_ENV_MAP_INTENSITY = 0.08;

/** Fuerza del normal map en el material (el mapa ya codifica la pendiente). */
export const LEATHER_BODY_NORMAL_SCALE = 1;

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
  texture.anisotropy = LEATHER_BODY_TEXTURE_ANISOTROPY;
  grainTextureCache = texture;
  return texture;
}

function colorTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.anisotropy = LEATHER_BODY_TEXTURE_ANISOTROPY;
  return texture;
}

function dataTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.anisotropy = LEATHER_BODY_TEXTURE_ANISOTROPY;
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
    envMapIntensity: LEATHER_BODY_ENV_MAP_INTENSITY,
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
  const normalTexture = dataTexture(input.maps.normal);
  const depthMm = input.depth * input.depthMmPerUnit;

  return new MeshStandardMaterial({
    color: '#ffffff',
    map: colorTexture(input.maps.color),
    /* El bump conserva el factor adimensional del prototipo; el normalMap
     * aporta el bisel y el grano con pendiente real y nítida a cualquier zoom. */
    bumpMap: heightTexture,
    bumpScale: input.depth * LEATHER_BODY_BUMP_SCALE_FACTOR,
    normalMap: normalTexture,
    normalScale: new Vector2(LEATHER_BODY_NORMAL_SCALE, LEATHER_BODY_NORMAL_SCALE),
    displacementMap: heightTexture,
    displacementScale: depthMm,
    displacementBias: -depthMm * LEATHER_BODY_DISPLACEMENT_BIAS_FACTOR,
    roughnessMap: dataTexture(input.maps.roughness),
    roughness: 1,
    metalness: input.pbr.metalness,
    envMapIntensity: LEATHER_BODY_ENV_MAP_INTENSITY,
  });
}
