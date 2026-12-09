'use client';

/* ============================================================================
 * ESCENARIO PREMIUM — fondo, mesa de nogal, pedestal de mármol negro y cuatro
 * focos de estudio con haces volumétricos.
 * ----------------------------------------------------------------------------
 * Es el mismo decorado para editor y visor público: el producto cambia, el
 * escenario no. Todo se genera por canvas (sin CDN ni assets externos) y se
 * cachea una vez por sesión; las proporciones salen de
 * `premium-stage-metrics.ts`, que escala mesa y pedestal con el producto.
 *
 * Reglas:
 *  · el asiento queda en Y=0; el pedestal arranca 0,6 mm abajo para evitar
 *    z-fighting con la base de la tabla/caja/mate;
 *  · los focos son decorado + relleno cálido: la iluminación base de la escena
 *    sigue siendo la misma para no alterar el color real de los productos;
 *  · sin sombras proyectadas (igual que el prototipo) para cuidar mobile.
 * ============================================================================ */

import { useEffect, useMemo, type ReactNode } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { premiumStageMetrics, type PremiumStageMetrics } from './premium-stage-metrics';

/** Aire bajo la base del producto (mm). */
const SEAT_Y_MM = -0.6;

/* -------------------------------------------------------------------------- */
/* PRNG y canvas                                                              */
/* -------------------------------------------------------------------------- */

/** Mulberry32: la misma mesa en editor y visor, sin parpadeos entre montajes. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas2d(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  return ctx ? { canvas, ctx } : null;
}

/* -------------------------------------------------------------------------- */
/* Texturas procedurales                                                      */
/* -------------------------------------------------------------------------- */

