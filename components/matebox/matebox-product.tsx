'use client';

/* ============================================================================
 * PRODUCTO CAJA BOLSA MATE 15×15×15 EN 3D — compartido por editor y visor
 * ----------------------------------------------------------------------------
 * Recibe TODO por props (sin store). Cubo de cartón con solapas, tapa con
 * ranuras troqueladas y manija de tela. El diseño se compone sobre la cara
 * frontal (+Z) con el pipeline Grabado Láser / Sticker Color del prototipo.
 *
 * La posición del diseño se ajusta desde la tarjeta (sliders X/Y) y también
 * arrastrando sobre la cara frontal (lo resuelve `studio-scene`).
 * ============================================================================ */

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { MateBoxProduct } from '@/lib/catalog';
import { normalizeHex } from '@/lib/color';
import type { MateBoxMode } from '@/lib/matebox';
import {
  composeMateBoxPrintCanvas,
  createMateBoxCardboardCanvas,
  MATEBOX_TEXTURE_SIZE,
  type MateBoxPrintOptions,
} from '@/lib/compose-matebox-print';
import {
  mateBoxFabricTexture,
  mateBoxHandleGeometry,
  mateBoxLayout,
} from '@/three/matebox-builder';

/** Tono de las ranuras troqueladas (prototipo 0x1e1610). */
const SLOT_COLOR = '#1E1610';

export interface MateBoxFade {
  asset: HTMLCanvasElement;
  mode: MateBoxMode;
  boxColor: string;
  scalePct: number;
  posX: number;
  posY: number;
  burnIntensity: number;
  alpha: number;
}

export interface MateBoxProductProps {
  product: MateBoxProduct;
  boxColor: string;
  handleColor: string;
  mode: MateBoxMode;
  posX: number;
  posY: number;
  burnIntensity: number;
  scalePct: number;
  asset: HTMLCanvasElement | null;
  /** Solo visor: capa anterior del swap A/B/C con alpha decreciente. */
  fade?: MateBoxFade | null;
}

