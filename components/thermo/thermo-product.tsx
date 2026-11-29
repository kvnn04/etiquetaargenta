'use client';

/* ============================================================================
 * PRODUCTO TERMO EN 3D — componente compartido por editor y visor público
 * ----------------------------------------------------------------------------
 * Recibe TODO por props (sin store) para que el mismo modelo sirva al editor
 * con sesión y al visor `/v/[linkId]` con payload congelado. El grabado vive en
 * un cilindro transparente sobre el cuerpo pintado; el arrastre (solo editor)
 * convierte el punto de impacto en ángulo + posición vertical.
 * ============================================================================ */

import { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { isMateThermoGeometry, isQuencherGeometry, type ThermoProduct } from '@/lib/catalog';
import {
  clampThermoRotation,
  normalizeThermoOffset,
  thermoBodyPbr,
  thermoDesignSizeMm,
  thermoEngravingPbr,
  thermoLaserBurn,
  thermoSurface,
  type ThermoFinish,
} from '@/lib/thermo';
import {
  composeThermoEngravingCanvas,
  thermoAssetAspect,
  thermoCanvasHeight,
} from '@/lib/compose-thermo-engraving';
import { composeEngravingHeightCanvas } from '@/lib/compose-engraving';
import {
  buildThermoBaseDiscGeometry,
  buildThermoBaseGeometry,
  buildThermoBodyGeometry,
  buildThermoCollarGeometry,
  buildThermoEngravingGeometry,
  buildThermoGrooveGeometry,
  buildThermoHandleGeometry,
  buildThermoBottomRimGeometry,
  buildThermoInnerGeometry,
  buildThermoLidGeometry,
  buildThermoLidRingGeometry,
  buildThermoRimGeometry,
  buildThermoSeamGeometry,
  buildThermoSportCapDetailsGeometry,
  buildThermoSportCarabinerGeometry,
  buildThermoSportHandleGeometry,
  buildThermoSportRingGeometry,
  buildThermoSportSpoutGeometry,
  buildThermoSpinnerGeometry,
  buildThermoStrawGeometry,
  thermoHandleLinks,
  thermoHandleMounts,
} from '@/three/thermo-builder';

const ENGRAVING_WIDTH_PX = 2048;

export interface ThermoDragPatch {
  rotationDeg?: number;
  offsetYPct?: number;
}

export interface ThermoProductProps {
  product: ThermoProduct;
  bodyColor: string | null;
  finish: ThermoFinish;
  rotationDeg: number;
  scalePct: number;
  mirror: boolean;
  offsetYPct: number;
  invert: boolean;
  asset: HTMLCanvasElement | null;
  /** Solo editor: mueve el grabado con el dedo/mouse sobre el cuerpo. */
  onDrag?: (patch: ThermoDragPatch) => void;
  onDragStateChange?: (dragging: boolean) => void;
  /** Solo visor: capa anterior del swap A/B/C, se compone con alpha decreciente. */
  fade?: {
    asset: HTMLCanvasElement;
    rotationDeg: number;
    scalePct: number;
    mirror: boolean;
    alpha: number;
  } | null;
}

function SteelMaterial({
  color = '#E6EBF0',
  side = THREE.FrontSide,
}: {
  color?: string;
  side?: THREE.Side;
}) {
  return (
    <meshStandardMaterial
      color={color}
      metalness={0.92}
      roughness={0.22}
      envMapIntensity={0.9}
      side={side}
    />
  );
}

function CollarMaterial() {
  return <meshStandardMaterial color="#16181D" metalness={0.15} roughness={0.48} />;
}

/** Silicona del aro de la botella: oscura, mate y sin brillo metálico. */
function SiliconeMaterial() {
  return <meshStandardMaterial color="#111317" metalness={0.05} roughness={0.85} />;
}

/** Plástico negro de la tapa deportiva (estriada, con bisagra y asa). */
function SportPlasticMaterial() {
  return (
    <meshStandardMaterial
      color="#151619"
      metalness={0.08}
      roughness={0.3}
      envMapIntensity={0.95}
    />
  );
}

/** Pico rebatible translúcido: plástico claro, sin metal, con brillo suave. */
function SportSpoutMaterial() {
  return (
    <meshStandardMaterial
      color="#E4E9EF"
      metalness={0}
      roughness={0.14}
      envMapIntensity={1.3}
      transparent
      opacity={0.5}
      depthWrite={false}
    />
  );
}

/** Mosquetón: aluminio negro anodizado. */
function SportCarabinerMaterial() {
  return (
    <meshStandardMaterial
      color="#18181B"
      metalness={0.65}
      roughness={0.3}
      envMapIntensity={1.1}
    />
  );
}

/** Tapa acrílica del Quencher: vidrio claro, transmisivo y sin escritura de profundidad. */
function QuencherLidMaterial() {
  return (
    <meshPhysicalMaterial
      color="#FFFFFF"
      metalness={0}
      roughness={0.12}
      transparent
      opacity={0.45}
      transmission={0.55}
      ior={1.48}
      depthWrite={false}
    />
  );
}

/** Sorbete translúcido: plástico claro con brillo suave. */
function QuencherStrawMaterial() {
  return (
    <meshPhysicalMaterial
      color="#F1F5F9"
      metalness={0}
      roughness={0.25}
      transparent
      opacity={0.78}
      depthWrite={false}
    />
  );
}

/** Mecanismo giratorio de la tapa: plástico oscuro mate. */
function QuencherSpinnerMaterial() {
  return <meshStandardMaterial color="#1E2024" metalness={0.05} roughness={0.45} />;
}

/**
 * R3F agrega `setPointerCapture`/`releasePointerCapture` al `target` del evento
 * en runtime, pero su tipo público lo declara como `EventTarget` pelado. Se
 * captura el puntero para que el arrastre sobreviva a salir del cuerpo.
 */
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
    // El puntero ya se soltó (o el navegador canceló el gesto): no es fatal.
  }
}