interface StageMaterialTextures {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

let woodTexturesCache: StageMaterialTextures | null = null;
let marbleTexturesCache: StageMaterialTextures | null = null;

function finishTexture(texture: THREE.CanvasTexture, sRGB: boolean): THREE.CanvasTexture {
  if (sRGB) texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** Nogal oscuro: listones, vetas largas, un nudo y poros finos. */
function createWoodTextures(): StageMaterialTextures | null {
  if (woodTexturesCache) return woodTexturesCache;
  const size = 1024;
  const color = canvas2d(size, size);
  const bump = canvas2d(size, size);
  const rough = canvas2d(size, size);
  if (!color || !bump || !rough) return null;

  const rand = seededRandom(0x5eed_1234);
  const { ctx } = color;
  const bCtx = bump.ctx;
  const rCtx = rough.ctx;

  ctx.fillStyle = '#382113';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#6c6c6c';
  rCtx.fillRect(0, 0, size, size);

  /* Listones ensamblados: bandas horizontales con juntas oscuras. */
  const planks = 7;
  const plankH = size / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * plankH;
    const tone = (rand() - 0.5) * 14;
    ctx.fillStyle =
      tone > 0
        ? `rgba(76, 46, 28, ${Math.abs(tone) / 40})`
        : `rgba(22, 11, 5, ${Math.abs(tone) / 40})`;
    ctx.fillRect(0, y, size, plankH);
    ctx.fillStyle = 'rgba(15, 8, 4, 0.55)';
    ctx.fillRect(0, y, size, 2);
    bCtx.fillStyle = 'rgba(35, 35, 35, 0.8)';
    bCtx.fillRect(0, y, size, 2);
  }

  /* Vetas longitudinales orgánicas sobre los tres mapas. */
  for (let i = 0; i < 620; i++) {
    const baseY = rand() * size;
    const thickness = 0.8 + rand() * 5;
    const dark = rand() > 0.32;
    const frequency = 0.003 + rand() * 0.006;
    const amplitude = 2 + rand() * 7;
    const phase = rand() * Math.PI * 2;

    ctx.strokeStyle = dark
      ? `rgba(22, 11, 5, ${0.14 + rand() * 0.28})`
      : `rgba(92, 57, 34, ${0.1 + rand() * 0.2})`;
    bCtx.strokeStyle = dark ? 'rgba(92, 92, 92, 0.26)' : 'rgba(158, 158, 158, 0.22)';
    rCtx.strokeStyle = dark ? 'rgba(135, 135, 135, 0.22)' : 'rgba(85, 85, 85, 0.22)';
    ctx.lineWidth = thickness;
    bCtx.lineWidth = thickness;
    rCtx.lineWidth = thickness;

    ctx.beginPath();
    bCtx.beginPath();
    rCtx.beginPath();
    for (let x = 0; x <= size; x += 32) {
      const y =
        baseY +
        Math.sin(x * frequency + phase) * amplitude +
        Math.cos(x * frequency * 2.3) * (amplitude * 0.35);
      if (x === 0) {
        ctx.moveTo(x, y);
        bCtx.moveTo(x, y);
        rCtx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
        bCtx.lineTo(x, y);
        rCtx.lineTo(x, y);
      }
    }
    ctx.stroke();
    bCtx.stroke();
    rCtx.stroke();
  }

  /* Nudo natural: anillos elípticos suaves, sin “ojo de tigre”. */
  const knotX = size * (0.28 + rand() * 0.4);
  const knotY = size * (0.25 + rand() * 0.45);
  for (let ring = 1; ring <= 12; ring++) {
    ctx.strokeStyle = `rgba(20, 10, 4, ${0.26 - ring * 0.015})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(knotX, knotY, ring * 10, ring * 3.2, 0.08, 0, Math.PI * 2);
    ctx.stroke();
  }

  /* Poros cortos: rompen la lectura de veta dibujada. */
  for (let i = 0; i < 7000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 6 + rand() * 18;
    ctx.fillStyle = 'rgba(16, 8, 3, 0.24)';
    ctx.fillRect(x, y, len, 1);
    bCtx.fillStyle = 'rgba(65, 65, 65, 0.3)';
    bCtx.fillRect(x, y, len, 1);
  }

  woodTexturesCache = {
    map: finishTexture(new THREE.CanvasTexture(color.canvas), true),
    bumpMap: finishTexture(new THREE.CanvasTexture(bump.canvas), false),
    roughnessMap: finishTexture(new THREE.CanvasTexture(rough.canvas), false),
  };
  return woodTexturesCache;
}

/** Mármol negro con vetas ramificadas y nubosidad mineral. */
function createMarbleTextures(): StageMaterialTextures | null {
  if (marbleTexturesCache) return marbleTexturesCache;
  const size = 1024;
  const color = canvas2d(size, size);
  const bump = canvas2d(size, size);
  const rough = canvas2d(size, size);
  if (!color || !bump || !rough) return null;

  const rand = seededRandom(0x51ed_270b);
  const { ctx } = color;
  const bCtx = bump.ctx;
  const rCtx = rough.ctx;

  ctx.fillStyle = '#141518';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#5c5c5c';
  rCtx.fillRect(0, 0, size, size);

  /* Nubosidad: manchas radiales apenas visibles que rompen el negro plano. */
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const radius = 28 + rand() * 130;
    const lighter = rand() > 0.35;

    const grad = ctx.createRadialGradient(x, y, 4, x, y, radius);
    grad.addColorStop(0, lighter ? 'rgba(44, 47, 54, 0.22)' : 'rgba(10, 11, 13, 0.28)');
    grad.addColorStop(1, 'rgba(20, 21, 24, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    const roughGrad = rCtx.createRadialGradient(x, y, 4, x, y, radius);
    roughGrad.addColorStop(0, lighter ? 'rgba(68, 68, 68, 0.25)' : 'rgba(115, 115, 115, 0.25)');
    roughGrad.addColorStop(1, 'rgba(92, 92, 92, 0)');
    rCtx.fillStyle = roughGrad;
    rCtx.beginPath();
    rCtx.arc(x, y, radius, 0, Math.PI * 2);
    rCtx.fill();
  }

  const drawVein = (
    startX: number,
    startY: number,
    startAngle: number,
    steps: number,
    widthBase: number,
    opacityBase: number,
    warm: boolean,
    depth: number,
  ) => {
    let x = startX;
    let y = startY;
    let angle = startAngle;
    for (let s = 0; s < steps; s++) {
      const prevX = x;
      const prevY = y;
      angle += (rand() - 0.5) * 0.38;
      const stepLength = 12 + rand() * 12;
      x += Math.cos(angle) * stepLength;
      y += Math.sin(angle) * stepLength;

      const taper = Math.sin((s / steps) * Math.PI);
      const lineWidth = Math.max(0.4, widthBase * (0.35 + taper * 0.85));
      const alpha = opacityBase * (0.3 + taper * 0.8);

      ctx.strokeStyle = warm
        ? `rgba(185, 172, 148, ${alpha * 0.25})`
        : `rgba(170, 178, 190, ${alpha * 0.25})`;
      ctx.lineWidth = lineWidth * 3.8;
      ctx.beginPath();
      ctx.moveTo(prevX, prevY);
      ctx.lineTo(x, y);
      ctx.stroke();

      ctx.strokeStyle = warm
        ? `rgba(222, 210, 188, ${alpha})`
        : `rgba(228, 232, 238, ${alpha})`;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      ctx.moveTo(prevX, prevY);
      ctx.lineTo(x, y);
      ctx.stroke();

      rCtx.strokeStyle = `rgba(32, 32, 32, ${alpha * 0.8})`;
      rCtx.lineWidth = lineWidth * 1.5;
      rCtx.beginPath();
      rCtx.moveTo(prevX, prevY);
      rCtx.lineTo(x, y);
      rCtx.stroke();

      bCtx.strokeStyle = `rgba(148, 148, 148, ${alpha * 0.5})`;
      bCtx.lineWidth = lineWidth;
      bCtx.beginPath();
      bCtx.moveTo(prevX, prevY);
      bCtx.lineTo(x, y);
      bCtx.stroke();

      if (depth < 2 && rand() < 0.075 && steps > 20) {
        drawVein(
          x,
          y,
          angle + (rand() > 0.5 ? 0.55 : -0.55),
          Math.floor(steps * 0.45),
          widthBase * 0.52,
          opacityBase * 0.72,
          warm,
          depth + 1,
        );
      }
    }
  };

  for (let v = 0; v < 10; v++) {
    drawVein(
      rand() * size,
      rand() * size,
      rand() * Math.PI * 2,
      40 + Math.floor(rand() * 30),
      1.4 + rand() * 2,
      0.16 + rand() * 0.2,
      v % 4 === 0,
      0,
    );
  }

  /* Puntas de cuarzo: puntos claros que dan escala al pulido. */
  for (let i = 0; i < 2600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = 'rgba(210, 215, 225, 0.08)';
    ctx.fillRect(x, y, 1.5, 1.5);
    rCtx.fillStyle = 'rgba(25, 25, 25, 0.24)';
    rCtx.fillRect(x, y, 1.5, 1.5);
  }

  marbleTexturesCache = {
    map: finishTexture(new THREE.CanvasTexture(color.canvas), true),
    bumpMap: finishTexture(new THREE.CanvasTexture(bump.canvas), false),
    roughnessMap: finishTexture(new THREE.CanvasTexture(rough.canvas), false),
  };
  return marbleTexturesCache;
}

/** Fondo radial del prototipo: centro apenas más claro, borde casi negro. */
function createBackdropTexture(): THREE.CanvasTexture | null {
  const canvas = canvas2d(1024, 1024);
  if (!canvas) return null;
  const { ctx } = canvas;
  const gradient = ctx.createRadialGradient(512, 420, 30, 512, 512, 760);
  gradient.addColorStop(0, '#23242a');
  gradient.addColorStop(0.45, '#131418');
  gradient.addColorStop(0.85, '#09090b');
  gradient.addColorStop(1, '#050506');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 1024);
  const texture = new THREE.CanvasTexture(canvas.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

let beamTextureCache: THREE.CanvasTexture | null = null;

/** Gradiente del haz: casi opaco en la lente, transparente en la punta. */
function createBeamTexture(): THREE.CanvasTexture | null {
  if (beamTextureCache) return beamTextureCache;
  const canvas = canvas2d(128, 256);
  if (!canvas) return null;
  const gradient = canvas.ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, 'rgba(255, 244, 218, 0.36)');
  gradient.addColorStop(0.35, 'rgba(255, 240, 210, 0.13)');
  gradient.addColorStop(1, 'rgba(255, 240, 210, 0)');
  canvas.ctx.fillStyle = gradient;
  canvas.ctx.fillRect(0, 0, 128, 256);
  beamTextureCache = new THREE.CanvasTexture(canvas.canvas);
  beamTextureCache.colorSpace = THREE.SRGBColorSpace;
  beamTextureCache.needsUpdate = true;
  return beamTextureCache;
}

/* -------------------------------------------------------------------------- */
/* Fondo                                                                      */
/* -------------------------------------------------------------------------- */

function PremiumBackdrop() {
  const scene = useThree((state) => state.scene);

  /* La textura se crea DENTRO del efecto: en Strict Mode el cleanup la libera
   * y la segunda ejecución genera una nueva, en vez de reutilizar una textura
   * ya disposeada. */
  useEffect(() => {
    const texture = createBackdropTexture();
    if (!texture) return;
    const previous = scene.background;
    scene.background = texture;
    return () => {
      if (scene.background === texture) scene.background = previous;
      texture.dispose();
    };
  }, [scene]);

  return null;
}

/* -------------------------------------------------------------------------- */
/* Helpers de geometría                                                       */
/* -------------------------------------------------------------------------- */

/** UV planar para las tapas del lathe (centro de la mesa = centro del canvas). */
function applyPlanarTopUVs(geometry: THREE.BufferGeometry, radius: number): void {
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  if (!position || !uv) return;
  const diameter = Math.max(0.0001, radius * 2);
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / diameter + 0.5, position.getZ(i) / diameter + 0.5);
  }
  uv.needsUpdate = true;
}

interface CylinderBetweenProps {
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  radius: number;
  radialSegments?: number;
  children: ReactNode;
}

/** Cilindro entre dos puntos (patas de trípode), sin cálculos manuales. */
function CylinderBetween({
  from,
  to,
  radius,
  radialSegments = 8,
  children,
}: CylinderBetweenProps) {
  const { position, quaternion, height } = useMemo(() => {
    const start = new THREE.Vector3(...from);
    const end = new THREE.Vector3(...to);
    const direction = end.clone().sub(start);
    const length = Math.max(0.001, direction.length());
    return {
      position: start.clone().add(end).multiplyScalar(0.5).toArray() as [number, number, number],
      quaternion: new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction.normalize(),
      ),
      height: length,
    };
  }, [from, to]);

  return (
    <mesh position={position} quaternion={quaternion}>
      <cylinderGeometry args={[radius, radius, height, radialSegments]} />
      {children}
    </mesh>
  );
}

/* -------------------------------------------------------------------------- */
/* Focos                                                                      */
/* -------------------------------------------------------------------------- */

interface LampConfig {
  x: number;
  z: number;
  color: string;
  power: number;
}

/** Mismas cuatro posiciones/coloridos del prototipo (× radio de mesa). */
const LAMP_CONFIGS: readonly LampConfig[] = [
  { x: 3.9, z: 3.3, color: '#fff1d6', power: 1.45 },
  { x: -3.9, z: 3.3, color: '#e6eeff', power: 0.95 },
  { x: 3.8, z: -3.5, color: '#ffe6ba', power: 1.15 },
  { x: -3.8, z: -3.5, color: '#ffe6ba', power: 1.15 },
];

function StudioLamp({
  config,
  metrics,
  unitMm,
  beamTexture,
}: {
  config: LampConfig;
  metrics: PremiumStageMetrics;
  /** Milímetros por unidad del prototipo (radio de mesa / 4,35). */
  unitMm: number;
  beamTexture: THREE.CanvasTexture | null;
}) {
  const headRadius = metrics.lampHeadRadiusMm;
  const position = useMemo(
    () =>
      new THREE.Vector3(
        config.x * unitMm,
        metrics.lampHeightMm,
        config.z * unitMm,
      ),
    [config.x, config.z, unitMm, metrics.lampHeightMm],
  );
  const target = useMemo(
    () => new THREE.Vector3(0, metrics.lampTargetY, 0),
    [metrics.lampTargetY],
  );
  const targetObject = useMemo(() => {
    const object = new THREE.Object3D();
    object.position.copy(target);
    return object;
  }, [target]);
  const orientation = useMemo(
    () =>
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        target.clone().sub(position).normalize(),
      ),
    [position, target],
  );
  const distance = useMemo(
    () => Math.max(1, position.distanceTo(target)),
    [position, target],
  );

  const barrelLength = headRadius * 2.55;
  const poleRadius = Math.max(0.9, unitMm * 0.048);
  const poleHeight = position.y - metrics.floorY - headRadius;
  const lowerPoleHeight = poleHeight * 0.55;
  const upperPoleHeight = poleHeight * 0.5;
  const beamGeometry = useMemo(() => {
    const length = Math.max(unitMm * 2, distance * 0.92);
    const geometry = new THREE.CylinderGeometry(
      Math.max(0.8, headRadius * 0.85),
      length * 0.22,
      length,
      24,
      1,
      true,
    );
    geometry.translate(0, -length / 2, 0);
    geometry.rotateX(-Math.PI / 2);
    return geometry;
  }, [distance, headRadius, unitMm]);

  /* Intensidad física (cd) proporcional al cuadrado de la distancia: el
   * escenario se escala con el producto y el relleno debe ser equivalente. */
  const intensity = 80 * Math.pow(distance / 300, 2) * config.power;

  return (
    <group>
      {/* Trípode: pata central + tres patas abiertas hasta el piso. */}
      <mesh position={[position.x, metrics.floorY + lowerPoleHeight * 0.5, position.z]}>
        <cylinderGeometry args={[poleRadius * 1.15, poleRadius * 1.15, lowerPoleHeight, 12]} />
        <meshStandardMaterial color="#16171a" roughness={0.55} metalness={0.45} />
      </mesh>
      <mesh position={[position.x, metrics.floorY + poleHeight * 0.72, position.z]}>
        <cylinderGeometry args={[poleRadius * 0.8, poleRadius * 0.9, upperPoleHeight, 12]} />
        <meshStandardMaterial color="#8a909c" roughness={0.28} metalness={0.85} />
      </mesh>
      <mesh position={[position.x, metrics.floorY + poleHeight * 0.52, position.z]}>
        <cylinderGeometry args={[poleRadius * 1.45, poleRadius * 1.45, unitMm * 0.12, 12]} />
        <meshStandardMaterial color="#16171a" roughness={0.55} metalness={0.45} />
      </mesh>

      {[0, 1, 2].map((leg) => {
        const angle = (leg * Math.PI * 2) / 3 + 0.3;
        const spread = unitMm * 0.72;
        return (
          <CylinderBetween
            key={leg}
            from={[position.x, metrics.floorY + unitMm * 0.48, position.z]}
            to={[
              position.x + Math.cos(angle) * spread,
              metrics.floorY,
              position.z + Math.sin(angle) * spread,
            ]}
            radius={Math.max(0.7, unitMm * 0.03)}
          >
            <meshStandardMaterial color="#16171a" roughness={0.55} metalness={0.45} />
          </CylinderBetween>
        );
      })}

      {/* Horquilla y cabezal orientados al centro del producto. */}
      <group position={position.toArray()} quaternion={orientation}>
        <mesh position={[0, -headRadius * 1.3, -headRadius * 0.15]}>
          <boxGeometry args={[headRadius * 2.5, headRadius * 0.18, headRadius * 0.3]} />
          <meshStandardMaterial color="#16171a" roughness={0.55} metalness={0.45} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh
            key={side}
            position={[side * headRadius * 1.18, -headRadius * 0.62, -headRadius * 0.15]}
          >
            <boxGeometry args={[headRadius * 0.18, headRadius * 1.4, headRadius * 0.28]} />
            <meshStandardMaterial color="#16171a" roughness={0.55} metalness={0.45} />
          </mesh>
        ))}

        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[headRadius, headRadius, barrelLength, 28]} />
          <meshStandardMaterial color="#16171a" roughness={0.55} metalness={0.45} />
        </mesh>

        {[-2, -1, 0, 1, 2].map((fin) => (
          <mesh key={fin} position={[0, 0, fin * headRadius * 0.34]}>
            <torusGeometry args={[headRadius * 1.02, headRadius * 0.055, 8, 24]} />
            <meshStandardMaterial color="#8a909c" roughness={0.28} metalness={0.85} />
          </mesh>
        ))}

        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -barrelLength * 0.57]}>
          <cylinderGeometry args={[headRadius * 0.95, headRadius * 0.77, headRadius * 0.45, 24]} />
          <meshStandardMaterial color="#16171a" roughness={0.55} metalness={0.45} />
        </mesh>

        <mesh position={[0, 0, barrelLength * 0.5]}>
          <torusGeometry args={[headRadius * 1.02, headRadius * 0.1, 10, 28]} />
          <meshStandardMaterial color="#8a909c" roughness={0.28} metalness={0.85} />
        </mesh>

        <mesh position={[0, 0, barrelLength * 0.51]}>
          <circleGeometry args={[headRadius * 0.9, 28]} />
          <meshBasicMaterial color={config.color} toneMapped={false} />
        </mesh>

        {/* Viseras del foco. */}
        {[
          { p: [0, headRadius * 1.09, headRadius * 1.8], r: [-0.52, 0, 0], s: [headRadius * 1.63, headRadius, headRadius * 0.055] },
          { p: [0, -headRadius * 1.09, headRadius * 1.8], r: [0.52, 0, 0], s: [headRadius * 1.63, headRadius, headRadius * 0.055] },
          { p: [headRadius * 1.09, 0, headRadius * 1.8], r: [0, 0.52, 0], s: [headRadius, headRadius * 1.63, headRadius * 0.055] },
          { p: [-headRadius * 1.09, 0, headRadius * 1.8], r: [0, -0.52, 0], s: [headRadius, headRadius * 1.63, headRadius * 0.055] },
        ].map((flap, index) => (
          <mesh
            key={index}
            position={flap.p as [number, number, number]}
            rotation={flap.r as [number, number, number]}
          >
            <boxGeometry args={flap.s as [number, number, number]} />
            <meshStandardMaterial color="#16171a" roughness={0.55} metalness={0.45} />
          </mesh>
        ))}

        {/* Haz volumétrico: cono abierto, aditivo y sin escritura de profundidad. */}
        {beamTexture && (
          <mesh
            geometry={beamGeometry}
            position={[0, 0, barrelLength * 0.52]}
            renderOrder={3}
          >
            <meshBasicMaterial
              map={beamTexture}
              color={config.color}
              transparent
              opacity={0.16}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
              fog={false}
            />
          </mesh>
        )}
      </group>

      <spotLight
        position={position.toArray()}
        target={targetObject}
        color={config.color}
        intensity={intensity}
        distance={metrics.tableRadiusMm * 4.2}
        angle={Math.PI / 6.2}
        penumbra={0.55}
        decay={2}
      />
      <primitive object={targetObject} />
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/* Escenario                                                                  */
/* -------------------------------------------------------------------------- */

export interface PremiumStageProps {
  /** Radio horizontal máximo del producto (mm). */
  subjectRadiusMm: number;
  /** Alto visible del producto (mm). */
  subjectHeightMm: number;
}

export function PremiumStage({ subjectRadiusMm, subjectHeightMm }: PremiumStageProps) {
  const metrics = useMemo(
    () => premiumStageMetrics(subjectRadiusMm, subjectHeightMm),
    [subjectRadiusMm, subjectHeightMm],
  );
  const wood = useMemo(() => createWoodTextures(), []);
  const marble = useMemo(() => createMarbleTextures(), []);
  const beamTexture = useMemo(() => createBeamTexture(), []);

  const pedestalGeometry = useMemo(() => {
    const radius = metrics.pedestalRadiusMm;
    const height = metrics.pedestalHeightMm;
    const bevel1 = radius * 0.012;
    const bevel2 = radius * 0.011;
    const profile = [
      new THREE.Vector2(0, -height),
      new THREE.Vector2(radius - radius * 0.007, -height),
      new THREE.Vector2(radius, -height + radius * 0.007),
      new THREE.Vector2(radius, -bevel1 - bevel2),
      new THREE.Vector2(radius - bevel1 * 0.6, -bevel2),
      new THREE.Vector2(radius - bevel1 - bevel2, 0),
      new THREE.Vector2(0, 0),
    ];
    const geometry = new THREE.LatheGeometry(profile, 144);
    geometry.computeVertexNormals();
    applyPlanarTopUVs(geometry, radius);
    return geometry;
  }, [metrics.pedestalRadiusMm, metrics.pedestalHeightMm]);

  const tableGeometry = useMemo(() => {
    const radius = metrics.tableRadiusMm;
    const thickness = metrics.tableThicknessMm;
    const profile = [
      new THREE.Vector2(0, -thickness),
      new THREE.Vector2(radius * 0.963, -thickness),
      new THREE.Vector2(radius * 0.972, -thickness + radius * 0.011),
      new THREE.Vector2(radius * 0.993, -thickness + radius * 0.019),
      new THREE.Vector2(radius, -thickness + radius * 0.028),
      new THREE.Vector2(radius, -radius * 0.0126),
      new THREE.Vector2(radius * 0.994, -radius * 0.0046),
      new THREE.Vector2(radius * 0.986, 0),
      new THREE.Vector2(0, 0),
    ];
    const geometry = new THREE.LatheGeometry(profile, 160);
    geometry.computeVertexNormals();
    applyPlanarTopUVs(geometry, radius);
    return geometry;
  }, [metrics.tableRadiusMm, metrics.tableThicknessMm]);

  const unitMm = metrics.tableRadiusMm / 4.35;
  const apronHeight = Math.max(8, unitMm * 0.24);
  const pillarHeight = Math.max(apronHeight * 2, metrics.tableTopY - metrics.floorY + apronHeight);
  const pillarCenterY =
    metrics.tableTopY - metrics.tableThicknessMm - pillarHeight / 2 + apronHeight * 0.5;

  return (
    <>
      <PremiumBackdrop />
      <fogExp2 attach="fog" args={['#070709', metrics.fogDensity]} />

      <group position={[0, SEAT_Y_MM, 0]}>
        {/* Pedestal de mármol negro pulido. */}
        <mesh geometry={pedestalGeometry}>
          <meshStandardMaterial
            map={marble?.map}
            bumpMap={marble?.bumpMap}
            roughnessMap={marble?.roughnessMap}
            bumpScale={0.22}
            roughness={0.34}
            metalness={0.08}
          />
        </mesh>

        {/* Mesa de nogal con moldura perimetral. */}
        <mesh geometry={tableGeometry} position={[0, metrics.tableTopY, 0]}>
          <meshStandardMaterial
            map={wood?.map}
            bumpMap={wood?.bumpMap}
            roughnessMap={wood?.roughnessMap}
            bumpScale={0.8}
            roughness={0.44}
            metalness={0.04}
          />
        </mesh>

        {/* Faldón y columna central: sostienen la mesa fuera del encuadre. */}
        <mesh position={[0, metrics.tableTopY - metrics.tableThicknessMm - apronHeight / 2, 0]}>
          <cylinderGeometry args={[unitMm * 3.45, unitMm * 3.45, apronHeight, 56]} />
          <meshStandardMaterial
            map={wood?.map}
            bumpMap={wood?.bumpMap}
            roughnessMap={wood?.roughnessMap}
            bumpScale={0.8}
            roughness={0.44}
            metalness={0.04}
          />
        </mesh>
        <mesh position={[0, pillarCenterY, 0]}>
          <cylinderGeometry args={[unitMm * 0.55, unitMm * 0.72, pillarHeight, 40]} />
          <meshStandardMaterial
            map={wood?.map}
            bumpMap={wood?.bumpMap}
            roughnessMap={wood?.roughnessMap}
            bumpScale={0.8}
            roughness={0.44}
            metalness={0.04}
          />
        </mesh>

        {/* Cuatro reflectores de estudio apuntando al producto. */}
        {LAMP_CONFIGS.map((config, index) => (
          <StudioLamp
            key={index}
            config={config}
            metrics={metrics}
            unitMm={unitMm}
            beamTexture={beamTexture}
          />
        ))}
      </group>
    </>
  );
}
