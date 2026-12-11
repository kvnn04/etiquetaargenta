/* ============================================================================
 * MATERIALES DEL DISEÑO TORPEDO — escena, Ficha HD y visor
 * ----------------------------------------------------------------------------
 * Cuerpo: convierte el canvas de `lib/torpedo-design` en texturas three con el
 * mismo pipeline en editor y exportación: map + bumpMap + displacementMap +
 * roughnessMap (grabado hundido del prototipo `Mate_torpedo-v3.html`).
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

/**
 * Material del CUERPO con el diseño horneado y el grabado HUNDIDO:
 *   · `map` trae el color base del cuero + AO + luz rasante.
 *   · `height` se usa como `bumpMap` y `displacementMap` (hundido físico).
 *   · `roughnessMap` diferencia el surco mate del cuero satinado.
 * `depthMmPerUnit` convierte la profundidad del prototipo (unidades) a mm del
 * Torpedo para que el desplazamiento tenga la misma escala relativa.
 */
export function createTorpedoBodyDesignMaterial(
  pbr: PbrMaterialParams,
  input: TorpedoBodyDesignRenderInput,
  depthMmPerUnit: number,
): MeshStandardMaterial {
  const colorCanvas = makeCanvas(TORPEDO_BODY_TEXTURE_W, TORPEDO_BODY_TEXTURE_H);
  const heightCanvas = makeCanvas(TORPEDO_BODY_TEXTURE_W, TORPEDO_BODY_TEXTURE_H);
  const roughnessCanvas = makeCanvas(TORPEDO_BODY_TEXTURE_W, TORPEDO_BODY_TEXTURE_H);
  composeTorpedoBodyDesign(
    { color: colorCanvas, height: heightCanvas, roughness: roughnessCanvas },
    input.canvas,
    input.config,
    pbr.color,
  );

  const heightTexture = dataTexture(heightCanvas);
  const depthMm = input.config.depth * depthMmPerUnit;

  return new MeshStandardMaterial({
    color: '#ffffff',
    map: colorTexture(colorCanvas),
    /* Bisel de superficie + hundido geométrico real (bias negativo). */
    bumpMap: heightTexture,
    bumpScale: input.config.depth * 1.65,
    displacementMap: heightTexture,
    displacementScale: depthMm,
    displacementBias: -depthMm * 0.92,
    roughnessMap: dataTexture(roughnessCanvas),
    roughness: 1,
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
    material.displacementMap,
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
    material.displacementMap,
    material.normalMap,
    material.aoMap,
    material.roughnessMap,
  ]);
  for (const texture of textures) texture?.dispose();
  material.dispose();
}