export default function ThermoProduct({
  product,
  bodyColor,
  finish,
  rotationDeg,
  scalePct,
  mirror,
  offsetYPct,
  invert,
  asset,
  onDrag,
  onDragStateChange,
  fade,
}: ThermoProductProps) {
  const spec = product.thermo;
  const isSystem = spec.geometry === 'system';
  const isSport = spec.geometry === 'sport';
  const isMateThermo = isMateThermoGeometry(spec.geometry);
  const isQuencher = isQuencherGeometry(spec.geometry);
  /* Bowling y Deportiva comparten el contrato de botella: sin manija lateral,
   * sin zócalo de acero y con el diseño en el frente fijo. */
  const isBottle = spec.geometry === 'bowling' || isSport;
  const surface = useMemo(() => thermoSurface(spec), [spec]);
  const bodyGeo = useMemo(() => buildThermoBodyGeometry(spec), [spec]);
  const baseGeo = useMemo(
    () => (isBottle || isMateThermo || isQuencher ? null : buildThermoBaseGeometry(spec)),
    [isBottle, isMateThermo, isQuencher, spec],
  );
  const baseDiscGeo = useMemo(
    () => (isMateThermo || isQuencher ? buildThermoBaseDiscGeometry(spec) : null),
    [isMateThermo, isQuencher, spec],
  );
  const rimGeo = useMemo(
    () => (isMateThermo ? buildThermoRimGeometry(spec) : null),
    [isMateThermo, spec],
  );
  const innerGeo = useMemo(
    () => (isMateThermo || isQuencher ? buildThermoInnerGeometry(spec) : null),
    [isMateThermo, isQuencher, spec],
  );
  const bottomRimGeo = useMemo(
    () => (isQuencher ? buildThermoBottomRimGeometry(spec) : null),
    [isQuencher, spec],
  );
  const collarGeo = useMemo(
    () => (isSystem || isMateThermo ? null : buildThermoCollarGeometry(spec)),
    [isSystem, isMateThermo, spec],
  );
  const lidGeo = useMemo(
    () => (isMateThermo ? null : buildThermoLidGeometry(spec)),
    [isMateThermo, spec],
  );
  const lidRingGeo = useMemo(
    () => (isQuencher ? buildThermoLidRingGeometry(spec) : null),
    [isQuencher, spec],
  );
  const spinnerGeo = useMemo(
    () => (isQuencher ? buildThermoSpinnerGeometry(spec) : null),
    [isQuencher, spec],
  );
  const strawGeo = useMemo(
    () => (isQuencher ? buildThermoStrawGeometry(spec) : null),
    [isQuencher, spec],
  );
  const handleGeo = useMemo(
    () => (isBottle || isMateThermo ? null : buildThermoHandleGeometry(spec)),
    [isBottle, isMateThermo, spec],
  );
  const sportCapGeo = useMemo(
    () => (isSport ? buildThermoSportCapDetailsGeometry(spec) : null),
    [isSport, spec],
  );
  const sportHandleGeo = useMemo(
    () => (isSport ? buildThermoSportHandleGeometry(spec) : null),
    [isSport, spec],
  );
  const sportSpoutGeo = useMemo(
    () => (isSport ? buildThermoSportSpoutGeometry(spec) : null),
    [isSport, spec],
  );
  const sportCarabinerGeo = useMemo(
    () => (isSport ? buildThermoSportCarabinerGeometry(spec) : null),
    [isSport, spec],
  );
  const sportRingGeo = useMemo(
    () => (isSport ? buildThermoSportRingGeometry(spec) : null),
    [isSport, spec],
  );
  const grooveGeo = useMemo(
    () => (spec.geometry === 'media-manija' ? buildThermoGrooveGeometry(spec) : null),
    [spec],
  );
  const seamGeo = useMemo(
    () => (isSystem ? buildThermoSeamGeometry(spec) : null),
    [isSystem, spec],
  );
  const engraveGeo = useMemo(() => buildThermoEngravingGeometry(spec), [spec]);

  const systemHandle = useMemo(() => {
    if (!isSystem) return null;
    const up = new THREE.Vector3(0, 1, 0);
    const links = thermoHandleLinks(spec).map((l) => {
      const start = new THREE.Vector3(l.xMm, l.y1Mm, l.z1Mm);
      const end = new THREE.Vector3(l.xMm, l.y2Mm, l.z2Mm);
      const dir = end.clone().sub(start);
      const mid = start.clone().addScaledVector(dir, 0.5);
      return {
        mid,
        quaternion: new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize()),
        lengthMm: dir.length(),
        radiusMm: l.radiusMm,
      };
    });
    return { mounts: thermoHandleMounts(spec), links };
  }, [isSystem, spec]);

  const pbr = useMemo(
    () => thermoBodyPbr(finish, bodyColor, spec),
    [finish, bodyColor, spec],
  );
  const burn = useMemo(() => thermoLaserBurn(bodyColor, spec), [bodyColor, spec]);

  const { canvas, heightCanvas, texture, heightTexture } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = ENGRAVING_WIDTH_PX;
    c.height = thermoCanvasHeight(spec, ENGRAVING_WIDTH_PX);
    const h = document.createElement('canvas');
    h.width = c.width;
    h.height = c.height;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const hTex = new THREE.CanvasTexture(h);
    hTex.colorSpace = THREE.NoColorSpace;
    return { canvas: c, heightCanvas: h, texture: tex, heightTexture: hTex };
  }, [spec]);

  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const max = gl.capabilities.getMaxAnisotropy();
    texture.anisotropy = max;
    heightTexture.anisotropy = max;
    texture.needsUpdate = true;
    heightTexture.needsUpdate = true;
  }, [texture, heightTexture, gl]);

  const fadeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    composeThermoEngravingCanvas(
      canvas,
      asset,
      {
        rotationDeg,
        scalePct,
        mirror,
        offsetYPct,
        invert,
      },
      spec,
      burn,
    );
    // Crossfade del visor: la capa saliente se compone aparte y se pinta encima
    // con alpha, sin tocar malla ni materiales (mismo contrato que el mate).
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
      composeThermoEngravingCanvas(
        layer,
        fade.asset,
        {
          rotationDeg: fade.rotationDeg,
          scalePct: fade.scalePct,
          mirror: fade.mirror,
          offsetYPct,
          invert,
        },
        spec,
        burn,
      );
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.globalAlpha = Math.max(0, Math.min(1, fade.alpha));
        ctx.drawImage(layer, 0, 0);
        ctx.globalAlpha = 1;
      }
    }
    composeEngravingHeightCanvas(heightCanvas, canvas);
    texture.needsUpdate = true;
    heightTexture.needsUpdate = true;
  }, [
    canvas,
    heightCanvas,
    texture,
    heightTexture,
    asset,
    rotationDeg,
    scalePct,
    mirror,
    offsetYPct,
    invert,
    spec,
    burn,
    fade,
  ]);

  const engravePbr = useMemo(() => thermoEngravingPbr(spec), [spec]);
  const engraveMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: texture,
        bumpMap: heightTexture,
        bumpScale: engravePbr.bumpScale,
        transparent: true,
        depthWrite: false,
        metalness: engravePbr.metalness,
        roughness: engravePbr.roughness,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    [texture, heightTexture, engravePbr],
  );
  useEffect(() => {
    engraveMaterial.opacity = burn.opacity;
    engraveMaterial.needsUpdate = true;
  }, [engraveMaterial, burn.opacity]);
  /* Al cambiar de familia el termo se desmonta: liberar texturas/material del
   * contexto WebGL compartido (las geometrías son cacheadas y se reusan). */
  useEffect(
    () => () => {
      engraveMaterial.dispose();
      texture.dispose();
      heightTexture.dispose();
    },
    [engraveMaterial, texture, heightTexture],
  );

  const dragRef = useRef<{
    angleOffset: number;
    yOffset: number;
    lastRotation: number;
  } | null>(null);

  const aspect = useMemo(() => thermoAssetAspect(asset), [asset]);
  const designSize = useMemo(
    () => thermoDesignSizeMm(spec, aspect, scalePct),
    [spec, aspect, scalePct],
  );
  const slackY = Math.max(0, (surface.heightMm - designSize.heightMm) / 2);
  /* Centro REALMENTE visible: el compositor clampa el ángulo al arco libre.
   * El arrastre debe arrancar desde ahí, no desde un valor viejo fuera de
   * rango (si no, el grabado salta al primer movimiento). */
  const centerAngle = useMemo(
    () => clampThermoRotation(spec, rotationDeg, scalePct, aspect),
    [spec, rotationDeg, scalePct, aspect],
  );

  function localPoint(e: ThreeEvent<PointerEvent>): THREE.Vector3 {
    return e.object.worldToLocal(e.point.clone());
  }

  function hitAngle(local: THREE.Vector3): number {
    const deg = (Math.atan2(local.x, local.z) * 180) / Math.PI;
    return ((deg % 360) + 360) % 360;
  }

  function handleDown(e: ThreeEvent<PointerEvent>) {
    /* Sin diseño no hay nada que mover: dejar que la órbita siga funcionando. */
    if (!onDrag || !asset) return;
    e.stopPropagation();
    // Captura del puntero: el arrastre sigue aunque el dedo salga del cuerpo.
    capturePointer(e, true);
    const local = localPoint(e);
    const angle = hitAngle(local);
    const centerY = surface.centerYMm + (normalizeThermoOffset(offsetYPct) / 100) * slackY;
    dragRef.current = {
      angleOffset: angle - centerAngle,
      yOffset: local.y - centerY,
      lastRotation: centerAngle,
    };
    onDragStateChange?.(true);
  }

  function handleMove(e: ThreeEvent<PointerEvent>) {
    if (!onDrag || !dragRef.current) return;
    e.stopPropagation();
    const local = localPoint(e);
    const rawRotation = hitAngle(local) - dragRef.current.angleOffset;
    // Cruce de la costura 0/360: conservar el representante cercano al último.
    let rotation = rawRotation;
    while (rotation - dragRef.current.lastRotation > 180) rotation -= 360;
    while (rotation - dragRef.current.lastRotation < -180) rotation += 360;
    dragRef.current.lastRotation = rotation;
    const centerY = local.y - dragRef.current.yOffset;
    const offset =
      slackY > 0.001
        ? Math.max(-100, Math.min(100, ((centerY - surface.centerYMm) / slackY) * 100))
        : 0;
    onDrag({
      rotationDeg: ((rotation % 360) + 360) % 360,
      offsetYPct: normalizeThermoOffset(offset),
    });
  }

  function handleUp(e?: ThreeEvent<PointerEvent>) {
    if (!dragRef.current) return;
    e?.stopPropagation();
    if (e) capturePointer(e, false);
    dragRef.current = null;
    onDragStateChange?.(false);
  }

  return (
    <group>
      {/* Cuerpo pintado */}
      <mesh
        geometry={bodyGeo}
        castShadow
        receiveShadow
        onPointerDown={onDrag ? handleDown : undefined}
        onPointerMove={onDrag ? handleMove : undefined}
        onPointerUp={onDrag ? handleUp : undefined}
        onPointerLeave={onDrag ? handleUp : undefined}
        onPointerCancel={onDrag ? handleUp : undefined}
      >
        <meshStandardMaterial
          color={pbr.color}
          metalness={pbr.metalness}
          roughness={pbr.roughness}
        />
      </mesh>

      {/* Zócalo de acero (los termos; la botella, los mates y el vaso lo integran) */}
      {!isBottle && !isMateThermo && !isQuencher && baseGeo && (
        <mesh geometry={baseGeo} castShadow receiveShadow>
          <SteelMaterial />
        </mesh>
      )}

      {/* Mates térmicos y Quencher: disco de acero que cierra la base. */}
      {(isMateThermo || isQuencher) && baseDiscGeo && (
        <mesh geometry={baseDiscGeo} castShadow receiveShadow>
          <SteelMaterial />
        </mesh>
      )}
      {isMateThermo && rimGeo && (
        <mesh geometry={rimGeo} castShadow receiveShadow>
          <SteelMaterial side={THREE.DoubleSide} />
        </mesh>
      )}
      {(isMateThermo || isQuencher) && innerGeo && (
        <mesh geometry={innerGeo} receiveShadow>
          <SteelMaterial side={THREE.DoubleSide} />
        </mesh>
      )}
      {/* Quencher: aro pintado que redondea la base cónica. */}
      {isQuencher && bottomRimGeo && (
        <mesh geometry={bottomRimGeo} castShadow receiveShadow>
          <meshStandardMaterial
            color={pbr.color}
            metalness={pbr.metalness}
            roughness={pbr.roughness}
          />
        </mesh>
      )}

      {/* Collarín negro (Media Manija), aro de silicona (Bowling), cuello de
       * acero (Deportiva) o aro de acero del vaso (Quencher). */}
      {!isSystem && !isMateThermo && collarGeo && (
        <mesh geometry={collarGeo} castShadow receiveShadow>
          {isSport || isQuencher ? (
            <SteelMaterial />
          ) : isBottle ? (
            <SiliconeMaterial />
          ) : (
            <CollarMaterial />
          )}
        </mesh>
      )}
      {!isSystem &&
        grooveGeo &&
        [-1.26, 0, 1.26].map((dy) => (
          <mesh
            key={dy}
            geometry={grooveGeo}
            position={[0, spec.collarBottomMm + 7.56 + dy, 0]}
            rotation={[Math.PI / 2, 0, -Math.PI * 0.72]}
          >
            <meshStandardMaterial color="#0B0C0E" roughness={0.7} />
          </mesh>
        ))}

      {/* Tapa-vaso de acero (termos y Bowling), tapa negra (Deportiva) o tapa
       * acrílica translúcida (Quencher). Los mates térmicos no tienen tapa:
       * su boca de acero es la virola. */}
      {!isMateThermo && lidGeo && (
        <mesh geometry={lidGeo} castShadow receiveShadow>
          {isSport ? (
            <SportPlasticMaterial />
          ) : isQuencher ? (
            <QuencherLidMaterial />
          ) : (
            <SteelMaterial />
          )}
        </mesh>
      )}
      {/* Quencher: aro de la tapa, mecanismo giratorio y sorbete translúcido. */}
      {isQuencher && lidRingGeo && (
        <mesh geometry={lidRingGeo} castShadow>
          <QuencherLidMaterial />
        </mesh>
      )}
      {isQuencher && spinnerGeo && (
        <mesh geometry={spinnerGeo} castShadow receiveShadow>
          <QuencherSpinnerMaterial />
        </mesh>
      )}
      {isQuencher && strawGeo && (
        <mesh geometry={strawGeo} castShadow renderOrder={2}>
          <QuencherStrawMaterial />
        </mesh>
      )}

      {/* Deportiva: estrías + bisagra, asa superior, pico y mosquetón */}
      {isSport && sportCapGeo && (
        <mesh geometry={sportCapGeo} castShadow receiveShadow>
          <SportPlasticMaterial />
        </mesh>
      )}
      {isSport && sportHandleGeo && (
        <mesh geometry={sportHandleGeo} castShadow receiveShadow>
          <SportPlasticMaterial />
        </mesh>
      )}
      {isSport && sportSpoutGeo && (
        <mesh geometry={sportSpoutGeo} castShadow>
          <SportSpoutMaterial />
        </mesh>
      )}
      {isSport && sportCarabinerGeo && (
        <mesh geometry={sportCarabinerGeo} castShadow>
          <SportCarabinerMaterial />
        </mesh>
      )}
      {isSport && sportRingGeo && (
        <mesh geometry={sportRingGeo} castShadow>
          <SteelMaterial />
        </mesh>
      )}

      {/* Junta tapa-vaso/cuerpo (System: sin collarín) */}
      {isSystem && seamGeo && (
        <mesh geometry={seamGeo} position={[0, spec.lidBottomMm, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <CollarMaterial />
        </mesh>
      )}

      {/* Manija lateral (termos y Quencher; botellas y mates no tienen) */}
      {!isBottle && !isMateThermo && handleGeo && (
        <group rotation={[0, spec.handleAngleRad, 0]}>
          <mesh geometry={handleGeo} castShadow receiveShadow>
            {isQuencher ? (
              <meshStandardMaterial
                color={pbr.color}
                metalness={pbr.metalness}
                roughness={pbr.roughness}
              />
            ) : (
              <CollarMaterial />
            )}
          </mesh>

        {/* Media Manija: perilla frontal (el vaso no la lleva) */}
        {!isSystem && !isQuencher && (
          <mesh
            position={[0, spec.collarBottomMm + 7.2, spec.radiusMm - 0.015 * 36]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <cylinderGeometry args={[0.11 * 36, 0.11 * 36, 0.24 * 36, 24]} />
            <CollarMaterial />
          </mesh>
        )}

        {/* System: soportes y barras metálicas de la manija táctica */}
        {systemHandle &&
          systemHandle.mounts.map((m, i) => (
            <mesh key={`mount-${i}`} position={[0, m.yMm, m.zMm]} castShadow receiveShadow>
              <boxGeometry args={m.sizeMm} />
              <CollarMaterial />
            </mesh>
          ))}
          {systemHandle &&
            systemHandle.links.map((l, i) => (
              <mesh key={`link-${i}`} position={l.mid} quaternion={l.quaternion} castShadow>
                <cylinderGeometry args={[l.radiusMm, l.radiusMm, l.lengthMm, 16]} />
                <SteelMaterial />
              </mesh>
            ))}
        </group>
      )}

      {/* Grabado lateral (cilindro transparente) */}
      {asset && (
        <mesh
          geometry={engraveGeo}
          material={engraveMaterial}
          position={[0, surface.centerYMm, 0]}
          renderOrder={1}
        />
      )}
    </group>
  );
}
