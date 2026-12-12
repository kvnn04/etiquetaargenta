'use client';

/* ============================================================================
 * ESCENA 3D DEL MODO CLIENTE — visor público /v/[linkId] (posición 10A)
 * ÚNICA FUENTE: spec_ficha_comercial_interactiva_shareable_link.md §4 (Ver)
 * ----------------------------------------------------------------------------
 * MISMA LIBRERÍA que la escena del editor (lathe-builder, PBR de color,
 * compositor canónico del grabado y RPM→rad) — pero PARAMETERIZADA por el
 * payload congelado (view-shape) en vez del store del editor: el visitante
 * no tiene sesión, proyecto ni tools.
 *   · SIN guías técnicas, SIN medidas ni numeraciones (§6: "jamás expone
 *     numeraciones… ni en UI ni en DOM");
 *   · marca de agua `YunqueDeIdeas` COCIDA al render cuando el taller dueño
 *     está en plan FREE (se resuelve por request: upgrade/downgrade inmediato);
 *   · giro tenue 0.5 RPM pausable POR EL DEDO: se frena en OrbitControls
 *     'start' y se reanuda en 'end' (el ritmo del giro y la órbita jamás se
 *     resetean — QA3 del swap A↔B);
 *   · cámara fijada UNA vez por el payload (plantilla del CameraRefit del
 *     editor: distancia por silhouette + margen 35%);
 *   · crossfade de variante ≤300 ms: composición de DOS capas del grabado
 *     (la que sale sobre la que entra, alpha animada por el padre) DENTRO de
 *     la misma textura — la malla y los materiales ni se enteran.
 * ============================================================================ */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import {
  resolveMateModel,
  resolveProduct,
  isBoardProduct,
  isBoxProduct,
  isImperialProduct,
  isMateBoxProduct,
  isThermoProduct,
  isTorpedoProduct,
} from '@/lib/catalog';
import { adaptiveLaserBurn, resolveBodyPbr, resolveVirolaPbr } from '@/lib/color';
import { composeEngravingCanvas, composeEngravingHeightCanvas } from '@/lib/compose-engraving';
import {
  composeTorpedoBandReliefMaps,
  TORPEDO_BAND_RELIEF_H,
  TORPEDO_BAND_RELIEF_W,
} from '@/lib/torpedo-band-engraving';
import { normalizeThermoConfig, clampThermoRotation } from '@/lib/thermo';
import { normalizeBoardConfig } from '@/lib/board';
import { normalizeMateBoxConfig } from '@/lib/matebox';
import { thermoAssetAspect } from '@/lib/compose-thermo-engraving';
import { rpmToRadPerSec } from '@/lib/virola';
import ThermoProductView from '@/components/thermo/thermo-product';
import BoxProductView from '@/components/box/box-product';
import BoardProductView from '@/components/board/board-product';
import MateBoxProductView from '@/components/matebox/matebox-product';
import ImperialProductView from '@/components/imperial/imperial-product';
import TorpedoProductView from '@/components/torpedo/torpedo-product';
import WatermarkLayer from '@/components/studio/watermark-layer';
import { BOX_CAMERA_OFFSET_MM, boxFramingMm } from '@/three/box-builder';
import { BOARD_CAMERA_OFFSET_MM, boardFramingMm } from '@/three/board-builder';
import { MATEBOX_CAMERA_OFFSET_MM, mateboxFramingMm } from '@/three/matebox-builder';
import {
  buildBodyGeometry,
  buildMateInnerCavityGeometry,
  buildVirolaTopGeometry,
  buildVirolaOuterWallGeometry,
  buildVirolaInnerWallGeometry,
  mateHasWoodInterior,
} from '@/three/lathe-builder';
import {
  buildCamioneroBodyGeometry,
  buildCamioneroVirolaRimGeometry,
  camioneroDimensions,
} from '@/three/camionero-builder';
import {
  VIROLA_SKIRT_HEIGHT_MM,
  VIROLA_INNER_DROP_MM,
  VIROLA_COVER_BELOW_SEAM_MM,
} from '@/three/visual-skeleton';
import { LINK_VIEWER_SPIN_RPM } from '@/lib/links/states';
import type { PublicLinkView, PublicVariantView } from '@/lib/links/view-shape';
import {
  CAMERA_FOV_DEG,
  CAMERA_OFFSET_MM,
  CAMERA_TARGET_Y_MM,
  fitCameraDistanceMm,
  productBaseLiftMm,
  productFramingMm,
  thermoFramingMm,
} from '@/three/framing';
import { StudioEnvironment } from '@/three/studio-environment';
import { PremiumStage } from '@/three/premium-stage';
import { woodGrainTexture } from '@/three/wood-grain';
import { createEngravingMaterial, ENGRAVING_LIFT_MM } from '@/three/engraving-material';
import {
  createTorpedoBandReliefMaterial,
  setTorpedoDesignAnisotropy,
} from '@/three/torpedo-design-material';
import {
  LEATHER_MIN_ORBIT_DISTANCE_MM,
  LEATHER_RAKING_LIGHT,
} from '@/three/leather-lighting';
import {
  buildTorpedoBandEngravingGeometry,
  torpedoDimensions,
} from '@/three/torpedo-builder';

