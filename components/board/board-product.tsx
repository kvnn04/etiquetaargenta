'use client';

/* ============================================================================
 * PRODUCTO TABLA DE ASADO EN 3D — compartido por editor y visor
 * ----------------------------------------------------------------------------
 * Recibe TODO por props (sin store). La tabla tiene base maciza, borde
 * perimetral, canaleta antiderrame y un área interior elevada donde vive el
 * grabado. La madera es procedural y el grabado se compone en un canvas
 * transparente teñido con el tono de quemado de la madera.
 *
 * La posición del grabado se ajusta SOLO desde el menú de configuración
 * (sliders X/Y de la tarjeta "Madera y Grabado Láser"): la pieza no captura
 * arrastres sobre el lienzo, así la órbita de la cámara queda siempre libre.
 * ============================================================================ */

import { useEffect, useMemo, useRef } from 'react';
import { Edges } from '@react-three/drei';
import * as THREE from 'three';
import type { BoardProduct } from '@/lib/catalog';
import { boardWoodById, type BoardWoodId } from '@/lib/board';
import {
  boardCanvasHeight,
  composeBoardPrintCanvas,
  type BoardPrintOptions,
} from '@/lib/compose-board-print';
import {
  boardBaseGeometry,
  boardFrameGeometry,
  boardInnerGeometry,
  boardLayout,
  boardWoodTexture,
} from '@/three/board-builder';

const PRINT_WIDTH_PX = 2048;

/** Arista apenas más oscura que la madera para leer el canto. */
const BOARD_EDGE_COLOR = '#2A1A0E';

export interface BoardFade {
  asset: HTMLCanvasElement;
  rotationDeg: number;
  scalePct: number;
  posX: number;
  posY: number;
  wood: BoardWoodId;
  burnIntensity: number;
  alpha: number;
}

export interface BoardProductProps {
  product: BoardProduct;
  wood: BoardWoodId;
  posX: number;
  posY: number;
  burnIntensity: number;
  rotationDeg: number;
  scalePct: number;
  asset: HTMLCanvasElement | null;
  /** Solo visor: capa anterior del swap A/B/C con alpha decreciente. */
  fade?: BoardFade | null;
}

export default function BoardProductView({
  product,
  wood,
  posX,
  posY,
  burnIntensity,
  rotationDeg,
  scalePct,
  asset,
  fade = null,
}: BoardProductProps) {
  const spec = product.board;
  const layout = useMemo(() => boardLayout(spec), [spec]);
  const palette = useMemo(() => boardWoodById(wood), [wood]);

  const baseGeo = useMemo(() => boardBaseGeometry(spec), [spec]);
  const frameGeo = useMemo(() => boardFrameGeometry(spec), [spec]);
  const innerGeo = useMemo(() => boardInnerGeometry(spec), [spec]);

  /* Las UVs de las tapas de ExtrudeGeometry son las coordenadas del shape en
   * mm: repeat 1/ancho + offset 0.5 las lleva a 0..1 sobre la pieza. */
  const innerTex = useMemo(() => {
    const t = boardWoodTexture(wood, 1 / spec.innerWidthMm, 1 / spec.innerDepthMm);
    t.offset.set(0.5, 0.5);
    return t;
  }, [wood, spec.innerWidthMm, spec.innerDepthMm]);

  const frameTex = useMemo(() => {
    const t = boardWoodTexture(wood, 1 / spec.widthMm, 1 / spec.depthMm);
    t.offset.set(0.5, 0.5);
    return t;
  }, [wood, spec.widthMm, spec.depthMm]);

  useEffect(
    () => () => {
      innerTex.dispose();
      frameTex.dispose();
    },
    [innerTex, frameTex],
  );

  const innerMat = useMemo(
    () => [
      new THREE.MeshStandardMaterial({ map: innerTex, roughness: 0.72, metalness: 0 }),
      new THREE.MeshStandardMaterial({ color: palette.hex, roughness: 0.78, metalness: 0 }),
    ],
    [innerTex, palette.hex],
  );

  const frameMat = useMemo(
    () => [
      new THREE.MeshStandardMaterial({ map: frameTex, roughness: 0.72, metalness: 0 }),
      new THREE.MeshStandardMaterial({ color: palette.hex, roughness: 0.8, metalness: 0 }),
    ],
    [frameTex, palette.hex],
  );

  const baseMat = useMemo(
    () => [
      /* Piso de la canaleta: MISMA madera y veta que la cara superior, así la
       * canaleta se lee por su profundidad y no por un cambio de color. */
      new THREE.MeshStandardMaterial({ map: frameTex, roughness: 0.72, metalness: 0 }),
      new THREE.MeshStandardMaterial({ color: palette.hex, roughness: 0.82, metalness: 0 }),
    ],
    [frameTex, palette.hex],
  );

  useEffect(
    () => () => {
      for (const m of [...innerMat, ...frameMat, ...baseMat]) m.dispose();
    },
    [innerMat, frameMat, baseMat],
  );

  /* El diseño se compone sobre un canvas transparente del área interior. */
  const { canvas, texture } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = PRINT_WIDTH_PX;
    c.height = boardCanvasHeight(spec, PRINT_WIDTH_PX);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { canvas: c, texture: tex };
  }, [spec]);

  const fadeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const options = useMemo<BoardPrintOptions>(
    () => ({
      rotationDeg,
      scalePct,
      posX,
      posY,
      wood,
      burnIntensity,
    }),
    [rotationDeg, scalePct, posX, posY, wood, burnIntensity],
  );

  useEffect(() => {
    composeBoardPrintCanvas(canvas, asset, options, spec);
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
      composeBoardPrintCanvas(
        layer,
        fade.asset,
        {
          rotationDeg: fade.rotationDeg,
          scalePct: fade.scalePct,
          posX: fade.posX,
          posY: fade.posY,
          wood: fade.wood,
          burnIntensity: fade.burnIntensity,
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
  }, [canvas, texture, asset, options, spec, fade]);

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

  return (
    <group>
      {/* Base maciza. La tapa del cap se ve como piso de la canaleta. */}
      <mesh geometry={baseGeo} material={baseMat} rotation={[-Math.PI / 2, 0, 0]} receiveShadow castShadow>
        <Edges color={BOARD_EDGE_COLOR} threshold={20} />
      </mesh>

      {/* Borde perimetral elevado. */}
      <mesh
        geometry={frameGeo}
        material={frameMat}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, layout.baseHeightMm, 0]}
        receiveShadow
        castShadow
      >
        <Edges color={BOARD_EDGE_COLOR} threshold={20} />
      </mesh>

      {/* Área interior elevada (superficie de grabado). */}
      <mesh
        geometry={innerGeo}
        material={innerMat}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, layout.baseHeightMm, 0]}
        receiveShadow
        castShadow
      >
        <Edges color={BOARD_EDGE_COLOR} threshold={20} />
      </mesh>

      {/* Grabado compuesto sobre el área interior. */}
      {asset && (
        <mesh
          position={[0, layout.printYMm, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={printMaterial}
          renderOrder={2}
        >
          <planeGeometry args={[spec.innerWidthMm, spec.innerDepthMm]} />
        </mesh>
      )}
    </group>
  );
}
