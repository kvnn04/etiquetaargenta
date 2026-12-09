/* ============================================================================
 * MATERIALES DEL DISEÑO TORPEDO — escena, Ficha HD y visor
 * ----------------------------------------------------------------------------
 * Cuerpo: convierte el canvas de `lib/torpedo-design` en texturas three con el
 * mismo pipeline en editor y exportación: map + bumpMap, bumpScale 0.014
 * (prototipo).
 * Banda: el diseño es SOLO relieve (Normal Map + AO/rugosidad). No hay map de
 * color: el color y el metalness salen del PBR de Materiales, y la rugosidad
 * de la superficie se conserva dividiendo por el valor del canal G. El archivo
 * nunca pinta negro sobre el metal: lo hundido se oscurece por oclusión.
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
  TORPEDO_BAND_AO_INTENSITY,
  TORPEDO_BAND_ROUGHNESS_SURFACE,
} from '@/lib/torpedo-band-engraving';
import { createBandReliefMaterial } from './band-relief-material';
import {
  composeTorpedoBodyDesign,
  TORPEDO_BODY_TEXTURE_H,
  TORPEDO_BODY_TEXTURE_W,
  type TorpedoBodyDesignRenderInput,
} from '@/lib/torpedo-design';

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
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

export function createTorpedoBodyDesignMaterial(
  pbr: PbrMaterialParams,
  input: TorpedoBodyDesignRenderInput,
): MeshStandardMaterial {
  const colorCanvas = makeCanvas(TORPEDO_BODY_TEXTURE_W, TORPEDO_BODY_TEXTURE_H);
  const bumpCanvas = makeCanvas(TORPEDO_BODY_TEXTURE_W, TORPEDO_BODY_TEXTURE_H);
  composeTorpedoBodyDesign(colorCanvas, bumpCanvas, input.canvas, input.config, pbr.color);

  return new MeshStandardMaterial({
    color: '#ffffff',
    map: colorTexture(colorCanvas),
    bumpMap: dataTexture(bumpCanvas),
    bumpScale: 0.014,
    roughness: pbr.roughness,
    metalness: pbr.metalness,
  });
}

/** Fuerza del Normal Map (el mapa ya codifica la pendiente física en mm). */
export const TORPEDO_BAND_NORMAL_SCALE = 1.25;

/**
 * Material de la BANDA con el diseño CINCELADO EN EL METAL. No hay mapa de
 * color: el albedo es el metal vigente (preset/HEX). El mapa de relieve
 * empaqueta la altura invertida en R y la rugosidad en G:
 *   · normalMap ⇒ biseles iluminados/sombreados;
 *   · aoMap (R) ⇒ el fondo del trazo recibe menos luz indirecta;
 *   · roughnessMap (G) ⇒ el fondo del trazo queda más opaco.
 * La rugosidad del material se compensa para que la superficie lisa conserve
 * exactamente el acabado PBR de Materiales. `polygonOffset` evita pelear Z con
 * el cono metálico que queda debajo.
 */
export function createTorpedoBandReliefMaterial(
  pbr: PbrMaterialParams,
  normalMap: CanvasTexture,
  reliefMap: CanvasTexture,
): MeshStandardMaterial {
  return createBandReliefMaterial(pbr, {
    normalMap,
    reliefMap,
    normalScale: TORPEDO_BAND_NORMAL_SCALE,
    aoMapIntensity: TORPEDO_BAND_AO_INTENSITY,
    roughnessSurface: TORPEDO_BAND_ROUGHNESS_SURFACE,
    /* Evita pelear Z con el cono metálico que queda debajo. */
    polygonOffset: true,
  });
}

export function setTorpedoDesignAnisotropy(
  material: MeshStandardMaterial,
  anisotropy: number,
): void {
  for (const texture of [
    material.map,
    material.bumpMap,
    material.normalMap,
    material.aoMap,
    material.roughnessMap,
  ]) {
    if (texture) {
      texture.anisotropy = anisotropy;
      texture.needsUpdate = true;
    }
  }
}

/** Libera los mapas del cuerpo y el material (sin duplicar el mapa compartido). */
export function disposeTorpedoDesignMaterial(material: MeshStandardMaterial): void {
  const textures = new Set([
    material.map,
    material.bumpMap,
    material.normalMap,
    material.aoMap,
    material.roughnessMap,
  ]);
  for (const texture of textures) texture?.dispose();
  material.dispose();
}