/** Mismo encuadre del editor (QA: la variante se presenta igual que en el estudio). */
const FIELD_OF_VIEW_DEG = CAMERA_FOV_DEG;
/* El asset publicado se re-encoda a ≤1024² (R3 de links): el canvas del visor
 * conserva esa resolución y el relieve se deriva de la misma máscara. */
const ENGRAVING_CANVAS_PX = 1024;

type GeometryCache = Map<string, THREE.BufferGeometry>;
const bodyCache: GeometryCache = new Map();
const virolaCache: GeometryCache = new Map();

function cached(key: string, make: () => THREE.BufferGeometry, cache: GeometryCache): THREE.BufferGeometry {
  const hit = cache.get(key);
  if (hit) return hit;
  const geo = make();
  cache.set(key, geo);
  return geo;
}

/** Capa de grabado compuesta para el swap A/B/C (el paspa corre el rAF). */
export interface ViewerEngravingLayer {
  variant: PublicVariantView | null;
  asset: HTMLCanvasElement | null;
  /** Sincada en la que sale la capa NO ACTIVA (null ⇒ estado estable). */
  alpha: number;
}

/* -------------------------------------------------------------------------- */
/* Cuerpo + virola — mismas mallas/PBR del editor (caches separadas del       */
/* módulo del editor pero idénticas en construcción).                         */
/* -------------------------------------------------------------------------- */

function ViewerBody({ view }: { view: PublicLinkView }) {
  const product = useMemo(() => resolveMateModel(view.mate.modelId), [view.mate.modelId]);
  /* Camionero: el cuerpo escala con D_ext y la madera reemplaza la banda. */
  const camioneroDims = useMemo(
    () =>
      product.id === 'camionero'
        ? camioneroDimensions(product, view.mate.intDiameter, view.mate.extDiameter)
        : null,
    [product, view.mate.intDiameter, view.mate.extDiameter],
  );
  const geometry = useMemo(
    () =>
      camioneroDims
        ? cached(
            `camioneroBody:${product.id}:${view.mate.intDiameter}:${view.mate.extDiameter}`,
            () => buildCamioneroBodyGeometry(product, camioneroDims),
            bodyCache,
          )
        : cached(
            `body:${product.id}:${view.mate.intDiameter}`,
            () => buildBodyGeometry(product, view.mate.intDiameter),
            bodyCache,
          ),
    [product, camioneroDims, view.mate.intDiameter, view.mate.extDiameter],
  );
  /* Camionero: interior de madera con el mismo material del cuerpo. */
  const cavity = useMemo(
    () =>
      mateHasWoodInterior(product)
        ? cached(
            `cavity:${product.id}:${view.mate.intDiameter}`,
            () => buildMateInnerCavityGeometry(product.shape, view.mate.intDiameter),
            bodyCache,
          )
        : null,
    [product, view.mate.intDiameter],
  );

  const material = useMemo(() => {
    const pbr = resolveBodyPbr(view.mate.cupMaterial, view.mate.cupColor);
    const grain = woodGrainTexture();
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color(pbr.color),
      roughness: pbr.roughness,
      metalness: pbr.metalness,
      map: grain ?? undefined,
      bumpMap: grain ?? undefined,
      bumpScale: 0.25,
    });
  }, [view.mate.cupMaterial, view.mate.cupColor]);

  return (
    <group>
      <mesh geometry={geometry} material={material} castShadow={false} receiveShadow={false} />
      {cavity && (
        <mesh geometry={cavity} material={material} castShadow={false} receiveShadow={false} />
      )}
    </group>
  );
}

