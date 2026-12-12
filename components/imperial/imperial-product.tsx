'use client';

/* ============================================================================
 * PRODUCTO IMPERIAL — mallas compartidas por el editor y el visor del cliente
 * ----------------------------------------------------------------------------
 * Sustituye SOLO la geometría del mate Imperial por el diseño del prototipo:
 * cuero + costuras, banda y virola metálica, interior de calabaza y base en
 * cruz. Los materiales de cuerpo y metal siguen saliendo de los presets/HEX
 * del editor (`resolveBodyPbr` / `resolveVirolaPbr`), así que la tarjeta de
 * colores, el quemado adaptativo, el grabado y las guías no cambian.
 * ============================================================================ */

import { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import {
  isImperialCrossBaseProduct,
  isImperialMetalBaseProduct,
  type MateProduct,
} from '@/lib/catalog';
import type {
  ImperialBandDesignRenderInput,
  ImperialBodyDesignRenderInput,
} from '@/lib/imperial-design';
import {
  buildImperialBasePlateGeometry,
  buildImperialBaseRegatonsGeometry,
  buildImperialBaseTrimGeometry,
  buildImperialCrossBaseTrimGeometry,
  buildImperialGeometries,
  createImperialGourdMaterial,
  createImperialLeatherMaterial,
  createImperialMetalMaterial,
  createImperialStitchMaterial,
  imperialBandMetrics,
} from '@/three/imperial-builder';
import {
  createImperialBandDesignMaterial,
  createImperialBodyDesignMaterial,
  disposeImperialDesignMaterial,
  setImperialDesignAnisotropy,
} from '@/three/imperial-design-material';

export interface ImperialProductViewProps {
  product: MateProduct;
  intDiameterMm: number;
  extDiameterMm: number;
  bodyColor: string;
  bodyRoughness: number;
  bodyMetalness: number;
  metalColor: string;
  metalRoughness: number;
  metalMetalness: number;
  /** Diseño de sesión del cuerpo de cuero (null ⇒ cuero liso). */
  bodyDesign?: ImperialBodyDesignRenderInput | null;
  /** Diseño de sesión de la banda metálica (null ⇒ banda lisa). */
  bandDesign?: ImperialBandDesignRenderInput | null;
}

export default function ImperialProductView({
  product,
  intDiameterMm,
  extDiameterMm,
  bodyColor,
  bodyRoughness,
  bodyMetalness,
  metalColor,
  metalRoughness,
  metalMetalness,
  bodyDesign = null,
  bandDesign = null,
}: ImperialProductViewProps) {
  /* Una sola reconstrucción por par D_ext/D_int (el auto-giro y la órbita no
   * tocan la geometría); los materiales se re-crean solo si cambia el color. */
  const geometry = useMemo(
    () => buildImperialGeometries(product, intDiameterMm, extDiameterMm),
    [product, intDiameterMm, extDiameterMm],
  );
  const bandMetrics = useMemo(() => imperialBandMetrics(geometry.dims), [geometry]);
  /* Variantes de base metálica: fleje y tapa extra; los regatones sólo existen
   * en la variante con redonditos y el aro del nudo sólo en la variante en
   * cruz. El Imperial original conserva exactamente sus 7 mallas. */
  const metalBase = useMemo(() => {
    const withFeet = isImperialMetalBaseProduct(product);
    const crossBase = isImperialCrossBaseProduct(product);
    if (!withFeet && !crossBase) return null;
    return {
      trim: crossBase
        ? buildImperialCrossBaseTrimGeometry(geometry.dims)
        : buildImperialBaseTrimGeometry(geometry.dims),
      plate: buildImperialBasePlateGeometry(geometry.dims),
      regatons: withFeet ? buildImperialBaseRegatonsGeometry(geometry.dims) : null,
    };
  }, [product, geometry]);

  const leather = useMemo(
    () =>
      createImperialLeatherMaterial({
        color: bodyColor,
        roughness: bodyRoughness,
        metalness: bodyMetalness,
      }),
    [bodyColor, bodyRoughness, bodyMetalness],
  );
  const metal = useMemo(
    () =>
      createImperialMetalMaterial({
        color: metalColor,
        roughness: metalRoughness,
        metalness: metalMetalness,
      }),
    [metalColor, metalRoughness, metalMetalness],
  );
  /* Los diseños se hornean en materiales dedicados: el cuerpo no tiñe la base
   * y la banda no tiñe la virola. Cada cambio de ajuste re-compone el mapa. */
  const bodyDesignMaterial = useMemo(
    () =>
      bodyDesign
        ? createImperialBodyDesignMaterial(
            { color: bodyColor, roughness: bodyRoughness, metalness: bodyMetalness },
            bodyDesign,
            geometry.dims.scaleY,
          )
        : null,
    [bodyDesign, bodyColor, bodyRoughness, bodyMetalness, geometry],
  );
  const bandDesignMaterial = useMemo(
    () =>
      bandDesign
        ? createImperialBandDesignMaterial(
            { color: metalColor, roughness: metalRoughness, metalness: metalMetalness },
            bandDesign,
            bandMetrics,
          )
        : null,
    [bandDesign, metalColor, metalRoughness, metalMetalness, bandMetrics],
  );

  /* Al cambiar un slider el material anterior deja de usarse. El efecto
   * conserva SOLO el vigente y libera sus texturas; el patrón "anterior ≠
   * actual" evita que el doble montaje de StrictMode dispare el material vivo.
   * El compositor se ejecuta una vez por cambio de ajuste. */
  /* Nitidez del cuerpo en ángulos rasantes: el prototipo sube TODAS las
   * texturas del cuero a la anisotropía máxima de la GPU. Sin esto el grano
   * y el bisel del grabado colapsan en mipmaps al mirar el mate de perfil. */
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    if (!bodyDesignMaterial) return;
    setImperialDesignAnisotropy(bodyDesignMaterial, gl.capabilities.getMaxAnisotropy());
  }, [bodyDesignMaterial, gl]);

  const previousBodyMaterial = useRef<ReturnType<typeof createImperialBodyDesignMaterial> | null>(null);
  useEffect(() => {
    const previous = previousBodyMaterial.current;
    if (previous && previous !== bodyDesignMaterial) disposeImperialDesignMaterial(previous);
    previousBodyMaterial.current = bodyDesignMaterial;
  }, [bodyDesignMaterial]);

  const previousBandMaterial = useRef<ReturnType<typeof createImperialBandDesignMaterial> | null>(null);
  useEffect(() => {
    const previous = previousBandMaterial.current;
    if (previous && previous !== bandDesignMaterial) disposeImperialDesignMaterial(previous);
    previousBandMaterial.current = bandDesignMaterial;
  }, [bandDesignMaterial]);

  const gourd = useMemo(() => createImperialGourdMaterial(), []);
  const stitches = useMemo(() => createImperialStitchMaterial(), []);

  return (
    <group>
      {/* 1. Cuerpo de cuero + 2. interior de calabaza */}
      <mesh
        geometry={geometry.body}
        material={bodyDesignMaterial ?? leather}
        castShadow
        receiveShadow
      />
      <mesh geometry={geometry.gourd} material={gourd} receiveShadow />

      {/* 3. Banda metálica + 4. virola con corona plana de grabado */}
      <mesh geometry={geometry.virola} material={metal} castShadow receiveShadow />
      <mesh
        geometry={geometry.band}
        material={bandDesignMaterial ?? metal}
        castShadow
        receiveShadow
      />

      {/* 5. Base en cruz + disco central + costuras (una sola malla) */}
      <mesh geometry={geometry.base} material={leather} castShadow receiveShadow />
      <mesh geometry={geometry.hub} material={leather} castShadow receiveShadow />
      <mesh geometry={geometry.stitches} material={stitches} castShadow />

      {/* 6. Variantes de base metálica: fleje en U y tapa; la variante con
          redonditos suma los regatones. Todas las mallas usan la MISMA
          instancia `metal` de la virola: si el usuario cambia el color/material
          de arriba, toda la base cambia. */}
      {metalBase && (
        <>
          <mesh geometry={metalBase.trim} material={metal} castShadow receiveShadow />
          <mesh geometry={metalBase.plate} material={metal} castShadow receiveShadow />
          {metalBase.regatons && (
            <mesh geometry={metalBase.regatons} material={metal} castShadow receiveShadow />
          )}
        </>
      )}
    </group>
  );
}
