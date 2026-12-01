'use client';

/* ============================================================================
 * PRODUCTO TABLA DE ASADO EN 3D — compartido por editor y visor
 * ----------------------------------------------------------------------------
 * Recibe TODO por props (sin store). La tabla tiene base maciza, borde
 * perimetral, canaleta antiderrame y un área interior elevada donde vive el
 * grabado. La madera es procedural y el grabado se compone en un canvas
 * transparente teñido con el tono de quemado de la madera.
 *
 * El arrastre mueve el grabado dentro del área libre: solo se activa si el
 * puntero cae sobre su bbox (con un mínimo de 8 % del área interior).
 * ============================================================================ */

import { useEffect, useMemo, useRef } from 'react';
import { Edges } from '@react-three/drei';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { BoardProduct } from '@/lib/catalog';
import {
  boardPlacementMm,
  boardSurface,
  boardWoodById,
  normalizeBoardPosition,
  type BoardWoodId,
} from '@/lib/board';
import {
  boardAssetAspect,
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
  /** Editor: mueve el grabado (posiciones normalizadas -100..100). */
  onMove?: (pos: { x: number; y: number }) => void;
  onDraggingChange?: (dragging: boolean) => void;
  /** Solo visor: capa anterior del swap A/B/C con alpha decreciente. */
  fade?: BoardFade | null;
}

function capturePointer(e: ThreeEvent<PointerEvent>, on: boolean): void {
  const target = e.target as
    | (EventTarget & {
        setPointerCapture?: (pointerId: number) => void;
        releasePointerCapture?: (pointerId: number) => void;
      })
    | null;
  if (!target) return;
  try {
    if (on) target.setPointerCapture?.(e.pointerId);
    else target.releasePointerCapture?.(e.pointerId);
  } catch {
    // El puntero ya se soltó: no es fatal.
  }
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
  onMove,
  onDraggingChange,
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
      new THREE.MeshStandardMaterial({ color: palette.grooveColor, roughness: 0.94, metalness: 0 }),
      new THREE.MeshStandardMaterial({ color: palette.hex, roughness: 0.82, metalness: 0 }),
    ],
    [palette.grooveColor, palette.hex],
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

  const surface = boardSurface(spec);
  const placement = boardPlacementMm(
    spec,
    boardAssetAspect(asset),
    scalePct,
    rotationDeg,
    posX,
    posY,
  );

  /* Bbox de agarre: dimensiones rotadas, mínimo 8 % del área interior. */
  const hit = useMemo(() => {
    const area = surface.widthMm * surface.heightMm * 0.08;
    let w = placement.bboxWidthMm;
    let h = placement.bboxHeightMm;
    if (w * h < area && w > 0 && h > 0) {
      const k = Math.sqrt(area / (w * h));
      w *= k;
      h *= k;
    }
    return {
      widthMm: Math.min(w, surface.widthMm),
      heightMm: Math.min(h, surface.heightMm),
    };
  }, [placement.bboxWidthMm, placement.bboxHeightMm, surface.widthMm, surface.heightMm]);

  const dragRef = useRef<{
    startX: number;
    startY: number;
    startLocalX: number;
    startLocalY: number;
    maxOffsetXMm: number;
    maxOffsetYMm: number;
  } | null>(null);

  function localPoint(e: ThreeEvent<PointerEvent>): THREE.Vector2 {
    const p = e.eventObject.worldToLocal(e.point.clone());
    return new THREE.Vector2(p.x, p.y);
  }

  function handleDown(e: ThreeEvent<PointerEvent>) {
    if (!onMove || !asset) return;
    e.stopPropagation();
    capturePointer(e, true);
    const local = localPoint(e);
    dragRef.current = {
      startX: normalizeBoardPosition(posX),
      startY: normalizeBoardPosition(posY),
      startLocalX: local.x,
      startLocalY: local.y,
      maxOffsetXMm: placement.maxOffsetXMm,
      maxOffsetYMm: placement.maxOffsetYMm,
    };
    onDraggingChange?.(true);
  }

  function handleMove(e: ThreeEvent<PointerEvent>) {
    const drag = dragRef.current;
    if (!onMove || !drag) return;
    e.stopPropagation();
    const local = localPoint(e);
    const dxMm = local.x - drag.startLocalX;
    const dyMm = local.y - drag.startLocalY;
    const x =
      drag.maxOffsetXMm > 0.001
        ? drag.startX + (dxMm / drag.maxOffsetXMm) * 100
        : drag.startX;
    const y =
      drag.maxOffsetYMm > 0.001
        ? drag.startY + (dyMm / drag.maxOffsetYMm) * 100
        : drag.startY;
    onMove({
      x: normalizeBoardPosition(x),
      y: normalizeBoardPosition(y),
    });
  }

  function handleUp(e?: ThreeEvent<PointerEvent>) {
    if (!dragRef.current) return;
    e?.stopPropagation();
    if (e) capturePointer(e, false);
    dragRef.current = null;
    onDraggingChange?.(false);
  }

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

      {/* Plano invisible de agarre: bbox del diseño, mínimo 8 % del área. */}
      {asset && onMove && (
        <mesh
          position={[
            placement.centerXMm,
            layout.printYMm + 0.08,
            -placement.centerYMm,
          ]}
          rotation={[-Math.PI / 2, 0, 0]}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerLeave={handleUp}
          onPointerCancel={handleUp}
          renderOrder={3}
        >
          <planeGeometry args={[hit.widthMm, hit.heightMm]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}