function ViewerVirola({ view }: { view: PublicLinkView }) {
  const product = useMemo(() => resolveMateModel(view.mate.modelId), [view.mate.modelId]);
  const { extDiameter, intDiameter } = view.mate;
  const totalHeightMm = product.shape.totalHeightMm;
  const sealOverlapMm = product.shape.sealOverlapMm;
  const topY = totalHeightMm + sealOverlapMm;
  const skirtBottomY = totalHeightMm - VIROLA_SKIRT_HEIGHT_MM + VIROLA_COVER_BELOW_SEAM_MM;
  const innerBottomY = topY - VIROLA_INNER_DROP_MM;

  /* Camionero: sin banda; el cuerpo de madera llega al borde de la virola y
   * el metal se reduce a un aro corto con solapa inferior. */
  const camioneroDims = useMemo(
    () =>
      product.id === 'camionero'
        ? camioneroDimensions(product, intDiameter, extDiameter)
        : null,
    [product, intDiameter, extDiameter],
  );

  const topGeometry = useMemo(
    () =>
      cached(
        `virolaTop:${intDiameter}:${extDiameter}`,
        () => buildVirolaTopGeometry(intDiameter, extDiameter),
        virolaCache,
      ),
    [intDiameter, extDiameter],
  );
  const outerWallGeometry = useMemo(
    () =>
      camioneroDims
        ? cached(
            `camioneroRim:${product.id}:${intDiameter}:${extDiameter}:${topY}`,
            () => buildCamioneroVirolaRimGeometry(camioneroDims),
            virolaCache,
          )
        : cached(
            `virolaOuter:${extDiameter}:${topY}:${skirtBottomY}`,
            () => buildVirolaOuterWallGeometry(extDiameter, topY, skirtBottomY),
            virolaCache,
          ),
    [product.id, camioneroDims, extDiameter, topY, skirtBottomY],
  );
  /* El Camionero muestra el interior de madera desde el anillo: su virola no
   * lleva la pared interior metálica. */
  const showInnerWall = !mateHasWoodInterior(product);
  const innerWallGeometry = useMemo(
    () =>
      showInnerWall
        ? cached(
            `virolaInner:${intDiameter}:${topY}:${innerBottomY}`,
            () => buildVirolaInnerWallGeometry(intDiameter, topY, innerBottomY),
            virolaCache,
          )
        : null,
    [showInnerWall, intDiameter, topY, innerBottomY],
  );

  const virolaMaterial = useMemo(() => {
    const pbr = resolveVirolaPbr(view.mate.metal, view.mate.virolaColor);
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color(pbr.color),
      metalness: pbr.metalness,
      roughness: pbr.roughness,
      side: THREE.DoubleSide,
    });
  }, [view.mate.metal, view.mate.virolaColor]);

  return (
    <group>
      <mesh geometry={topGeometry} material={virolaMaterial} position={[0, topY, 0]} castShadow receiveShadow />
      <mesh geometry={outerWallGeometry} material={virolaMaterial} castShadow receiveShadow />
      {innerWallGeometry && <mesh geometry={innerWallGeometry} material={virolaMaterial} />}
    </group>
  );
}

/* -------------------------------------------------------------------------- */
/* Imperial del visor: mismas piezas del prototipo que el editor, con el PBR  */
/* congelado en el payload del link (sin store ni sesión).                    */
/* -------------------------------------------------------------------------- */

