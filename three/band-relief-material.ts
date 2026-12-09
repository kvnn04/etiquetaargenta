/* ============================================================================
 * MATERIAL DE RELIEVE DE BANDA METÁLICA — Torpedo e Imperial
 * ----------------------------------------------------------------------------
 * ÚNICA implementación del material que convierte los mapas de relieve en el
 * PBR del metal:
 *   · normalMap ⇒ biseles iluminados/sombreados;
 *   · aoMap (R) ⇒ el fondo del trazo recibe menos luz indirecta;
 *   · roughnessMap (G) ⇒ el fondo del trazo queda más opaco.
 * El color y el metalness salen SIEMPRE del PBR de Materiales. La rugosidad se
 * compensa para que la superficie lisa conserve el acabado original: la textura
 * trae `roughnessSurface` en G y el material divide por ese valor.
 * ============================================================================ */

import {
  Color,
  MeshStandardMaterial,
  Vector2,
  type Side,
  type Texture,
} from 'three';
import type { PbrMaterialParams } from '@/lib/color';

export interface BandReliefMaterialOptions {
  /** Normal Map (datos tangentes, sin sRGB). */
  normalMap: Texture;
  /** Mapa empaquetado: R = altura (AO), G = rugosidad. */
  reliefMap: Texture;
  /** Intensidad del AO en las zonas hundidas. */
  aoMapIntensity: number;
  /** Valor de rugosidad del canal G en la superficie lisa. */
  roughnessSurface: number;
  /** Fuerza del Normal Map (1.25 en el relieve del Torpedo). */
  normalScale: number;
  /** Doble cara para lathes cerrados; por defecto, una cara. */
  side?: Side;
  /** Evita pelear Z cuando la banda se superpone a otro cono. */
  polygonOffset?: boolean;
}

/**
 * Material PBR del metal con el relieve aplicado. No tiene `map`: el albedo es
 * el color vigente de Materiales, nunca el archivo de grabado.
 */
export function createBandReliefMaterial(
  pbr: PbrMaterialParams,
  options: BandReliefMaterialOptions,
): MeshStandardMaterial {
  const surface = Math.min(1, Math.max(1e-3, options.roughnessSurface));
  return new MeshStandardMaterial({
    color: new Color(pbr.color),
    /* El roughnessMap multiplica por `surface` en la superficie: dividir acá
     * deja la superficie en el roughness PBR original (hasta el tope de 1). */
    roughness: Math.min(1, pbr.roughness / surface),
    metalness: pbr.metalness,
    normalMap: options.normalMap,
    normalScale: new Vector2(options.normalScale, options.normalScale),
    aoMap: options.reliefMap,
    aoMapIntensity: options.aoMapIntensity,
    roughnessMap: options.reliefMap,
    ...(options.side !== undefined ? { side: options.side } : {}),
    ...(options.polygonOffset
      ? { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }
      : {}),
  });
}
