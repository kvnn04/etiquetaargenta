'use client';

/* ============================================================================
 * PRODUCTO CAJA DE PRESENTACIÓN EN 3D — compartido por editor y visor
 * ----------------------------------------------------------------------------
 * Recibe TODO por props (sin store). La caja es cerrada: cuerpo + tapa con
 * faldón + plano de estampado sobre la cara superior. El tinte se aplica a
 * SVG e imágenes (`tintApplies`); Original conserva los colores del archivo.
 * ============================================================================ */

import { useEffect, useMemo, useRef } from 'react';
import { Edges } from '@react-three/drei';
import * as THREE from 'three';
import type { BoxProduct } from '@/lib/catalog';
import { boxBodyColor, type BoxTint } from '@/lib/box';
import {
  boxCanvasHeight,
  composeBoxPrintCanvas,
  type BoxPrintOptions,
} from '@/lib/compose-box-print';
import { BOX_EDGE_COLOR, BOX_LID_EDGE_COLOR, boxLayout } from '@/three/box-builder';

const PRINT_WIDTH_PX = 2048;

export interface BoxFade {
  asset: HTMLCanvasElement;
  rotationDeg: number;
  scalePct: number;
  tintApplies: boolean;
  alpha: number;
}

export interface BoxProductProps {
  product: BoxProduct;
  /** Color de cartón (HEX libre o null ⇒ preset). */
  color: string | null;
  tint: BoxTint;
  rotationDeg: number;
  scalePct: number;
  asset: HTMLCanvasElement | null;
  /** true ⇒ el tinte puede teñir el asset (SVG o imagen); false ⇒ conserva colores. */
  tintApplies?: boolean;
  /** Solo visor: capa anterior del swap A/B/C con alpha decreciente. */
  fade?: BoxFade | null;
}

export default function BoxProductView({
  product,
  color,
  tint,
  rotationDeg,
  scalePct,
  asset,
  tintApplies = false,
  fade = null,
}: BoxProductProps) {
  const spec = product.box;
  const layout = useMemo(() => boxLayout(spec), [spec]);
  const bodyColor = useMemo(() => boxBodyColor({ color, tint: 'auto' }), [color]);

  const { canvas, texture } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = PRINT_WIDTH_PX;
    c.height = boxCanvasHeight(spec, PRINT_WIDTH_PX);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { canvas: c, texture: tex };
  }, [spec]);

  const fadeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const options: BoxPrintOptions = {
      rotationDeg,
      scalePct,
      color,
      tint,
      applyTint: tintApplies,
    };
    composeBoxPrintCanvas(canvas, asset, options, spec);
    if (fade && fade.asset && fade.alpha > 0.001) {
      let layer = fadeCanvasRef.current;
      if (!layer) {
        layer = document.createElement('canvas');
        fadeCanvasRef.current = layer;
      }
      if (layer.width !== canvas.width || layer.height !== canvas.height) {
        layer.width = canvas.width;
        layer.height = canvas.height;
      }
      composeBoxPrintCanvas(
        layer,
        fade.asset,
        {
          rotationDeg: fade.rotationDeg,
          scalePct: fade.scalePct,
          color,
          tint,
          applyTint: fade.tintApplies,
        },
        spec,
      );
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.globalAlpha = Math.max(0, Math.min(1, fade.alpha));
        ctx.drawImage(layer, 0, 0);
        ctx.globalAlpha = 1;
      }
    }
    texture.needsUpdate = true;
  }, [canvas, texture, asset, rotationDeg, scalePct, color, tint, tintApplies, spec, fade]);

  const printMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        roughness: 1,
        metalness: 0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
      }),
    [texture],
  );

  useEffect(
    () => () => {
      printMaterial.dispose();
      texture.dispose();
    },
    [printMaterial, texture],
  );

  const carton = (
    <meshStandardMaterial color={bodyColor} roughness={0.78} metalness={0.04} />
  );

  const halfW = spec.lidWidthMm / 2;
  const halfD = spec.lidDepthMm / 2;
  const wall = spec.lidWallMm;
  const skirtH = layout.skirtHeightMm;

  return (
    <group>
      {/* Cuerpo cerrado */}
      <mesh
        position={[0, layout.bodyCenterYMm, 0]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[spec.widthMm, spec.heightMm, spec.depthMm]} />
        {carton}
        <Edges color={BOX_EDGE_COLOR} threshold={20} />
      </mesh>

      {/* Panel superior de la tapa */}
      <mesh position={[0, layout.lidPlateCenterYMm, 0]} castShadow receiveShadow>
        <boxGeometry args={[spec.lidWidthMm, spec.lidWallMm, spec.lidDepthMm]} />
        {carton}
        <Edges color={BOX_LID_EDGE_COLOR} threshold={20} />
      </mesh>

      {/* Faldón de la tapa: cuatro paredes que envuelven el cuerpo */}
      {skirtH > 0 && (
        <>
          <mesh position={[-halfW + wall / 2, layout.skirtCenterYMm, 0]} castShadow receiveShadow>
            <boxGeometry args={[wall, skirtH, spec.lidDepthMm]} />
            {carton}
            <Edges color={BOX_LID_EDGE_COLOR} threshold={20} />
          </mesh>
          <mesh position={[halfW - wall / 2, layout.skirtCenterYMm, 0]} castShadow receiveShadow>
            <boxGeometry args={[wall, skirtH, spec.lidDepthMm]} />
            {carton}
            <Edges color={BOX_LID_EDGE_COLOR} threshold={20} />
          </mesh>
          <mesh position={[0, layout.skirtCenterYMm, -halfD + wall / 2]} castShadow receiveShadow>
            <boxGeometry args={[Math.max(0, spec.lidWidthMm - wall * 2), skirtH, wall]} />
            {carton}
            <Edges color={BOX_LID_EDGE_COLOR} threshold={20} />
          </mesh>
          <mesh position={[0, layout.skirtCenterYMm, halfD - wall / 2]} castShadow receiveShadow>
            <boxGeometry args={[Math.max(0, spec.lidWidthMm - wall * 2), skirtH, wall]} />
            {carton}
            <Edges color={BOX_LID_EDGE_COLOR} threshold={20} />
          </mesh>
        </>
      )}

      {/* Estampado sobre la cara superior de la tapa */}
      {asset && (
        <mesh
          position={[0, layout.printYMm, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={printMaterial}
          renderOrder={1}
        >
          <planeGeometry args={[spec.printWidthMm - 0.5, spec.printHeightMm - 0.5]} />
        </mesh>
      )}
    </group>
  );
}