function ViewerImperial({
  view,
  bodyCanvas,
  bandCanvas,
}: {
  view: PublicLinkView;
  bodyCanvas: HTMLCanvasElement | null;
  bandCanvas: HTMLCanvasElement | null;
}) {
  const product = useMemo(() => resolveMateModel(view.mate.modelId), [view.mate.modelId]);
  const bodyPbr = useMemo(
    () => resolveBodyPbr(view.mate.cupMaterial, view.mate.cupColor),
    [view.mate.cupMaterial, view.mate.cupColor],
  );
  const metalPbr = useMemo(
    () => resolveVirolaPbr(view.mate.metal, view.mate.virolaColor),
    [view.mate.metal, view.mate.virolaColor],
  );

  /* Identidad estable por canvas+bloque: evita recomponer las texturas en
   * cada render del visor (giro/crossfade) — el material nuevo solo nace si
   * cambia el payload o termina de cargar la imagen. */
  const bodyDesign = useMemo(
    () =>
      bodyCanvas && view.mate.imperialBody
        ? { canvas: bodyCanvas, config: view.mate.imperialBody.config }
        : null,
    [bodyCanvas, view.mate.imperialBody],
  );
  const bandDesign = useMemo(
    () =>
      bandCanvas && view.mate.imperialBand
        ? { canvas: bandCanvas, config: view.mate.imperialBand.config }
        : null,
    [bandCanvas, view.mate.imperialBand],
  );

  return (
    <ImperialProductView
      product={product}
      intDiameterMm={view.mate.intDiameter}
      extDiameterMm={view.mate.extDiameter}
      bodyColor={bodyPbr.color}
      bodyRoughness={bodyPbr.roughness}
      bodyMetalness={bodyPbr.metalness}
      metalColor={metalPbr.color}
      metalRoughness={metalPbr.roughness}
      metalMetalness={metalPbr.metalness}
      bodyDesign={bodyDesign}
      bandDesign={bandDesign}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Torpedo del visor: cuerpo de cuero, gourd, banda metálica cónica y base con  */
/* las cotas FIJAS del prototipo y el PBR congelado en el payload.              */
/* -------------------------------------------------------------------------- */

function ViewerTorpedo({
  view,
  bodyCanvas,
}: {
  view: PublicLinkView;
  bodyCanvas: HTMLCanvasElement | null;
}) {
  const product = useMemo(() => resolveMateModel(view.mate.modelId), [view.mate.modelId]);
  const bodyPbr = useMemo(
    () => resolveBodyPbr(view.mate.cupMaterial, view.mate.cupColor),
    [view.mate.cupMaterial, view.mate.cupColor],
  );
  const metalPbr = useMemo(
    () => resolveVirolaPbr(view.mate.metal, view.mate.virolaColor),
    [view.mate.metal, view.mate.virolaColor],
  );

  const bodyDesign = useMemo(
    () =>
      bodyCanvas && view.mate.torpedoBody
        ? { canvas: bodyCanvas, config: view.mate.torpedoBody.config }
        : null,
    [bodyCanvas, view.mate.torpedoBody],
  );

  return (
    <TorpedoProductView
      product={product}
      bodyColor={bodyPbr.color}
      bodyRoughness={bodyPbr.roughness}
      bodyMetalness={bodyPbr.metalness}
      metalColor={metalPbr.color}
      metalRoughness={metalPbr.roughness}
      metalMetalness={metalPbr.metalness}
      bodyDesign={bodyDesign}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Grabado con crossfade: UNA textura recompuesta por capa (máscara anular +  */
/* quemado iguales que el editor — la variante solo cambia sus 3 configs).    */
/* -------------------------------------------------------------------------- */

function ViewerEngraving({ view, layers }: { view: PublicLinkView; layers: ViewerEngravingLayer[] }) {
  const { extDiameter, intDiameter, virolaColor, modelId } = view.mate;
  const product = useMemo(() => resolveMateModel(modelId), [modelId]);
  /* Torpedo: banda metálica cónica FIJA (cono Ø≈71.8 → brida Ø≈89.9),
   * independiente de los sliders congelados en el payload. */
  const fixed = product.fixed;
  const torpedoBandInvert = view.mate.torpedoBand?.invert ?? false;
  const torpedoDims = useMemo(
    () => (fixed ? torpedoDimensions(product) : null),
    [fixed, product],
  );
  const ringIntDiameter = fixed?.engravingInnerDiameterMm ?? intDiameter;
  const ringExtDiameter = fixed?.engravingOuterDiameterMm ?? extDiameter;
  const topY = fixed
    ? fixed.totalHeightMm
    : product.shape.totalHeightMm + product.shape.sealOverlapMm;

  const geometry = useMemo(
    () =>
      torpedoDims
        ? buildTorpedoBandEngravingGeometry(torpedoDims, ENGRAVING_LIFT_MM)
        : cached(
            `virolaTop:${ringIntDiameter}:${ringExtDiameter}`,
            () => buildVirolaTopGeometry(ringIntDiameter, ringExtDiameter),
            virolaCache,
          ),
    [torpedoDims, ringIntDiameter, ringExtDiameter],
  );

  /* El grabado del Torpedo va sobre la banda metálica como RELIEVE
   * (altura/normal + AO/rugosidad) y conserva el color real del metal. La
   * virola sigue con el quemado adaptativo por luminancia del acabado. */
  const burn = useMemo(() => adaptiveLaserBurn(virolaColor), [virolaColor]);
  const metalPbr = useMemo(
    () => resolveVirolaPbr(view.mate.metal, virolaColor),
    [view.mate.metal, virolaColor],
  );

  const {
    canvas,
    heightCanvas,
    normalCanvas,
    texture,
    heightTexture,
    normalTexture,
    offscreen,
  } = useMemo(() => {
    /* Torpedo: tira panorámica de la banda con el relieve a 2048×512
     * (altura R + rugosidad G); el resto conserva el canvas polar cuadrado. */
    const width = fixed ? TORPEDO_BAND_RELIEF_W : ENGRAVING_CANVAS_PX;
    const height = fixed ? TORPEDO_BAND_RELIEF_H : ENGRAVING_CANVAS_PX;
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const h = document.createElement('canvas');
    h.width = width;
    h.height = height;
    const n = document.createElement('canvas');
    n.width = fixed ? width : 1;
    n.height = fixed ? height : 1;
    const o = document.createElement('canvas');
    o.width = width;
    o.height = height;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = fixed ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    const heightTex = new THREE.CanvasTexture(h);
    heightTex.colorSpace = THREE.NoColorSpace;
    heightTex.wrapS = fixed ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    heightTex.wrapT = THREE.ClampToEdgeWrapping;
    const normalTex = new THREE.CanvasTexture(n);
    normalTex.colorSpace = THREE.NoColorSpace;
    normalTex.wrapS = fixed ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    normalTex.wrapT = THREE.ClampToEdgeWrapping;
    return {
      canvas: c,
      heightCanvas: h,
      normalCanvas: n,
      texture: tex,
      heightTexture: heightTex,
      normalTexture: normalTex,
      offscreen: o,
    };
  }, [fixed]);

  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const maxAnisotropy = gl.capabilities.getMaxAnisotropy();
    texture.anisotropy = maxAnisotropy;
    heightTexture.anisotropy = maxAnisotropy;
    normalTexture.anisotropy = maxAnisotropy;
    texture.needsUpdate = true;
    heightTexture.needsUpdate = true;
    normalTexture.needsUpdate = true;
  }, [texture, heightTexture, normalTexture, gl]);

  /* Capa 1 (nueva) abajo; capas que SALDEN encima con su alpha — crossfade
   * de textura sin tocar malla, materiales ni cámara (QA3). */
  useEffect(() => {
    const [main, ...fading] = layers;

    /* Mismo compositor que el editor y la Ficha HD: en el Torpedo la banda
     * recibe solo altura/normal (relieve); en el resto, la máscara anular. */
    const paint = (
      colorTarget: HTMLCanvasElement,
      heightTarget: HTMLCanvasElement | null,
      normalTarget: HTMLCanvasElement | null,
      layer: ViewerEngravingLayer,
    ) => {
      if (fixed && torpedoDims) {
        if (!heightTarget || !normalTarget) return;
        composeTorpedoBandReliefMaps(
          { height: heightTarget, normal: normalTarget },
          layer.asset,
          layer.variant?.rotationDeg ?? 0,
          layer.variant?.mirror ?? false,
          layer.variant?.scalePct ?? 100,
          torpedoDims.bandEngravingCircumferenceMm,
          torpedoDims.bandEngravingSlantMm,
          torpedoBandInvert,
        );
      } else {
        composeEngravingCanvas(
          colorTarget,
          layer.asset,
          layer.variant?.rotationDeg ?? 0,
          layer.variant?.mirror ?? false,
          layer.variant?.scalePct ?? 100,
          burn,
          ringIntDiameter / 2,
          ringExtDiameter / 2,
        );
      }
    };

    if (!main) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    } else {
      paint(
        canvas,
        fixed ? heightCanvas : null,
        fixed ? normalCanvas : null,
        main,
      );
      if (fading.length > 0) {
        const ctx = canvas.getContext('2d');
        if (fixed) {
          /* El relieve tiene DOS mapas (normal + altura con AO/rugosidad):
           * el crossfade también los mezcla para que la luz acompañe al metal
           * durante la transición. */
          const offHeight = document.createElement('canvas');
          offHeight.width = canvas.width;
          offHeight.height = canvas.height;
          const offNormal = document.createElement('canvas');
          offNormal.width = canvas.width;
          offNormal.height = canvas.height;
          const hctx = heightCanvas.getContext('2d');
          const nctx = normalCanvas.getContext('2d');
          for (const fade of fading) {
            paint(offscreen, offHeight, offNormal, fade);
            const alpha = Math.max(0, Math.min(1, fade.alpha));
            if (hctx) {
              hctx.globalAlpha = alpha;
              hctx.drawImage(offHeight, 0, 0);
              hctx.globalAlpha = 1;
            }
            if (nctx) {
              nctx.globalAlpha = alpha;
              nctx.drawImage(offNormal, 0, 0);
              nctx.globalAlpha = 1;
            }
          }
        } else {
          for (const fade of fading) {
            paint(offscreen, null, null, fade);
            if (!ctx) continue;
            ctx.globalAlpha = Math.max(0, Math.min(1, fade.alpha));
            ctx.drawImage(offscreen, 0, 0);
            ctx.globalAlpha = 1;
          }
        }
      }
    }
    // La virola deriva el relieve del canvas final (incluye el crossfade).
    if (!fixed) composeEngravingHeightCanvas(heightCanvas, canvas);
    texture.needsUpdate = true;
    heightTexture.needsUpdate = true;
    normalTexture.needsUpdate = true;
  }, [
    canvas,
    heightCanvas,
    normalCanvas,
    texture,
    heightTexture,
    normalTexture,
    offscreen,
    layers,
    burn,
    fixed,
    torpedoDims,
    torpedoBandInvert,
    ringIntDiameter,
    ringExtDiameter,
  ]);

  const material = useMemo(
    () =>
      fixed
        ? createTorpedoBandReliefMaterial(metalPbr, normalTexture, heightTexture)
        : createEngravingMaterial(texture, heightTexture, burn.opacity),
    [fixed, metalPbr, texture, heightTexture, normalTexture, burn.opacity],
  );

  useEffect(() => {
    if (!fixed) material.opacity = burn.opacity;
  }, [material, fixed, burn.opacity]);

  /* Nitidez del relieve en ángulos rasantes (misma anisotropía máxima). */
  useEffect(() => {
    setTorpedoDesignAnisotropy(material, gl.capabilities.getMaxAnisotropy());
  }, [material, gl]);

  if (!layers[0]?.asset || !layers[0]?.variant) return null; // sin asset: banda lisa

  return (
    <mesh
      geometry={geometry}
      material={material}
      /* Torpedo: el cono ya está en su cota de mundo y el lift es radial. */
      position={fixed ? [0, 0, 0] : [0, topY + ENGRAVING_LIFT_MM, 0]}
      renderOrder={1}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Auto-giro 0.5 RPM (pausable por el dedo, se reanuda al soltar — §4).        */
/* -------------------------------------------------------------------------- */

function ViewerSpin({ enabled, groupRef }: { enabled: boolean; groupRef: React.RefObject<THREE.Group | null> }) {
  const speed = rpmToRadPerSec(LINK_VIEWER_SPIN_RPM);
  useFrame((_, delta) => {
    if (!enabled) return;
    const group = groupRef.current;
    if (group) group.rotation.y += speed * Math.min(delta, 0.1);
  });
  return null;
}

/* -------------------------------------------------------------------------- */
/* Encuadre del visor: se fija UNA vez con el aspecto real del contenedor.     */
/* -------------------------------------------------------------------------- */

function ViewerCameraFit({
  sphereRadiusMm,
  targetY,
  cameraOffset,
}: {
  sphereRadiusMm: number;
  targetY: number;
  cameraOffset: readonly [number, number, number];
}) {
  const { camera, size } = useThree();
  const fitted = useRef(false);

  useEffect(() => {
    if (fitted.current || size.width < 2 || size.height < 2) return;
    const target = new THREE.Vector3(0, targetY, 0);
    const dir = new THREE.Vector3(...cameraOffset).normalize();
    camera.position
      .copy(target)
      .addScaledVector(dir, fitCameraDistanceMm(sphereRadiusMm, size.width / size.height));
    fitted.current = true;
  }, [camera, size.width, size.height, sphereRadiusMm, targetY, cameraOffset]);

  return null;
}

/* -------------------------------------------------------------------------- */
/* Escena completa                                                            */
/* -------------------------------------------------------------------------- */

export interface ViewerSceneProps {
  view: PublicLinkView;
  /** Capa ACTIVA del grabado + la que se desvanece (null ⇒ estable). */
  layer: ViewerEngravingLayer;
  fadeLayer: ViewerEngravingLayer | null;
  /** Imperial: fuentes congeladas del cuerpo y la banda (null ⇒ lisos). */
  imperialBodyCanvas?: HTMLCanvasElement | null;
  imperialBandCanvas?: HTMLCanvasElement | null;
  /** Torpedo: fuente congelada del cuerpo de cuero. */
  torpedoBodyCanvas?: HTMLCanvasElement | null;
  /** Plan FREE del taller dueño ⇒ sello YunqueDeIdeas cocido al render. */
  watermark?: boolean;
}

export default function ViewerScene({
  view,
  layer,
  fadeLayer,
  imperialBodyCanvas = null,
  imperialBandCanvas = null,
  torpedoBodyCanvas = null,
  watermark = false,
}: ViewerSceneProps) {
  const groupRef = useRef<THREE.Group | null>(null);
  /* Pausa/reanudación por gesto (§4: "pausable por el dedo"): se frena con el
   * dedo apoyado y el ritmo REANUDA al soltar — la órbita jamás se resetea. */
  const [spinning, setSpinning] = useState(true);

  /* Familia congelada en el payload: el termo reusa su modelo compartido y su
   * propio encuadre vertical; el mate conserva el pipeline de siempre. */
  const catalogProduct = useMemo(() => resolveProduct(view.mate.modelId), [view.mate.modelId]);
  const thermo = isThermoProduct(catalogProduct) ? catalogProduct : null;
  const box = isBoxProduct(catalogProduct) ? catalogProduct : null;
  const board = isBoardProduct(catalogProduct) ? catalogProduct : null;
  const matebox = isMateBoxProduct(catalogProduct) ? catalogProduct : null;
  const torpedo = isTorpedoProduct(catalogProduct) ? catalogProduct : null;
  const mateProduct = useMemo(
    () => (thermo || box || board || matebox ? null : resolveMateModel(view.mate.modelId)),
    [thermo, box, board, matebox, view.mate.modelId],
  );
  /* Imperial (y su variante de base metálica) y Torpedo: misma luz rasante y
   * mismo mínimo de zoom que el editor. */
  const leatherMate =
    !!torpedo || (mateProduct ? isImperialProduct(mateProduct) : false);
  /* La base metálica eleva el grupo para que su apoyo (bolitas o tapa en
   * cruz) quede en Y=0. */
  const productLift = mateProduct
    ? productBaseLiftMm(mateProduct, view.mate.intDiameter, view.mate.extDiameter)
    : 0;
  const thermoConfig = useMemo(() => normalizeThermoConfig(view.mate.thermo), [view.mate.thermo]);
  const boardConfig = useMemo(() => normalizeBoardConfig(view.mate.board), [view.mate.board]);
  const mateboxConfig = useMemo(
    () => normalizeMateBoxConfig(view.mate.matebox),
    [view.mate.matebox],
  );
  /* El payload pudo congelarse con un ángulo viejo fuera del arco libre: el
   * visor lo lleva al límite antes de componer (nunca tapa la manija). */
  const activeAspect = useMemo(() => thermoAssetAspect(layer.asset), [layer.asset]);
  const fadeAspect = useMemo(
    () => thermoAssetAspect(fadeLayer?.asset ?? null),
    [fadeLayer?.asset],
  );
  /* El termo arranca mostrando el GRABADO: se orienta el producto para llevar
   * el centro del diseño al frente (+Z) y el auto-giro sigue desde ahí. Sin
   * esto, un diseño a 90° quedaba de canto y tardaba medio minuto en entrar.
   * Se congela al primer render: un swap A/B/C no debe saltar la cámara. */
  const [initialRotationY] = useState(() => {
    if (!thermo || !layer.variant) return 0;
    const deg = clampThermoRotation(
      thermo.thermo,
      layer.variant.rotationDeg,
      layer.variant.scalePct,
      activeAspect,
    );
    return (-deg * Math.PI) / 180;
  });
  const groupRotation = useMemo<[number, number, number]>(
    () => [0, initialRotationY, 0],
    [initialRotationY],
  );

  const framing = useMemo(() => {
    if (matebox) {
      const f = mateboxFramingMm(matebox.matebox);
      return {
        sphereRadiusMm: f.sphereRadiusMm,
        targetY: f.centerYMm,
        subjectRadiusMm: f.maxRadiusMm,
        subjectHeightMm: f.centerYMm * 2,
      };
    }
    if (board) {
      const f = boardFramingMm(board.board);
      return {
        sphereRadiusMm: f.sphereRadiusMm,
        targetY: f.centerYMm,
        subjectRadiusMm: f.maxRadiusMm,
        subjectHeightMm: board.board.thicknessMm,
      };
    }
    if (box) {
      const f = boxFramingMm(box.box);
      return {
        sphereRadiusMm: f.sphereRadiusMm,
        targetY: f.centerYMm,
        subjectRadiusMm: f.maxRadiusMm,
        subjectHeightMm: box.box.lidTopYMm,
      };
    }
    if (thermo) {
      const f = thermoFramingMm(thermo.thermo);
      return {
        sphereRadiusMm: f.sphereRadiusMm,
        targetY: f.centerYMm,
        subjectRadiusMm: f.maxRadiusMm,
        subjectHeightMm: f.centerYMm * 2,
      };
    }
    const f = productFramingMm(
      mateProduct ?? resolveMateModel(null),
      view.mate.intDiameter,
      view.mate.extDiameter,
    );
    /* Torpedo: centro visual = mitad de su alto fijo (no el centro genérico).
     * Variante metálica: el grupo sube y el punto de mira lo acompaña. */
    const targetY = mateProduct?.fixed
      ? mateProduct.fixed.totalHeightMm / 2 + productLift
      : CAMERA_TARGET_Y_MM + productLift;
    return {
      sphereRadiusMm: f.sphereRadiusMm,
      targetY,
      subjectRadiusMm: f.maxRadiusMm,
      subjectHeightMm: f.heightTopMm,
    };
  }, [board, box, thermo, matebox, mateProduct, productLift, view.mate.intDiameter, view.mate.extDiameter]);

  const orbitTarget = useMemo(
    () => [0, framing.targetY, 0] as [number, number, number],
    [framing.targetY],
  );

  /* La tabla y la caja usan la 3/4 elevada del prototipo; mates/termos
   * conservan su dirección casi frontal. */
  const cameraOffset = matebox
    ? MATEBOX_CAMERA_OFFSET_MM
    : board
      ? BOARD_CAMERA_OFFSET_MM
      : box
        ? BOX_CAMERA_OFFSET_MM
        : CAMERA_OFFSET_MM;

  /* Posición inicial estimada (aspecto 1); ViewerCameraFit la corrige con el
   * aspecto real del contenedor antes del primer frame visible. */
  const camPos = useMemo(() => {
    const target = new THREE.Vector3(0, framing.targetY, 0);
    const dir = new THREE.Vector3(...cameraOffset).normalize();
    return target
      .clone()
      .addScaledVector(dir, fitCameraDistanceMm(framing.sphereRadiusMm, 1))
      .toArray() as [number, number, number];
  }, [framing, cameraOffset]);

  return (
    <Canvas
      camera={{ fov: FIELD_OF_VIEW_DEG, position: camPos, near: 1, far: 4000 }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: false }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <StudioEnvironment />
      {/* Mismo escenario premium que el editor: fondo, mesa, pedestal y focos. */}
      <PremiumStage
        subjectRadiusMm={framing.subjectRadiusMm}
        subjectHeightMm={framing.subjectHeightMm}
      />
      <hemisphereLight intensity={0.55} groundColor="#14100c" color="#fff4e0" />
      <directionalLight position={[200, 260, 220]} intensity={1.15} color="#ffe9c4" />
      <directionalLight position={[-220, 90, -160]} intensity={0.5} color="#9fb4d8" />
      <pointLight position={[0, 40, 170]} intensity={250} distance={600} color="#ffd9a0" />
      {/* Cuero: luz baja y lateral que raspa el grano y el bisel del grabado. */}
      {leatherMate && (
        <directionalLight
          position={LEATHER_RAKING_LIGHT.position}
          intensity={LEATHER_RAKING_LIGHT.intensity}
          color={LEATHER_RAKING_LIGHT.color}
        />
      )}

      <group ref={groupRef} rotation={groupRotation} position={[0, productLift, 0]}>
        {matebox ? (
          <MateBoxProductView
            product={matebox}
            boxColor={mateboxConfig.boxColor}
            handleColor={mateboxConfig.handleColor}
            mode={mateboxConfig.mode}
            posX={mateboxConfig.posX}
            posY={mateboxConfig.posY}
            burnIntensity={mateboxConfig.burnIntensity}
            scalePct={layer.variant?.scalePct ?? matebox.matebox.defaultScalePct}
            asset={layer.asset}
            fade={
              fadeLayer?.asset && fadeLayer.variant
                ? {
                    asset: fadeLayer.asset,
                    mode: mateboxConfig.mode,
                    boxColor: mateboxConfig.boxColor,
                    scalePct: fadeLayer.variant.scalePct,
                    posX: mateboxConfig.posX,
                    posY: mateboxConfig.posY,
                    burnIntensity: mateboxConfig.burnIntensity,
                    alpha: fadeLayer.alpha,
                  }
                : null
            }
          />
        ) : board ? (
          <BoardProductView
            product={board}
            wood={boardConfig.wood}
            posX={boardConfig.posX}
            posY={boardConfig.posY}
            burnIntensity={boardConfig.burnIntensity}
            rotationDeg={layer.variant?.rotationDeg ?? 0}
            scalePct={layer.variant?.scalePct ?? board.board.defaultScalePct}
            asset={layer.asset}
            fade={
              fadeLayer?.asset && fadeLayer.variant
                ? {
                    asset: fadeLayer.asset,
                    rotationDeg: fadeLayer.variant.rotationDeg,
                    scalePct: fadeLayer.variant.scalePct,
                    posX: boardConfig.posX,
                    posY: boardConfig.posY,
                    wood: boardConfig.wood,
                    burnIntensity: boardConfig.burnIntensity,
                    alpha: fadeLayer.alpha,
                  }
                : null
            }
          />
        ) : box ? (
          <BoxProductView
            product={box}
            color={view.mate.box?.color ?? null}
            tint={view.mate.box?.tint ?? 'auto'}
            rotationDeg={layer.variant?.rotationDeg ?? 0}
            scalePct={layer.variant?.scalePct ?? box.box.defaultScalePct}
            asset={layer.asset}
            tintApplies={layer.variant?.tintApplies ?? false}
            fade={
              fadeLayer?.asset && fadeLayer.variant
                ? {
                    asset: fadeLayer.asset,
                    rotationDeg: fadeLayer.variant.rotationDeg,
                    scalePct: fadeLayer.variant.scalePct,
                    tintApplies: fadeLayer.variant.tintApplies,
                    alpha: fadeLayer.alpha,
                  }
                : null
            }
          />
        ) : thermo ? (
          <ThermoProductView
            product={thermo}
            bodyColor={view.mate.cupColor}
            finish={thermoConfig.finish}
            rotationDeg={
              layer.variant
                ? clampThermoRotation(
                    thermo.thermo,
                    layer.variant.rotationDeg,
                    layer.variant.scalePct,
                    activeAspect,
                  )
                : 0
            }
            scalePct={layer.variant?.scalePct ?? thermo.thermo.defaultScalePct}
            mirror={layer.variant?.mirror ?? false}
            offsetYPct={thermoConfig.offsetYPct}
            invert={thermoConfig.invert}
            asset={layer.asset}
            fade={
              fadeLayer?.asset && fadeLayer.variant
                ? {
                    asset: fadeLayer.asset,
                    rotationDeg: clampThermoRotation(
                      thermo.thermo,
                      fadeLayer.variant.rotationDeg,
                      fadeLayer.variant.scalePct,
                      fadeAspect,
                    ),
                    scalePct: fadeLayer.variant.scalePct,
                    mirror: fadeLayer.variant.mirror,
                    alpha: fadeLayer.alpha,
                  }
                : null
            }
          />
        ) : (
          <>
            {torpedo ? (
              <ViewerTorpedo view={view} bodyCanvas={torpedoBodyCanvas} />
            ) : mateProduct && isImperialProduct(mateProduct) ? (
              <ViewerImperial
                view={view}
                bodyCanvas={imperialBodyCanvas}
                bandCanvas={imperialBandCanvas}
              />
            ) : (
              <>
                <ViewerBody view={view} />
                <ViewerVirola view={view} />
              </>
            )}
            <ViewerEngraving view={view} layers={fadeLayer ? [layer, fadeLayer] : [layer]} />
          </>
        )}
      </group>

      {/* La tabla y la caja bolsa no giran solas: el visor queda quieto para
          leer el grabado. */}
      <ViewerSpin enabled={spinning && !board && !matebox} groupRef={groupRef} />
      <ViewerCameraFit
        sphereRadiusMm={framing.sphereRadiusMm}
        targetY={framing.targetY}
        cameraOffset={cameraOffset}
      />
      {/* FREE: sello YunqueDeIdeas sobre el render (mismo componente que el
          editor). PRO/pro_grace: escena limpia. */}
      {watermark && <WatermarkLayer />}
      <OrbitControls
        makeDefault
        enablePan
        enableDamping
        target={orbitTarget}
        /* Imperial/Torpedo: mismo límite de acercamiento que el editor. */
        minDistance={leatherMate ? LEATHER_MIN_ORBIT_DISTANCE_MM : 0}
        onStart={() => setSpinning(false)}
        onEnd={() => setSpinning(true)}
      />
    </Canvas>
  );
}