export default function MateBoxProductView({
  product,
  boxColor,
  handleColor,
  mode,
  posX,
  posY,
  burnIntensity,
  scalePct,
  asset,
  fade = null,
}: MateBoxProductProps) {
  const spec = product.matebox;
  const layout = useMemo(() => mateBoxLayout(spec), [spec]);

  /* Cartón de las caras laterales (la frontal lo repinta el compositor). */
  const sideCanvas = useMemo(() => createMateBoxCardboardCanvas(boxColor), [boxColor]);
  const sideTexture = useMemo(() => {
    const tex = new THREE.CanvasTexture(sideCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, [sideCanvas]);

  /* Cara frontal: cartón + diseño compuesto. */
  const { frontCanvas, frontTexture, bumpCanvas, bumpTexture } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = MATEBOX_TEXTURE_SIZE;
    c.height = MATEBOX_TEXTURE_SIZE;
    const b = document.createElement('canvas');
    b.width = MATEBOX_TEXTURE_SIZE;
    b.height = MATEBOX_TEXTURE_SIZE;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const bumpTex = new THREE.CanvasTexture(b);
    bumpTex.anisotropy = 8;
    return { frontCanvas: c, frontTexture: tex, bumpCanvas: b, bumpTexture: bumpTex };
  }, []);

  const fadeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const options: MateBoxPrintOptions = {
      mode,
      boxColor,
      burnIntensity,
      scalePct,
      posX,
      posY,
    };
    composeMateBoxPrintCanvas(frontCanvas, asset, options, spec, bumpCanvas);

    if (fade && fade.asset && fade.alpha > 0.001) {
      let layer = fadeCanvasRef.current;
      if (!layer) {
        layer = document.createElement('canvas');
        fadeCanvasRef.current = layer;
      }
      if (layer.width !== frontCanvas.width || layer.height !== frontCanvas.height) {
        layer.width = frontCanvas.width;
        layer.height = frontCanvas.height;
      }
      composeMateBoxPrintCanvas(
        layer,
        fade.asset,
        {
          mode: fade.mode,
          boxColor: fade.boxColor,
          burnIntensity: fade.burnIntensity,
          scalePct: fade.scalePct,
          posX: fade.posX,
          posY: fade.posY,
        },
        spec,
      );
      const ctx = frontCanvas.getContext('2d');
      if (ctx) {
        ctx.globalAlpha = Math.max(0, Math.min(1, fade.alpha));
        ctx.drawImage(layer, 0, 0);
        ctx.globalAlpha = 1;
      }
    }

    frontTexture.needsUpdate = true;
    bumpTexture.needsUpdate = true;
  }, [
    frontCanvas,
    bumpCanvas,
    frontTexture,
    bumpTexture,
    asset,
    mode,
    boxColor,
    burnIntensity,
    scalePct,
    posX,
    posY,
    spec,
    fade,
  ]);

  const sideMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: sideTexture,
        roughness: 0.88,
        metalness: 0.02,
      }),
    [sideTexture],
  );

  const frontMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: frontTexture,
        bumpMap: bumpTexture,
        bumpScale: 0.35,
        roughness: 0.86,
        metalness: 0.02,
      }),
    [frontTexture, bumpTexture],
  );

  const materials = useMemo(
    () => [
      sideMaterial,
      sideMaterial,
      sideMaterial,
      sideMaterial,
      frontMaterial,
      sideMaterial,
    ],
    [sideMaterial, frontMaterial],
  );

  const slotMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: SLOT_COLOR, roughness: 0.95 }),
    [],
  );

  const fabricTexture = useMemo(() => mateBoxFabricTexture(), []);
  const handleMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(normalizeHex(handleColor) ?? '#1A1A1A'),
        map: fabricTexture,
        roughness: 0.85,
        metalness: 0.02,
      }),
    [handleColor, fabricTexture],
  );

  const handleGeometry = useMemo(() => mateBoxHandleGeometry(spec), [spec]);

  useEffect(
    () => () => {
      sideTexture.dispose();
      frontTexture.dispose();
      bumpTexture.dispose();
      fabricTexture.dispose();
      sideMaterial.dispose();
      frontMaterial.dispose();
      slotMaterial.dispose();
      handleMaterial.dispose();
      handleGeometry.dispose();
    },
    [
      sideTexture,
      frontTexture,
      bumpTexture,
      fabricTexture,
      sideMaterial,
      frontMaterial,
      slotMaterial,
      handleMaterial,
      handleGeometry,
    ],
  );

  const half = spec.heightMm / 2;
  const slotY = spec.heightMm + 1.2;

  return (
    <group>
      {/* Cubo principal: la cara +Z (índice 4) lleva el diseño. */}
      <mesh position={[0, layout.bodyCenterYMm, 0]} material={materials} castShadow receiveShadow>
        <boxGeometry args={[spec.widthMm, spec.heightMm, spec.depthMm]} />
      </mesh>

      {/* Solapas laterales del prototipo. */}
      <mesh position={[-half - 0.8, layout.bodyCenterYMm, 0]} material={sideMaterial} castShadow receiveShadow>
        <boxGeometry args={[2.4, spec.heightMm - 1, spec.depthMm - 1.5]} />
      </mesh>
      <mesh position={[half + 0.8, layout.bodyCenterYMm, 0]} material={sideMaterial} castShadow receiveShadow>
        <boxGeometry args={[2.4, spec.heightMm - 1, spec.depthMm - 1.5]} />
      </mesh>

      {/* Tapa superior con vuelo mínimo. */}
      <mesh position={[0, layout.lidCenterYMm, 0]} material={sideMaterial} castShadow receiveShadow>
        <boxGeometry args={[spec.widthMm + 2.5, 1.8, spec.depthMm + 0.8]} />
      </mesh>

      {/* Troquel: dos ranuras, muesca central y puente. */}
      <mesh position={[-41, slotY, 0]} material={slotMaterial}>
        <boxGeometry args={[4.2, 0.8, 23]} />
      </mesh>
      <mesh position={[41, slotY, 0]} material={slotMaterial}>
        <boxGeometry args={[4.2, 0.8, 23]} />
      </mesh>
      <mesh position={[0, slotY - 0.05, 0]} material={slotMaterial}>
        <cylinderGeometry args={[6.5, 6.5, 0.7, 24]} />
      </mesh>
      <mesh position={[0, slotY - 0.1, 0]} material={slotMaterial}>
        <boxGeometry args={[80, 0.6, 4.5]} />
      </mesh>

      {/* Manija de tela. */}
      <mesh geometry={handleGeometry} material={handleMaterial} castShadow receiveShadow />
    </group>
  );
}
