/* ============================================================================
 * MATERIALES DEL DISEÑO IMPERIAL — ÚNICA FUENTE para editor y Ficha HD
 * ----------------------------------------------------------------------------
 * Los compositores de `lib/imperial-design` devuelven el color del cuerpo y el
 * relieve de la banda. Este módulo los convierte en texturas three con el
 * MISMO pipeline para la escena y la exportación:
 *   · CUERPO: `map` con el HEX de Materiales horneado + `bumpMap` del trazo.
 *   · BANDA: sin `map` de color; `normalMap`, `aoMap` y `roughnessMap` con el
 *     relieve. El albedo, el brillo y el metalness salen del PBR de Materiales,
 *     así que el archivo NUNCA pinta negro sobre el metal.
 * El material del cuerpo solo se usa en la malla `body`; la base y el disco
 * conservan el cuero liso. El de la banda solo se usa en la malla `band`; la
 * virola conserva el metal del preset.
 * ============================================================================ */

import {
  CanvasTexture,
  ClampToEdgeWrapping,
  DoubleSide,
  MeshStandardMaterial,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import type { PbrMaterialParams } from '@/lib/color';
import {
  composeImperialBodyDesign,
  IMPERIAL_BODY_TEXTURE_H,
  IMPERIAL_BODY_TEXTURE_W,
  IMPERIAL_BAND_TEXTURE_H,
  IMPERIAL_BAND_TEXTURE_W,
  type ImperialBandDesignConfig,
  type ImperialBandDesignRenderInput,
  type ImperialBodyDesignConfig,
  type ImperialBodyDesignRenderInput,
} from '@/lib/imperial-design';
import {
  composeImperialBandReliefMaps,
  IMPERIAL_BAND_AO_INTENSITY,
  IMPERIAL_BAND_ROUGHNESS_SURFACE,
} from '@/lib/imperial-band-engraving';
import type { ImperialBandMetrics } from './imperial-builder';
import { createBandReliefMaterial } from './band-relief-material';

/** Fuerza del Normal Map (misma referencia que el relieve del Torpedo). */
export const IMPERIAL_BAND_NORMAL_SCALE = 1.25;

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Textura de color con el acabado sRGB y anisotropía razonable. */
function colorTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** Textura de datos (altura/relieve): sin conversión sRGB. */
function dataTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.anisotropy = 8;
  return texture;
}

/**
 * Material del CUERPO con el diseño horneado. `color` queda blanco porque el
 * mapa ya trae el color base del cuero; roughness/metalness siguen al preset.
 */
export function createImperialBodyDesignMaterial(
  pbr: PbrMaterialParams,
  input: ImperialBodyDesignRenderInput,
): MeshStandardMaterial {
  const colorCanvas = makeCanvas(IMPERIAL_BODY_TEXTURE_W, IMPERIAL_BODY_TEXTURE_H);
  const bumpCanvas = makeCanvas(IMPERIAL_BODY_TEXTURE_W, IMPERIAL_BODY_TEXTURE_H);
  composeImperialBodyDesign(colorCanvas, bumpCanvas, input.canvas, input.config, pbr.color);

  return new MeshStandardMaterial({
    color: '#ffffff',
    map: colorTexture(colorCanvas),
    bumpMap: dataTexture(bumpCanvas),
    bumpScale: 0.28,
    roughness: pbr.roughness,
    metalness: pbr.metalness,
  });
}

/**
 * Material de la BANDA con la imagen CINCELADA EN EL METAL. No hay mapa de
 * color: el albedo es el metal vigente (preset/HEX). El mapa de relieve
 * empaqueta la altura invertida en R y la rugosidad en G. El acabado del panel
 * (`cincelado` / `relieve`) solo cambia la intensidad del AO y la rugosidad del
 * fondo; nunca tiñe el metal.
 */
export function createImperialBandDesignMaterial(
  pbr: PbrMaterialParams,
  input: ImperialBandDesignRenderInput,
  metrics: ImperialBandMetrics,
): MeshStandardMaterial {
  const reliefCanvas = makeCanvas(IMPERIAL_BAND_TEXTURE_W, IMPERIAL_BAND_TEXTURE_H);
  const normalCanvas = makeCanvas(IMPERIAL_BAND_TEXTURE_W, IMPERIAL_BAND_TEXTURE_H);
  composeImperialBandReliefMaps(
    { height: reliefCanvas, normal: normalCanvas },
    input.canvas,
    input.config,
    metrics.circumferenceMm,
    metrics.slantMm,
  );

  const reliefTexture = dataTexture(reliefCanvas);
  const normalTexture = dataTexture(normalCanvas);

  return createBandReliefMaterial(pbr, {
    normalMap: normalTexture,
    reliefMap: reliefTexture,
    normalScale: IMPERIAL_BAND_NORMAL_SCALE,
    aoMapIntensity: IMPERIAL_BAND_AO_INTENSITY[input.config.finish],
    roughnessSurface: IMPERIAL_BAND_ROUGHNESS_SURFACE[input.config.finish],
    /* La banda es un lathe cerrado: las caras internas también se ven. */
    side: DoubleSide,
  });
}

/** Fuerza la anisotropía máxima de la GPU en las texturas del material. */
export function setImperialDesignAnisotropy(
  material: MeshStandardMaterial,
  anisotropy: number,
): void {
  const textures = new Set([
    material.map,
    material.bumpMap,
    material.normalMap,
    material.aoMap,
    material.roughnessMap,
  ]);
  for (const texture of textures) {
    if (texture) {
      texture.anisotropy = anisotropy;
      texture.needsUpdate = true;
    }
  }
}

/** Libera texturas + material (el material solo NO libera sus mapas). */
export function disposeImperialDesignMaterial(material: MeshStandardMaterial): void {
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

export type { ImperialBandDesignConfig, ImperialBodyDesignConfig };
