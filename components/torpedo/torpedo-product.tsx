'use client';

/* ============================================================================
 * PRODUCTO TORPEDO — mallas compartidas por editor, Ficha HD y visor
 * ----------------------------------------------------------------------------
 * Cuerpo de cuero (panza hasta el hombro), calabaza, banda metálica cónica,
 * base en cruz y costuras. La banda es la pieza de metal del prototipo y su
 * pared exterior recibe el grabado principal; no hay corona plana. El diseño
 * del cuerpo usa un material dedicado y nunca tiñe la banda, la base ni las
 * costuras.
 * ============================================================================ */

import { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import {
  isTorpedoCrossBaseProduct,
  isTorpedoMetalBaseProduct,
  type MateProduct,
} from '@/lib/catalog';
import type { TorpedoBodyDesignRenderInput } from '@/lib/torpedo-design';
import {
  buildTorpedoBasePlateGeometry,
  buildTorpedoBaseRegatonsGeometry,
  buildTorpedoBaseTrimGeometry,
  buildTorpedoGeometries,
  createTorpedoBandMaterial,
  createTorpedoBandOuterMaterial,
  createTorpedoGourdMaterial,
  createTorpedoLeatherMaterial,
  createTorpedoStitchMaterial,
} from '@/three/torpedo-builder';
import {
  createTorpedoBodyDesignMaterial,
  disposeTorpedoDesignMaterial,
  setTorpedoDesignAnisotropy,
} from '@/three/torpedo-design-material';

export interface TorpedoProductViewProps {
  product: MateProduct;
  bodyColor: string;
  bodyRoughness: number;
  bodyMetalness: number;
  metalColor: string;
  metalRoughness: number;
  metalMetalness: number;
  bodyDesign?: TorpedoBodyDesignRenderInput | null;
}

export default function TorpedoProductView({
  product,
  bodyColor,
  bodyRoughness,
  bodyMetalness,
  metalColor,
  metalRoughness,
  metalMetalness,
  bodyDesign = null,
}: TorpedoProductViewProps) {
  /* Medidas fijas: no depende de D_ext/D_int. */
  const geometry = useMemo(() => buildTorpedoGeometries(product), [product]);

  /* Variantes de base metálica: fleje con aro del nudo y tapa extra; los
   * regatones sólo existen en la variante con redonditos. El Torpedo original
   * conserva exactamente sus 7 mallas. */
  const metalBase = useMemo(() => {
    const withFeet = isTorpedoMetalBaseProduct(product);
    const crossBase = isTorpedoCrossBaseProduct(product);
    if (!withFeet && !crossBase) return null;
    return {
      trim: buildTorpedoBaseTrimGeometry(geometry.dims),
      plate: buildTorpedoBasePlateGeometry(geometry.dims),
      regatons: withFeet ? buildTorpedoBaseRegatonsGeometry(geometry.dims) : null,
    };
  }, [product, geometry]);

  const leather = useMemo(
    () =>
      createTorpedoLeatherMaterial({
        color: bodyColor,
        roughness: bodyRoughness,
        metalness: bodyMetalness,
      }),
    [bodyColor, bodyRoughness, bodyMetalness],
  );
  const bodyDesignMaterial = useMemo(
    () =>
      bodyDesign
        ? createTorpedoBodyDesignMaterial(
            { color: bodyColor, roughness: bodyRoughness, metalness: bodyMetalness },
            bodyDesign,
            geometry.dims.scale,
          )
        : null,
    [bodyDesign, bodyColor, bodyRoughness, bodyMetalness, geometry],
  );

  /* Nitidez del cuerpo en ángulos rasantes: el prototipo sube TODAS las
   * texturas del cuero a la anisotropía máxima de la GPU. Sin esto el grano
   * y el bisel del grabado colapsan en mipmaps al mirar el mate de perfil. */
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    if (!bodyDesignMaterial) return;
    setTorpedoDesignAnisotropy(bodyDesignMaterial, gl.capabilities.getMaxAnisotropy());
  }, [bodyDesignMaterial, gl]);

  const previousBodyMaterial = useRef<ReturnType<typeof createTorpedoBodyDesignMaterial> | null>(null);
  useEffect(() => {
    const previous = previousBodyMaterial.current;
    if (previous && previous !== bodyDesignMaterial) disposeTorpedoDesignMaterial(previous);
    previousBodyMaterial.current = bodyDesignMaterial;
  }, [bodyDesignMaterial]);

  const gourd = useMemo(() => createTorpedoGourdMaterial(), []);
  const stitches = useMemo(() => createTorpedoStitchMaterial(), []);
  const bandMetal = useMemo(
    () =>
      createTorpedoBandMaterial({
        color: metalColor,
        roughness: metalRoughness,
        metalness: metalMetalness,
      }),
    [metalColor, metalRoughness, metalMetalness],
  );
  const bandOuter = useMemo(
    () =>
      createTorpedoBandOuterMaterial({
        color: metalColor,
        roughness: metalRoughness,
        metalness: metalMetalness,
      }),
    [metalColor, metalRoughness, metalMetalness],
  );

  return (
    <group>
      {/* 1. Cuerpo de cuero + calabaza */}
      <mesh
        geometry={geometry.body}
        material={bodyDesignMaterial ?? leather}
        castShadow
        receiveShadow
      />
      <mesh geometry={geometry.gourd} material={gourd} receiveShadow />

      {/* 2. Banda metálica cónica: perfil interior + cono exterior de grabado */}
      <mesh geometry={geometry.band} material={bandMetal} castShadow receiveShadow />
      <mesh
        geometry={geometry.bandEngraving}
        material={bandOuter}
        castShadow
        receiveShadow
      />

      {/* 3. Base en cruz + disco + costuras */}
      <mesh geometry={geometry.base} material={leather} castShadow receiveShadow />
      <mesh geometry={geometry.hub} material={leather} castShadow receiveShadow />
      <mesh geometry={geometry.stitches} material={stitches} castShadow />

      {/* 4. Variantes de base metálica: fleje en U y tapa; la variante con
          redonditos suma los regatones. Todas las mallas usan la MISMA
          instancia `bandMetal` de la banda: al cambiar el metal de la banda,
          toda la base cambia. */}
      {metalBase && (
        <>
          <mesh geometry={metalBase.trim} material={bandMetal} castShadow receiveShadow />
          <mesh geometry={metalBase.plate} material={bandMetal} castShadow receiveShadow />
          {metalBase.regatons && (
            <mesh geometry={metalBase.regatons} material={bandMetal} castShadow receiveShadow />
          )}
        </>
      )}
    </group>
  );
}
