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

import { useMemo } from 'react';
import type { MateProduct } from '@/lib/catalog';
import {
  buildImperialGeometries,
  createImperialGourdMaterial,
  createImperialLeatherMaterial,
  createImperialMetalMaterial,
  createImperialStitchMaterial,
} from '@/three/imperial-builder';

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
}: ImperialProductViewProps) {
  /* Una sola reconstrucción por par D_ext/D_int (el auto-giro y la órbita no
   * tocan la geometría); los materiales se re-crean solo si cambia el color. */
  const geometry = useMemo(
    () => buildImperialGeometries(product, intDiameterMm, extDiameterMm),
    [product, intDiameterMm, extDiameterMm],
  );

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
  const gourd = useMemo(() => createImperialGourdMaterial(), []);
  const stitches = useMemo(() => createImperialStitchMaterial(), []);

  return (
    <group>
      {/* 1. Cuerpo de cuero + 2. interior de calabaza */}
      <mesh geometry={geometry.body} material={leather} castShadow receiveShadow />
      <mesh geometry={geometry.gourd} material={gourd} receiveShadow />

      {/* 3. Banda metálica lisa + 4. virola con corona plana de grabado */}
      <mesh geometry={geometry.virola} material={metal} castShadow receiveShadow />
      <mesh geometry={geometry.band} material={metal} castShadow receiveShadow />

      {/* 5. Base en cruz + disco central + costuras (una sola malla) */}
      <mesh geometry={geometry.base} material={leather} castShadow receiveShadow />
      <mesh geometry={geometry.hub} material={leather} castShadow receiveShadow />
      <mesh geometry={geometry.stitches} material={stitches} castShadow />
    </group>
  );
}
