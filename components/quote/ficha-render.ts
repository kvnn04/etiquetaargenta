/* ============================================================================
 * MOTOR GRÁFICO DE LA FICHA — ÚNICA FUENTE: spec_detalle_del_modelo_en_ficha.md
 * ----------------------------------------------------------------------------
 * R6 — El ÚNICO motor es `makeQuoteCanvas`: PNG a escala 2× con lado mínimo
 *      2160 px (ancho fijo 1080 CSS × 2), alto ajustado AUTOMÁTICAMENTE al
 *      contenido (9 tarjetas + observaciones + pie del taller) sin superponer
 *      datos con el contacto de WhatsApp. Archivo ≤ 5 MB (el render
 *      embebido pasa por un JPEG intermedio controlado: comprime la única
 *      zona fotorrealista y deja el resto como arte plano, el PNG más liviano).
 * R2 — Encabezado: marca del taller + vista previa HD del render (con las
 *      REGLAS DE ILUMINACIÓN DE LA ESCENA, SIN guías); grilla de 3 secciones
 *      (Producto / Grabado / Acabados) con las 9 tarjetas; tarjeta de Margen
 *      coloreada (verde / ámbar) según estado;
 * R4 — Degradación de marca heredada de `resolveBranding()` (pos 2, única
 *      implementación): sin logo ⇒ escudo con iniciales; sin nombre ⇒
 *      "YunqueDeIdeas · MATE PERSONALIZADO"; sin WhatsApp ⇒ pie sin CTA
 *      claro. La ausencia de datos opcionales jamás bloquea el export
 *      (degradación progresiva).
 * R5 — Observaciones: máximo 2 líneas con truncado elegante a `…` preservando
 *      palabras enteras (única vía: lib/quote/texts). Campo opcional: sin
 *      texto ⇒ el bloque NO se emite (sin bloques vacíos).
 * R7 — El canvas es la composición final SIN marca de agua (el sello del demo
 *      vive en la escena, no en la ficha); el artefacto se adjunta SOLO con
 *      ticket verificado server-side (R7 + contrato pos 8).
 * R8 — Sanidad: guías y overlays JAMÁS aparecen; el grabado se re-proyecta a
 *      ≥2048² (R8 de spec_rotacion) vía el compositor ÚNICO de
 *      lib/compose-engraving (la escena y la ficha comparten el mismo motor).
 * ----------------------------------------------------------------------------
 * Módulo CLIENT-ONLY: el modal lo carga con import() dinámico para que el
 * chunk del motor 3D (three ~600 kB) siga separado del HTML inicial (patrón
 * posición 3). Todo lo puro (textos/formatos/snapshot) vive en lib/quote.
 * ============================================================================ */

import * as THREE from 'three';
import {
  isBoardProduct,
  isBoxProduct,
  isImperialCrossBaseProduct,
  isImperialMetalBaseProduct,
  isImperialProduct,
  isMateBoxProduct,
  isMateThermoGeometry,
  isQuencherGeometry,
  isThermoProduct,
  isTorpedoCrossBaseProduct,
  isTorpedoMetalBaseProduct,
  isTorpedoProduct,
  resolveMateModel,
  resolveProduct,
  type BoardProduct,
  type BoxProduct,
  type MateBoxProduct,
  type ThermoProduct,
} from '@/lib/catalog';
import {
  adaptiveLaserBurn,
  resolveBodyPbr,
  resolveVirolaPbr,
  type BodyPresetId,
  type MetalPresetId,
} from '@/lib/color';
import { composeEngravingCanvas, composeEngravingHeightCanvas } from '@/lib/compose-engraving';
import {
  composeTorpedoBandReliefMaps,
  TORPEDO_BAND_RELIEF_H,
  TORPEDO_BAND_RELIEF_W,
} from '@/lib/torpedo-band-engraving';
import {
  composeThermoEngravingCanvas,
  thermoAssetAspect,
  thermoCanvasHeight,
} from '@/lib/compose-thermo-engraving';
import { boxCanvasHeight, composeBoxPrintCanvas } from '@/lib/compose-box-print';
import { boardCanvasHeight, composeBoardPrintCanvas } from '@/lib/compose-board-print';
import {
  composeMateBoxPrintCanvas,
  createMateBoxCardboardCanvas,
} from '@/lib/compose-matebox-print';
import { boxBodyColor, normalizeBoxConfig } from '@/lib/box';
import { boardWoodById, normalizeBoardConfig } from '@/lib/board';
import {
  mateBoxBodyColor,
  mateBoxHandleColor,
  mateBoxLayout,
  normalizeMateBoxConfig,
} from '@/lib/matebox';
import {
  mateBoxFabricTexture,
  mateBoxHandleGeometry,
  mateboxFrontViewPoseMm,
} from '@/three/matebox-builder';
import { boxLayout, boxProductViewPoseMm } from '@/three/box-builder';
import {
  boardBaseGeometry,
  boardFrameGeometry,
  boardInnerGeometry,
  boardLayout,
  boardTopViewPoseMm,
  boardWoodTexture,
} from '@/three/board-builder';
import {
  clampThermoRotation,
  normalizeThermoConfig,
  thermoBodyPbr,
  thermoEngravingPbr,
  thermoLaserBurn,
  thermoSurface,
} from '@/lib/thermo';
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
  buildImperialBasePlateGeometry,
  buildImperialBaseRegatonsGeometry,
  buildImperialBaseTrimGeometry,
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
  setImperialDesignAnisotropy,
} from '@/three/imperial-design-material';
import {
  buildTorpedoBandEngravingGeometry,
  buildTorpedoBasePlateGeometry,
  buildTorpedoBaseRegatonsGeometry,
  buildTorpedoBaseTrimGeometry,
  buildTorpedoGeometries,
  createTorpedoBandMaterial,
  createTorpedoBandOuterMaterial,
  createTorpedoGourdMaterial,
  createTorpedoLeatherMaterial,
  createTorpedoStitchMaterial,
  torpedoDimensions,
} from '@/three/torpedo-builder';
import {
  createTorpedoBandReliefMaterial,
  createTorpedoBodyDesignMaterial,
  setTorpedoDesignAnisotropy,
} from '@/three/torpedo-design-material';
import { LEATHER_RAKING_LIGHT } from '@/three/leather-lighting';
import type { TorpedoBodyDesignRenderInput } from '@/lib/torpedo-design';
import type {
  ImperialBandDesignRenderInput,
  ImperialBodyDesignRenderInput,
} from '@/lib/imperial-design';
import {
  buildThermoBaseDiscGeometry,
  buildThermoBaseGeometry,
  buildThermoBodyGeometry,
  buildThermoBottomRimGeometry,
  buildThermoCollarGeometry,
  buildThermoEngravingGeometry,
  buildThermoGrooveGeometry,
  buildThermoHandleGeometry,
  buildThermoInnerGeometry,
  buildThermoLidGeometry,
  buildThermoLidRingGeometry,
  buildThermoRimGeometry,
  buildThermoSeamGeometry,
  buildThermoSpinnerGeometry,
  buildThermoStrawGeometry,
  buildThermoSportCapDetailsGeometry,
  buildThermoSportCarabinerGeometry,
  buildThermoSportHandleGeometry,
  buildThermoSportRingGeometry,
  buildThermoSportSpoutGeometry,
  thermoHandleLinks,
  thermoHandleMounts,
} from '@/three/thermo-builder';
import {
  VIROLA_SKIRT_HEIGHT_MM,
  VIROLA_INNER_DROP_MM,
  VIROLA_COVER_BELOW_SEAM_MM,
} from '@/three/visual-skeleton';
import {
  CAMERA_FOV_DEG,
  TOP_VIEW_FIT_MARGIN,
  TOP_VIEW_OFFSET_MM,
  fitCameraDistanceMm,
  productBaseLiftMm,
  productFramingMm,
  thermoFramingMm,
} from '@/three/framing';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { woodGrainTexture } from '@/three/wood-grain';
import { createEngravingMaterial, ENGRAVING_LIFT_MM } from '@/three/engraving-material';
import { wrapObservations } from '@/lib/quote/texts';
import type { FichaSnapshot } from '@/lib/quote/snapshot';

/** FOV de la escena (mismo lente; la ficha usa vista cenital, no la 3/4 del editor). */
const FIELD_OF_VIEW_DEG = CAMERA_FOV_DEG;
/** R8 de spec_rotacion: la re-proyección HD del grabado es ≥2048². */
const ENGRAVING_HD_PX = 2048;

const FONT_STACK = "system-ui, 'Segoe UI', -apple-system, sans-serif";
const font = (px: number, weight = 400) => `${weight} ${px}px ${FONT_STACK}`;

/* -------------------------------------------------------------------------- */
/* Paleta clara premium (decisión del titular: ficha compartida/imprimible)    */
/* -------------------------------------------------------------------------- */

const P = {
  bg: '#F8F2E6',
  card: '#FFFFFF',
  cardBorder: 'rgba(176, 132, 54, 0.24)',
  ink: '#221A10',
  muted: '#6E6355',
  hairline: 'rgba(34, 26, 16, 0.14)',
  gold: '#B08636',
  goldSoft: '#D9B25F',
  safeBg: '#E9F4EC',
  safeInk: '#1B7A3E',
  safeBorder: 'rgba(27, 122, 62, 0.38)',
  riskBg: '#FBF1DE',
  riskInk: '#A95C0A',
  riskBorder: 'rgba(169, 92, 10, 0.35)',
  chipGreen: '#1D9A55',
};

/* -------------------------------------------------------------------------- */
/* R2 — vista previa HD del render (escalena re-proyectada, sin guías)        */
/* -------------------------------------------------------------------------- */

export interface MateViewInput {
  mateModel: string;
  extDiameterMm: number;
  intDiameterMm: number;
  bodyPreset: string;
  metalPreset: string;
  bodyColor: string | null;
  virolaColor: string | null;
  /** pipeline canónico del grabado (pos 6–7) */
  rotationDeg: number;
  mirror: boolean;
  scalePct: number;
  /** ráster de trabajo del diseño (asset de sesión 1024²) o null ⇒ corona lisa */
  designAsset: HTMLCanvasElement | null;
  /** Torpedo: polaridad del relieve de la banda (alto/bajo relieve). */
  torpedoBandInvert?: boolean;
  /** Termo: estado propio del producto (los mates lo ignoran). */
  thermo?: { offsetYPct: number; invert: boolean; finish: string } | null;
  /** Caja: color de cartón y tinte del estampado (las otras familias lo ignoran). */
  box?: { color?: unknown; tint?: unknown } | null;
  /** Tabla: madera, posición del grabado e intensidad de quemado. */
  board?: { wood?: unknown; posX?: unknown; posY?: unknown; burnIntensity?: unknown } | null;
  /** Caja bolsa: modo, colores, posición e intensidad. */
  matebox?: {
    boxColor?: unknown;
    handleColor?: unknown;
    mode?: unknown;
    posX?: unknown;
    posY?: unknown;
    burnIntensity?: unknown;
  } | null;
  /** Caja: true ⇒ el tinte puede teñir el asset (SVG o imagen). */
  boxTintApplies?: boolean;
  /** Imperial: diseño de sesión del cuerpo de cuero (null/ausente ⇒ liso). */
  imperialBodyDesign?: ImperialBodyDesignRenderInput | null;
  /** Imperial: diseño de sesión de la banda metálica (null/ausente ⇒ lisa). */
  imperialBandDesign?: ImperialBandDesignRenderInput | null;
  /** Torpedo: diseño de sesión del cuerpo de cuero (null/ausente ⇒ liso). */
  torpedoBodyDesign?: TorpedoBodyDesignRenderInput | null;
  /** tamaño CSS del encuadre; el framebuffer es CSS × dpr (2× por defecto) */
  widthCss: number;
  heightCss: number;
  dpr?: number;
}

/**
 * Render offscreen del MATE: mismo material PBR, las mismas 4 luces (reglas de
 * iluminación de la escena pos 3–5), mismo fondo y misma geometría de torno —
 * pero SIN guías, SIN pulso de desborde y SIN watermark (R6/R7: guías y
 * watermark jamás salen en outputs). La cámara es CENITAL (≈15° de inclinación
 * sobre la corona) para que el grabado de la virola se lea; la vista 3/4 del
 * editor dejaba el anillo de canto. Grabado re-proyectado a 2048² (R8).
 * Devuelve un canvas 2D y LIBERA el contexto WebGL (la ficha puede repetirse
 * varias veces sin agotar los contextos del navegador).
 */
export function renderMateView(input: MateViewInput): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;

  const catalogProduct = resolveProduct(input.mateModel);
  if (isBoardProduct(catalogProduct)) {
    return renderBoardView(input, catalogProduct);
  }
  if (isBoxProduct(catalogProduct)) {
    return renderBoxView(input, catalogProduct);
  }
  if (isMateBoxProduct(catalogProduct)) {
    return renderMateBoxView(input, catalogProduct);
  }
  if (isThermoProduct(catalogProduct)) {
    return renderThermoView(input, catalogProduct);
  }

  const product = resolveMateModel(input.mateModel);
  const intDiameter = input.intDiameterMm;
  const extDiameter = input.extDiameterMm;
  /* Torpedo: banda metálica cónica FIJA (cono Ø71.8 → brida Ø89.9) y alto del
   * prototipo; los sliders globales no participan. */
  const fixed = product.fixed;
  const engravingInt = fixed?.engravingInnerDiameterMm ?? intDiameter;
  const engravingExt = fixed?.engravingOuterDiameterMm ?? extDiameter;
  const totalHeightMm = product.shape.totalHeightMm;
  const sealOverlapMm = product.shape.sealOverlapMm;
  const topY = fixed ? fixed.totalHeightMm : totalHeightMm + sealOverlapMm;
  /* Variante de base metálica: el grupo entero sube para que el apoyo (bolitas
   * o tapa en cruz) quede en Y=0, igual que en el editor y el visor. */
  const baseLiftMm = productBaseLiftMm(product, intDiameter, extDiameter);
  const skirtBottomY = totalHeightMm - VIROLA_SKIRT_HEIGHT_MM + VIROLA_COVER_BELOW_SEAM_MM;
  const innerBottomY = topY - VIROLA_INNER_DROP_MM;

  const dpr = input.dpr ?? 2;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(dpr);
  renderer.setSize(input.widthCss, input.heightCss, true);
  /* El prototipo usa la anisotropía máxima de la GPU en todas las texturas del
   * cuero; la Ficha HD debe verse igual que el editor. */
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f4f2ec');

  const camera = new THREE.PerspectiveCamera(
    FIELD_OF_VIEW_DEG,
    input.widthCss / input.heightCss,
    1,
    4000,
  );
  /* Ficha/Foto HD: en el Torpedo el grabado vive en la pared cónica de la
   * banda, así que la cámara va de frente y algo por encima apuntando al cono.
   * En el resto de los mates se conserva la vista cenital sobre la corona. */
  const { maxRadiusMm } = productFramingMm(product, intDiameter, extDiameter);
  const torpedoDims = fixed ? torpedoDimensions(product) : null;
  const target = new THREE.Vector3(
    0,
    torpedoDims
      ? (torpedoDims.bandEngravingBaseY + torpedoDims.bandEngravingTopY) / 2 +
        baseLiftMm
      : topY + baseLiftMm,
    0,
  );
  const dir = torpedoDims
    ? new THREE.Vector3(0, 0.45, 1).normalize()
    : new THREE.Vector3(...TOP_VIEW_OFFSET_MM).normalize();
  const dist = fitCameraDistanceMm(
    torpedoDims ? torpedoDims.bandEngravingBaseR : maxRadiusMm,
    input.widthCss / input.heightCss,
    FIELD_OF_VIEW_DEG,
    TOP_VIEW_FIT_MARGIN,
  );
  camera.position.copy(target).addScaledVector(dir, dist);
  camera.lookAt(target);

  /* Luces: los 4 focos EXACTOS de la escena — la ficha muestra lo que el
   * tallerista vio (sanidad compartida con la escena pos 3–5). */
  scene.add(new THREE.HemisphereLight('#fff4e0', '#14100c', 0.55));
  const key = new THREE.DirectionalLight('#ffe9c4', 1.15);
  key.position.set(200, 260, 220);
  scene.add(key);
  const fill = new THREE.DirectionalLight('#9fb4d8', 0.5);
  fill.position.set(-220, 90, -160);
  scene.add(fill);
  const warm = new THREE.PointLight('#ffd9a0', 250, 600);
  warm.position.set(0, 40, 170);
  scene.add(warm);

  /* Cuero Imperial/Torpedo: direccional baja y lateral que raspa el grano y el
   * bisel. El resto de los mates conserva exactamente las cuatro luces. */
  if (fixed || isImperialProduct(product)) {
    const rake = new THREE.DirectionalLight(
      LEATHER_RAKING_LIGHT.color,
      LEATHER_RAKING_LIGHT.intensity,
    );
    rake.position.set(...LEATHER_RAKING_LIGHT.position);
    scene.add(rake);
  }

  /* IBL local (mismo RoomEnvironment que la escena): el metal PBR necesita
   * un entorno para reflejar; sin él la virola sale negra en la ficha. */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTarget = pmrem.fromScene(room, 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.85;
  room.dispose();
  pmrem.dispose();

  const group = new THREE.Group();
  /* La variante de base metálica sube con su grupo: las bolitas (o la tapa en
   * cruz) apoyan en el piso y el encuadre/target ya se calculan con la misma
   * elevación. */
  group.position.y = baseLiftMm;
  scene.add(group);

  const disposables: Array<{ dispose(): void }> = [];

  /* Corona anular plana: la usan el grabado HD y (en los mates de torno) la
   * tapa metálica de la virola. En el Imperial la corona ya vive en su propia
   * malla de virola, pero el grabado sigue proyectándose sobre esta geometría. */
  const geoTop = buildVirolaTopGeometry(engravingInt, engravingExt);
  disposables.push(geoTop);

  const bodyPbr = resolveBodyPbr(input.bodyPreset as BodyPresetId, input.bodyColor);
  const virolaPbr = resolveVirolaPbr(input.metalPreset as MetalPresetId, input.virolaColor);

  let torpedoEngraveGeo: THREE.BufferGeometry | null = null;

  if (fixed) {
    /* Torpedo: cuerpo de cuero hasta el hombro, calabaza, banda metálica
     * cónica (perfil + cono exterior de grabado), base en cruz y costuras. El
     * diseño del cuerpo usa un material DEDICADO; no tiñe la banda, la base ni
     * las costuras. Las variantes suman fleje y tapa; la variante con
     * redonditos suma además los regatones, todo con la MISMA instancia
     * `bandMat` de la banda. */
    const torpedo = buildTorpedoGeometries(product);
    const withFeet = isTorpedoMetalBaseProduct(product);
    const crossBase = isTorpedoCrossBaseProduct(product);
    const metalBase =
      withFeet || crossBase
        ? {
            trim: buildTorpedoBaseTrimGeometry(torpedo.dims),
            plate: buildTorpedoBasePlateGeometry(torpedo.dims),
            regatons: withFeet ? buildTorpedoBaseRegatonsGeometry(torpedo.dims) : null,
          }
        : null;
    const leatherMat = createTorpedoLeatherMaterial(bodyPbr);
    const bandMat = createTorpedoBandMaterial(virolaPbr);
    const bandOuterMat = createTorpedoBandOuterMaterial(virolaPbr);
    const gourdMat = createTorpedoGourdMaterial();
    const stitchMat = createTorpedoStitchMaterial();
    const bodyDesignMat = input.torpedoBodyDesign
      ? createTorpedoBodyDesignMaterial(
          bodyPbr,
          input.torpedoBodyDesign,
          torpedo.dims.scale,
        )
      : null;
    if (bodyDesignMat) {
      setTorpedoDesignAnisotropy(bodyDesignMat, maxAnisotropy);
    }

    group.add(new THREE.Mesh(torpedo.body, bodyDesignMat ?? leatherMat));
    group.add(new THREE.Mesh(torpedo.gourd, gourdMat));
    group.add(new THREE.Mesh(torpedo.band, bandMat));
    group.add(new THREE.Mesh(torpedo.bandEngraving, bandOuterMat));
    group.add(new THREE.Mesh(torpedo.base, leatherMat));
    group.add(new THREE.Mesh(torpedo.hub, leatherMat));
    group.add(new THREE.Mesh(torpedo.stitches, stitchMat));
    if (metalBase) {
      group.add(new THREE.Mesh(metalBase.trim, bandMat));
      group.add(new THREE.Mesh(metalBase.plate, bandMat));
      if (metalBase.regatons) {
        group.add(new THREE.Mesh(metalBase.regatons, bandMat));
      }
    }

    torpedoEngraveGeo = buildTorpedoBandEngravingGeometry(
      torpedo.dims,
      ENGRAVING_LIFT_MM,
    );

    disposables.push(
      torpedo.body,
      torpedo.gourd,
      torpedo.band,
      torpedo.bandEngraving,
      torpedo.base,
      torpedo.hub,
      torpedo.stitches,
      ...(metalBase ? [metalBase.trim, metalBase.plate] : []),
      ...(metalBase?.regatons ? [metalBase.regatons] : []),
      torpedoEngraveGeo,
      leatherMat,
      bandMat,
      bandOuterMat,
      gourdMat,
      stitchMat,
    );
    if (bodyDesignMat) {
      /* bumpMap y displacementMap comparten la MISMA textura de altura; el
       * normalMap es un mapa propio del mismo relieve. */
      const bodyTextures = new Set([
        bodyDesignMat.map,
        bodyDesignMat.bumpMap,
        bodyDesignMat.displacementMap,
        bodyDesignMat.normalMap,
        bodyDesignMat.roughnessMap,
      ]);
      for (const texture of bodyTextures) texture?.dispose();
      disposables.push(bodyDesignMat);
    }
  } else if (isImperialProduct(product)) {
    /* Imperial: 7 mallas del prototipo (cuerpo, calabaza, virola, banda, base,
     * disco y costuras) con los mismos presets/HEX del editor. Los diseños de
     * cuerpo/banda usan materiales DEDICADOS: el cuerpo no tiñe base ni disco y
     * la banda no tiñe la virola. Las variantes agregan fleje y tapa; la
     * variante con redonditos suma los regatones, todo con la MISMA instancia
     * `metalMat` de la virola. */
    const imperial = buildImperialGeometries(product, intDiameter, extDiameter);
    const withFeet = isImperialMetalBaseProduct(product);
    const crossBase = isImperialCrossBaseProduct(product);
    const metalBase =
      withFeet || crossBase
        ? {
            trim: buildImperialBaseTrimGeometry(imperial.dims),
            plate: buildImperialBasePlateGeometry(imperial.dims),
            regatons: withFeet ? buildImperialBaseRegatonsGeometry(imperial.dims) : null,
          }
        : null;
    const leatherMat = createImperialLeatherMaterial(bodyPbr);
    const metalMat = createImperialMetalMaterial(virolaPbr);
    const gourdMat = createImperialGourdMaterial();
    const stitchMat = createImperialStitchMaterial();
    const bodyDesignMat = input.imperialBodyDesign
      ? createImperialBodyDesignMaterial(
          bodyPbr,
          input.imperialBodyDesign,
          imperial.dims.scaleY,
        )
      : null;
    if (bodyDesignMat) {
      setImperialDesignAnisotropy(bodyDesignMat, maxAnisotropy);
    }
    const bandDesignMat = input.imperialBandDesign
      ? createImperialBandDesignMaterial(
          virolaPbr,
          input.imperialBandDesign,
          imperialBandMetrics(imperial.dims),
        )
      : null;

    group.add(new THREE.Mesh(imperial.body, bodyDesignMat ?? leatherMat));
    group.add(new THREE.Mesh(imperial.gourd, gourdMat));
    group.add(new THREE.Mesh(imperial.base, leatherMat));
    group.add(new THREE.Mesh(imperial.hub, leatherMat));
    group.add(new THREE.Mesh(imperial.stitches, stitchMat));
    group.add(new THREE.Mesh(imperial.virola, metalMat));
    group.add(new THREE.Mesh(imperial.band, bandDesignMat ?? metalMat));
    if (metalBase) {
      group.add(new THREE.Mesh(metalBase.trim, metalMat));
      group.add(new THREE.Mesh(metalBase.plate, metalMat));
      if (metalBase.regatons) {
        group.add(new THREE.Mesh(metalBase.regatons, metalMat));
      }
    }

    disposables.push(
      imperial.body,
      imperial.gourd,
      imperial.virola,
      imperial.band,
      imperial.base,
      imperial.hub,
      imperial.stitches,
      ...(metalBase ? [metalBase.trim, metalBase.plate] : []),
      ...(metalBase?.regatons ? [metalBase.regatons] : []),
      leatherMat,
      metalMat,
      gourdMat,
      stitchMat,
    );
    if (bodyDesignMat) {
      /* bumpMap y displacementMap comparten la MISMA textura de altura; el
       * normalMap es un mapa propio del mismo relieve. */
      const bodyTextures = new Set([
        bodyDesignMat.map,
        bodyDesignMat.bumpMap,
        bodyDesignMat.displacementMap,
        bodyDesignMat.normalMap,
        bodyDesignMat.roughnessMap,
      ]);
      for (const texture of bodyTextures) texture?.dispose();
      disposables.push(bodyDesignMat);
    }
    if (bandDesignMat) {
      /* aoMap y roughnessMap comparten la MISMA textura de relieve. */
      const bandTextures = new Set([
        bandDesignMat.normalMap,
        bandDesignMat.aoMap,
        bandDesignMat.roughnessMap,
      ]);
      for (const texture of bandTextures) texture?.dispose();
      disposables.push(bandDesignMat);
    }
  } else {
    const camioneroDims =
      product.id === 'camionero'
        ? camioneroDimensions(product, intDiameter, extDiameter)
        : null;

    // Cuerpo: el Camionero escala con D_ext y la madera llega a la virola;
    // el resto conserva el torno del catálogo (material PBR pos 5).
    const bodyGeo = camioneroDims
      ? buildCamioneroBodyGeometry(product, camioneroDims)
      : buildBodyGeometry(product, intDiameter);
    const grain = woodGrainTexture();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(bodyPbr.color),
      roughness: bodyPbr.roughness,
      metalness: bodyPbr.metalness,
      map: grain ?? undefined,
      bumpMap: grain ?? undefined,
      bumpScale: 0.25,
    });
    group.add(new THREE.Mesh(bodyGeo, bodyMat));
    disposables.push(bodyGeo, bodyMat);

    /* Camionero: interior de madera con el mismo material del cuerpo. */
    if (mateHasWoodInterior(product)) {
      const cavityGeo = buildMateInnerCavityGeometry(product.shape, intDiameter);
      group.add(new THREE.Mesh(cavityGeo, bodyMat));
      disposables.push(cavityGeo);
    }

    // Virola: corona compartida + pared exterior (faldón o aro corto) — material
    // único (R2 pos 5).
    const virolaMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(virolaPbr.color),
      metalness: virolaPbr.metalness,
      roughness: virolaPbr.roughness,
      side: THREE.DoubleSide,
    });
    const topMesh = new THREE.Mesh(geoTop, virolaMat);
    topMesh.position.set(0, topY, 0);
    group.add(topMesh);
    if (camioneroDims) {
      // Sin banda: aro metálico corto apoyado sobre el hombro de madera.
      const geoRim = buildCamioneroVirolaRimGeometry(camioneroDims);
      group.add(new THREE.Mesh(geoRim, virolaMat));
      disposables.push(geoRim);
    } else {
      const geoOuter = buildVirolaOuterWallGeometry(extDiameter, topY, skirtBottomY);
      group.add(new THREE.Mesh(geoOuter, virolaMat));
      disposables.push(geoOuter);
    }
    disposables.push(virolaMat);
    /* El Camionero muestra el interior de madera desde el anillo: su virola no
     * lleva la pared interior metálica. */
    if (!mateHasWoodInterior(product)) {
      const geoInner = buildVirolaInnerWallGeometry(intDiameter, topY, innerBottomY);
      group.add(new THREE.Mesh(geoInner, virolaMat));
      disposables.push(geoInner);
    }
  }

  // Grabado HD (compositor ÚNICO — re-proyección R8) sobre la corona o sobre
  // la tira envolvente de la banda del Torpedo. En la banda solo se generan
  // mapas de relieve (altura/normal + AO/rugosidad): el color del metal sale
  // de su PBR.
  if (input.designAsset) {
    const isTorpedo = torpedoEngraveGeo != null;
    let engraveMat: THREE.Material;

    if (isTorpedo && torpedoDims) {
      /* Torpedo: tira panorámica + Normal Map + AO/rugosidad del relieve. */
      const heightCanvas = document.createElement('canvas');
      heightCanvas.width = TORPEDO_BAND_RELIEF_W;
      heightCanvas.height = TORPEDO_BAND_RELIEF_H;
      const normalCanvas = document.createElement('canvas');
      normalCanvas.width = TORPEDO_BAND_RELIEF_W;
      normalCanvas.height = TORPEDO_BAND_RELIEF_H;
      composeTorpedoBandReliefMaps(
        { height: heightCanvas, normal: normalCanvas },
        input.designAsset,
        input.rotationDeg,
        input.mirror,
        input.scalePct,
        torpedoDims.bandEngravingCircumferenceMm,
        torpedoDims.bandEngravingSlantMm,
        input.torpedoBandInvert ?? false,
      );

      const normalTex = new THREE.CanvasTexture(normalCanvas);
      normalTex.colorSpace = THREE.NoColorSpace;
      normalTex.anisotropy = maxAnisotropy;
      normalTex.wrapS = THREE.RepeatWrapping;
      normalTex.wrapT = THREE.ClampToEdgeWrapping;
      normalTex.needsUpdate = true;
      const reliefTex = new THREE.CanvasTexture(heightCanvas);
      reliefTex.colorSpace = THREE.NoColorSpace;
      reliefTex.anisotropy = maxAnisotropy;
      reliefTex.wrapS = THREE.RepeatWrapping;
      reliefTex.wrapT = THREE.ClampToEdgeWrapping;
      reliefTex.needsUpdate = true;
      engraveMat = createTorpedoBandReliefMaterial(
        virolaPbr,
        normalTex,
        reliefTex,
      );
      disposables.push(engraveMat, normalTex, reliefTex);
    } else {
      const texCanvas = document.createElement('canvas');
      texCanvas.width = ENGRAVING_HD_PX;
      texCanvas.height = ENGRAVING_HD_PX;
      const heightCanvas = document.createElement('canvas');
      heightCanvas.width = ENGRAVING_HD_PX;
      heightCanvas.height = ENGRAVING_HD_PX;

      /* Virola: grabado sobre metal ⇒ quemado adaptativo por luminancia. */
      const burn = adaptiveLaserBurn(input.virolaColor);
      composeEngravingCanvas(
        texCanvas,
        input.designAsset,
        input.rotationDeg,
        input.mirror,
        input.scalePct,
        burn,
        engravingInt / 2,
        engravingExt / 2,
      );
      composeEngravingHeightCanvas(heightCanvas, texCanvas);
      const tex = new THREE.CanvasTexture(texCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAnisotropy;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      const heightTex = new THREE.CanvasTexture(heightCanvas);
      heightTex.colorSpace = THREE.NoColorSpace;
      heightTex.anisotropy = maxAnisotropy;
      heightTex.wrapS = THREE.ClampToEdgeWrapping;
      heightTex.wrapT = THREE.ClampToEdgeWrapping;
      heightTex.needsUpdate = true;
      engraveMat = createEngravingMaterial(tex, heightTex, burn.opacity);
      disposables.push(engraveMat, tex, heightTex);
    }

    const engraveMesh = new THREE.Mesh(torpedoEngraveGeo ?? geoTop, engraveMat);
    /* Torpedo: el cono ya está en su cota de mundo y el lift es radial. */
    engraveMesh.position.set(
      0,
      torpedoEngraveGeo ? 0 : topY + ENGRAVING_LIFT_MM,
      0,
    );
    engraveMesh.renderOrder = 1; // virola 0 < grabado 1 (sin guías: nada en 2)
    group.add(engraveMesh);
  }

  // Suelo sutil (coherencia visual con la escena; NO gira)
  const floorGeo = new THREE.CircleGeometry(1200, 64);
  // Mismo color que el fondo (sin tonemapping): evita la línea de horizonte.
  const floorMat = new THREE.MeshBasicMaterial({ color: '#f4f2ec', toneMapped: false });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  disposables.push(floorGeo, floorMat);

  try {
    renderer.render(scene, camera);
    const out = document.createElement('canvas');
    out.width = Math.round(input.widthCss * dpr);
    out.height = Math.round(input.heightCss * dpr);
    const octx = out.getContext('2d');
    if (!octx) return null;
    octx.drawImage(renderer.domElement, 0, 0, out.width, out.height);
    return out;
  } catch (err) {
    console.error('[ficha] render HD:', err instanceof Error ? err.message : err);
    return null;
  } finally {
    for (const d of disposables) d.dispose();
    envTarget.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

/* -------------------------------------------------------------------------- */
/* Render offscreen de la TABLA DE ASADO (Ficha / Foto HD)                    */
/* -------------------------------------------------------------------------- */

/**
 * Vista cenital de la tabla con el grabado láser plano re-proyectado a 2048 px
 * de ancho. Misma geometría (canaleta incluida), mismas luces y sin guías.
 */
function renderBoardView(input: MateViewInput, product: BoardProduct): HTMLCanvasElement | null {
  const spec = product.board;
  const config = normalizeBoardConfig(input.board);
  const palette = boardWoodById(config.wood);
  const layout = boardLayout(spec);
  const dpr = input.dpr ?? 2;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(dpr);
  renderer.setSize(input.widthCss, input.heightCss, true);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f4f2ec');

  const camera = new THREE.PerspectiveCamera(
    FIELD_OF_VIEW_DEG,
    input.widthCss / input.heightCss,
    1,
    4000,
  );
  const pose = boardTopViewPoseMm(spec, input.widthCss / input.heightCss);
  camera.position.set(...pose.position);
  camera.lookAt(new THREE.Vector3(...pose.target));

  scene.add(new THREE.HemisphereLight('#fff4e0', '#14100c', 0.55));
  const key = new THREE.DirectionalLight('#ffe9c4', 1.15);
  key.position.set(200, 260, 220);
  scene.add(key);
  const fill = new THREE.DirectionalLight('#9fb4d8', 0.5);
  fill.position.set(-220, 90, -160);
  scene.add(fill);
  const warm = new THREE.PointLight('#ffd9a0', 250, 600);
  warm.position.set(0, 40, 170);
  scene.add(warm);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTarget = pmrem.fromScene(room, 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.85;
  room.dispose();
  pmrem.dispose();

  const disposables: Array<{ dispose(): void }> = [];
  const group = new THREE.Group();
  scene.add(group);

  const innerTex = boardWoodTexture(config.wood, 1 / spec.innerWidthMm, 1 / spec.innerDepthMm);
  innerTex.offset.set(0.5, 0.5);
  const frameTex = boardWoodTexture(config.wood, 1 / spec.widthMm, 1 / spec.depthMm);
  frameTex.offset.set(0.5, 0.5);

  const innerMats = [
    new THREE.MeshStandardMaterial({ map: innerTex, roughness: 0.72, metalness: 0 }),
    new THREE.MeshStandardMaterial({ color: palette.hex, roughness: 0.78, metalness: 0 }),
  ];
  const frameMats = [
    new THREE.MeshStandardMaterial({ map: frameTex, roughness: 0.72, metalness: 0 }),
    new THREE.MeshStandardMaterial({ color: palette.hex, roughness: 0.8, metalness: 0 }),
  ];
  const baseMats = [
    /* Piso de la canaleta con la misma madera que la cara superior: la ficha
     * mantiene el color de la tabla y la profundidad se lee por la geometría. */
    new THREE.MeshStandardMaterial({ map: frameTex, roughness: 0.72, metalness: 0 }),
    new THREE.MeshStandardMaterial({ color: palette.hex, roughness: 0.82, metalness: 0 }),
  ];
  disposables.push(innerTex, frameTex, ...innerMats, ...frameMats, ...baseMats);

  /* Las aristas se cuelgan del mesh para heredar su rotación/posición. Si se
   * agregan sueltas al grupo, la geometría queda en XY y sus líneas flotan
   * sobre el grabado (el bug de las "líneas horizontales" de la ficha). */
  const addEdges = (mesh: THREE.Mesh, geometry: THREE.BufferGeometry, color: string): void => {
    const edges = new THREE.EdgesGeometry(geometry, 20);
    const material = new THREE.LineBasicMaterial({ color });
    mesh.add(new THREE.LineSegments(edges, material));
    disposables.push(edges, material);
  };

  const baseGeo = boardBaseGeometry(spec);
  const base = new THREE.Mesh(baseGeo, baseMats);
  base.rotation.x = -Math.PI / 2;
  group.add(base);
  addEdges(base, baseGeo, '#2A1A0E');
  disposables.push(baseGeo);

  const frameGeo = boardFrameGeometry(spec);
  const frame = new THREE.Mesh(frameGeo, frameMats);
  frame.rotation.x = -Math.PI / 2;
  frame.position.y = layout.baseHeightMm;
  group.add(frame);
  addEdges(frame, frameGeo, '#2A1A0E');
  disposables.push(frameGeo);

  const innerGeo = boardInnerGeometry(spec);
  const inner = new THREE.Mesh(innerGeo, innerMats);
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = layout.baseHeightMm;
  group.add(inner);
  addEdges(inner, innerGeo, '#2A1A0E');
  disposables.push(innerGeo);

  if (input.designAsset) {
    const printCanvas = document.createElement('canvas');
    printCanvas.width = ENGRAVING_HD_PX;
    printCanvas.height = boardCanvasHeight(spec, ENGRAVING_HD_PX);
    composeBoardPrintCanvas(
      printCanvas,
      input.designAsset,
      {
        rotationDeg: input.rotationDeg,
        scalePct: input.scalePct,
        posX: config.posX,
        posY: config.posY,
        wood: config.wood,
        burnIntensity: config.burnIntensity,
      },
      spec,
    );
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const tex = new THREE.CanvasTexture(printCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    const printMat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      roughness: 1,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    const printGeo = new THREE.PlaneGeometry(spec.innerWidthMm - 0.5, spec.innerDepthMm - 0.5);
    const printMesh = new THREE.Mesh(printGeo, printMat);
    printMesh.position.set(0, layout.printYMm, 0);
    printMesh.rotation.x = -Math.PI / 2;
    printMesh.renderOrder = 1;
    group.add(printMesh);
    disposables.push(printGeo, printMat, tex);
  }

  const floorGeo = new THREE.CircleGeometry(1200, 64);
  const floorMat = new THREE.MeshBasicMaterial({ color: '#f4f2ec', toneMapped: false });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  disposables.push(floorGeo, floorMat);

  try {
    renderer.render(scene, camera);
    const out = document.createElement('canvas');
    out.width = Math.round(input.widthCss * dpr);
    out.height = Math.round(input.heightCss * dpr);
    const octx = out.getContext('2d');
    if (!octx) return null;
    octx.drawImage(renderer.domElement, 0, 0, out.width, out.height);
    return out;
  } catch (err) {
    console.error('[ficha] render tabla:', err instanceof Error ? err.message : err);
    return null;
  } finally {
    for (const d of disposables) d.dispose();
    envTarget.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

/* -------------------------------------------------------------------------- */
/* Render offscreen de la CAJA (Ficha / Foto HD)                              */
/* -------------------------------------------------------------------------- */

/**
 * Vista 3/4 de la caja parada sobre su base, con el estampado plano
 * re-proyectado a 2048 px de ancho. Misma caja cerrada del editor/visor,
 * mismas luces y sin guías.
 */
function renderBoxView(input: MateViewInput, product: BoxProduct): HTMLCanvasElement | null {
  const spec = product.box;
  const config = normalizeBoxConfig(input.box);
  const layout = boxLayout(spec);
  const dpr = input.dpr ?? 2;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(dpr);
  renderer.setSize(input.widthCss, input.heightCss, true);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f4f2ec');

  const camera = new THREE.PerspectiveCamera(
    FIELD_OF_VIEW_DEG,
    input.widthCss / input.heightCss,
    1,
    4000,
  );
  const pose = boxProductViewPoseMm(spec, input.widthCss / input.heightCss);
  camera.position.set(...pose.position);
  camera.lookAt(new THREE.Vector3(...pose.target));

  scene.add(new THREE.HemisphereLight('#fff4e0', '#14100c', 0.55));
  const key = new THREE.DirectionalLight('#ffe9c4', 1.15);
  key.position.set(200, 260, 220);
  scene.add(key);
  const fill = new THREE.DirectionalLight('#9fb4d8', 0.5);
  fill.position.set(-220, 90, -160);
  scene.add(fill);
  const warm = new THREE.PointLight('#ffd9a0', 250, 600);
  warm.position.set(0, 40, 170);
  scene.add(warm);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTarget = pmrem.fromScene(room, 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.85;
  room.dispose();
  pmrem.dispose();

  const disposables: Array<{ dispose(): void }> = [];
  const group = new THREE.Group();
  scene.add(group);

  const carton = new THREE.MeshStandardMaterial({
    color: new THREE.Color(boxBodyColor(config)),
    roughness: 0.78,
    metalness: 0.04,
  });
  disposables.push(carton);

  /* Aristas como hijas del mesh: heredan la posición de cada pieza. */
  const addEdges = (mesh: THREE.Mesh, geometry: THREE.BufferGeometry, color: string): void => {
    const edges = new THREE.EdgesGeometry(geometry, 20);
    const material = new THREE.LineBasicMaterial({ color });
    mesh.add(new THREE.LineSegments(edges, material));
    disposables.push(edges, material);
  };

  const bodyGeo = new THREE.BoxGeometry(spec.widthMm, spec.heightMm, spec.depthMm);
  const body = new THREE.Mesh(bodyGeo, carton);
  body.position.set(0, layout.bodyCenterYMm, 0);
  group.add(body);
  addEdges(body, bodyGeo, '#2D2D30');
  disposables.push(bodyGeo);

  const lidGeo = new THREE.BoxGeometry(spec.lidWidthMm, spec.lidWallMm, spec.lidDepthMm);
  const lid = new THREE.Mesh(lidGeo, carton);
  lid.position.set(0, layout.lidPlateCenterYMm, 0);
  group.add(lid);
  addEdges(lid, lidGeo, '#3F3F46');
  disposables.push(lidGeo);

  const skirtH = layout.skirtHeightMm;
  if (skirtH > 0) {
    const wall = spec.lidWallMm;
    const halfW = spec.lidWidthMm / 2;
    const halfD = spec.lidDepthMm / 2;
    const parts: Array<[number, number, number, number, number, number]> = [
      [-halfW + wall / 2, layout.skirtCenterYMm, 0, wall, skirtH, spec.lidDepthMm],
      [halfW - wall / 2, layout.skirtCenterYMm, 0, wall, skirtH, spec.lidDepthMm],
      [0, layout.skirtCenterYMm, -halfD + wall / 2, Math.max(0, spec.lidWidthMm - wall * 2), skirtH, wall],
      [0, layout.skirtCenterYMm, halfD - wall / 2, Math.max(0, spec.lidWidthMm - wall * 2), skirtH, wall],
    ];
    for (const [x, y, z, w, h, d] of parts) {
      const geo = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, carton);
      mesh.position.set(x, y, z);
      group.add(mesh);
      addEdges(mesh, geo, '#3F3F46');
      disposables.push(geo);
    }
  }

  if (input.designAsset) {
    const printCanvas = document.createElement('canvas');
    printCanvas.width = ENGRAVING_HD_PX;
    printCanvas.height = boxCanvasHeight(spec, ENGRAVING_HD_PX);
    composeBoxPrintCanvas(
      printCanvas,
      input.designAsset,
      {
        rotationDeg: input.rotationDeg,
        scalePct: input.scalePct,
        color: config.color,
        tint: config.tint,
        applyTint: Boolean(input.boxTintApplies),
      },
      spec,
    );
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const tex = new THREE.CanvasTexture(printCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    const printMat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      roughness: 1,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    const printGeo = new THREE.PlaneGeometry(spec.printWidthMm - 0.5, spec.printHeightMm - 0.5);
    const printMesh = new THREE.Mesh(printGeo, printMat);
    printMesh.position.set(0, layout.printYMm, 0);
    printMesh.rotation.x = -Math.PI / 2;
    printMesh.renderOrder = 1;
    group.add(printMesh);
    disposables.push(printGeo, printMat, tex);
  }

  const floorGeo = new THREE.CircleGeometry(1200, 64);
  const floorMat = new THREE.MeshBasicMaterial({ color: '#f4f2ec', toneMapped: false });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  disposables.push(floorGeo, floorMat);

  try {
    renderer.render(scene, camera);
    const out = document.createElement('canvas');
    out.width = Math.round(input.widthCss * dpr);
    out.height = Math.round(input.heightCss * dpr);
    const octx = out.getContext('2d');
    if (!octx) return null;
    octx.drawImage(renderer.domElement, 0, 0, out.width, out.height);
    return out;
  } catch (err) {
    console.error('[ficha] render caja:', err instanceof Error ? err.message : err);
    return null;
  } finally {
    for (const d of disposables) d.dispose();
    envTarget.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

/* -------------------------------------------------------------------------- */
/* Render offscreen de la CAJA BOLSA MATE (Ficha / Foto HD)                   */
/* -------------------------------------------------------------------------- */

/**
 * Vista frontal de la caja con el diseño re-proyectado a 2048². Misma caja,
 * solapas, troquel y manija del editor/visor; mismas luces y sin guías.
 */
function renderMateBoxView(
  input: MateViewInput,
  product: MateBoxProduct,
): HTMLCanvasElement | null {
  const spec = product.matebox;
  const config = normalizeMateBoxConfig(input.matebox);
  const layout = mateBoxLayout(spec);
  const dpr = input.dpr ?? 2;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(dpr);
  renderer.setSize(input.widthCss, input.heightCss, true);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f4f2ec');

  const camera = new THREE.PerspectiveCamera(
    FIELD_OF_VIEW_DEG,
    input.widthCss / input.heightCss,
    1,
    4000,
  );
  const pose = mateboxFrontViewPoseMm(spec, input.widthCss / input.heightCss);
  camera.position.set(...pose.position);
  camera.lookAt(new THREE.Vector3(...pose.target));

  scene.add(new THREE.HemisphereLight('#fff4e0', '#14100c', 0.55));
  const key = new THREE.DirectionalLight('#ffe9c4', 1.15);
  key.position.set(200, 260, 220);
  scene.add(key);
  const fill = new THREE.DirectionalLight('#9fb4d8', 0.5);
  fill.position.set(-220, 90, -160);
  scene.add(fill);
  const warm = new THREE.PointLight('#ffd9a0', 250, 600);
  warm.position.set(0, 40, 170);
  scene.add(warm);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTarget = pmrem.fromScene(room, 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.85;
  room.dispose();
  pmrem.dispose();

  const disposables: Array<{ dispose(): void }> = [];
  const group = new THREE.Group();
  scene.add(group);

  const sideCanvas = createMateBoxCardboardCanvas(mateBoxBodyColor(config));
  const sideTex = new THREE.CanvasTexture(sideCanvas);
  sideTex.colorSpace = THREE.SRGBColorSpace;
  sideTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  sideTex.needsUpdate = true;

  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = ENGRAVING_HD_PX;
  frontCanvas.height = ENGRAVING_HD_PX;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = ENGRAVING_HD_PX;
  bumpCanvas.height = ENGRAVING_HD_PX;
  if (input.designAsset) {
    composeMateBoxPrintCanvas(
      frontCanvas,
      input.designAsset,
      {
        mode: config.mode,
        boxColor: config.boxColor,
        burnIntensity: config.burnIntensity,
        scalePct: input.scalePct,
        posX: config.posX,
        posY: config.posY,
      },
      spec,
      bumpCanvas,
    );
  } else {
    composeMateBoxPrintCanvas(
      frontCanvas,
      null,
      {
        mode: config.mode,
        boxColor: config.boxColor,
        burnIntensity: config.burnIntensity,
        scalePct: input.scalePct,
        posX: config.posX,
        posY: config.posY,
      },
      spec,
    );
  }

  const frontTex = new THREE.CanvasTexture(frontCanvas);
  frontTex.colorSpace = THREE.SRGBColorSpace;
  frontTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  frontTex.needsUpdate = true;
  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  bumpTex.needsUpdate = true;

  const sideMat = new THREE.MeshStandardMaterial({
    map: sideTex,
    roughness: 0.88,
    metalness: 0.02,
  });
  const frontMat = new THREE.MeshStandardMaterial({
    map: frontTex,
    bumpMap: bumpTex,
    bumpScale: 0.35,
    roughness: 0.86,
    metalness: 0.02,
  });
  const materials = [sideMat, sideMat, sideMat, sideMat, frontMat, sideMat];
  const slotMat = new THREE.MeshStandardMaterial({ color: '#1E1610', roughness: 0.95 });
  const fabricTex = mateBoxFabricTexture();
  const handleMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(mateBoxHandleColor(config)),
    map: fabricTex,
    roughness: 0.85,
    metalness: 0.02,
  });
  disposables.push(sideTex, frontTex, bumpTex, fabricTex, sideMat, frontMat, slotMat, handleMat);

  const half = spec.widthMm / 2;
  const bodyGeo = new THREE.BoxGeometry(spec.widthMm, spec.heightMm, spec.depthMm);
  const body = new THREE.Mesh(bodyGeo, materials);
  body.position.set(0, layout.bodyCenterYMm, 0);
  group.add(body);
  disposables.push(bodyGeo);

  const flapGeo = new THREE.BoxGeometry(
    layout.flapThicknessMm,
    layout.flapHeightMm,
    layout.flapDepthMm,
  );
  for (const x of [-half - layout.flapGapMm, half + layout.flapGapMm]) {
    const flap = new THREE.Mesh(flapGeo, sideMat);
    flap.position.set(x, layout.bodyCenterYMm, 0);
    group.add(flap);
  }
  disposables.push(flapGeo);

  const lidGeo = new THREE.BoxGeometry(
    spec.widthMm + 2 * layout.lidOverhangXMm,
    layout.lidThicknessMm,
    spec.depthMm + 2 * layout.lidOverhangZMm,
  );
  const lid = new THREE.Mesh(lidGeo, sideMat);
  lid.position.set(0, layout.lidCenterYMm, 0);
  group.add(lid);
  disposables.push(lidGeo);

  const slotGeo = new THREE.BoxGeometry(
    layout.slotWidthMm,
    layout.slotHeightMm,
    layout.slotDepthMm,
  );
  for (const x of [-layout.slotOffsetXMm, layout.slotOffsetXMm]) {
    const slot = new THREE.Mesh(slotGeo, slotMat);
    slot.position.set(x, layout.slotYMm, 0);
    group.add(slot);
  }
  const notchGeo = new THREE.CylinderGeometry(
    layout.notchRadiusMm,
    layout.notchRadiusMm,
    layout.notchHeightMm,
    24,
  );
  const notch = new THREE.Mesh(notchGeo, slotMat);
  notch.position.set(0, layout.slotYMm - layout.notchDropMm, 0);
  group.add(notch);
  const bridgeGeo = new THREE.BoxGeometry(
    layout.bridgeWidthMm,
    layout.bridgeHeightMm,
    layout.bridgeDepthMm,
  );
  const bridge = new THREE.Mesh(bridgeGeo, slotMat);
  bridge.position.set(0, layout.slotYMm - layout.bridgeDropMm, 0);
  group.add(bridge);
  disposables.push(slotGeo, notchGeo, bridgeGeo);

  const handleGeo = mateBoxHandleGeometry(spec);
  group.add(new THREE.Mesh(handleGeo, handleMat));
  disposables.push(handleGeo);

  const floorGeo = new THREE.CircleGeometry(1200, 64);
  const floorMat = new THREE.MeshBasicMaterial({ color: '#f4f2ec', toneMapped: false });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  disposables.push(floorGeo, floorMat);

  try {
    renderer.render(scene, camera);
    const out = document.createElement('canvas');
    out.width = Math.round(input.widthCss * dpr);
    out.height = Math.round(input.heightCss * dpr);
    const octx = out.getContext('2d');
    if (!octx) return null;
    octx.drawImage(renderer.domElement, 0, 0, out.width, out.height);
    return out;
  } catch (err) {
    console.error('[ficha] render caja bolsa:', err instanceof Error ? err.message : err);
    return null;
  } finally {
    for (const d of disposables) d.dispose();
    envTarget.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

/* -------------------------------------------------------------------------- */
/* Render offscreen del TERMO (Ficha / Foto HD)                               */
/* -------------------------------------------------------------------------- */

/**
 * Mismo encuadre 3/4 que el editor, con el grabado lateral re-proyectado a
 * ≥2048 px de ancho. Sin guías, sin watermark: la ficha imprime exactamente lo
 * que el tallerista ve en el estudio.
 */
function renderThermoView(
  input: MateViewInput,
  product: ThermoProduct,
): HTMLCanvasElement | null {
  const spec = product.thermo;
  const config = normalizeThermoConfig(input.thermo ?? {});
  const aspect = thermoAssetAspect(input.designAsset);
  /* La ficha/Foto HD muestra SIEMPRE el grabado: se gira el producto para
   * llevar el centro del diseño al frente (+Z), con el ángulo ya clampado al
   * arco libre. Es el equivalente lateral de la vista cenital del mate. */
  const rotationDeg = clampThermoRotation(spec, input.rotationDeg, input.scalePct, aspect);
  const dpr = input.dpr ?? 2;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(dpr);
  renderer.setSize(input.widthCss, input.heightCss, true);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f4f2ec');

  const camera = new THREE.PerspectiveCamera(
    FIELD_OF_VIEW_DEG,
    input.widthCss / input.heightCss,
    1,
    4000,
  );
  const framing = thermoFramingMm(spec);
  const target = new THREE.Vector3(0, framing.centerYMm, 0);
  const dir = new THREE.Vector3(0, 40, 260).normalize();
  const dist = fitCameraDistanceMm(
    framing.sphereRadiusMm,
    input.widthCss / input.heightCss,
    FIELD_OF_VIEW_DEG,
    1.08,
  );
  camera.position.copy(target).addScaledVector(dir, dist);
  camera.lookAt(target);

  scene.add(new THREE.HemisphereLight('#fff4e0', '#14100c', 0.55));
  const key = new THREE.DirectionalLight('#ffe9c4', 1.15);
  key.position.set(200, 260, 220);
  scene.add(key);
  const fill = new THREE.DirectionalLight('#9fb4d8', 0.5);
  fill.position.set(-220, 90, -160);
  scene.add(fill);
  const warm = new THREE.PointLight('#ffd9a0', 250, 600);
  warm.position.set(0, 40, 170);
  scene.add(warm);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTarget = pmrem.fromScene(room, 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.85;
  room.dispose();
  pmrem.dispose();

  const group = new THREE.Group();
  group.rotation.y = (-rotationDeg * Math.PI) / 180;
  scene.add(group);
  const disposables: Array<{ dispose(): void }> = [];

  const isSystem = spec.geometry === 'system';
  const isSport = spec.geometry === 'sport';
  const isMateThermo = isMateThermoGeometry(spec.geometry);
  const isQuencher = isQuencherGeometry(spec.geometry);
  const isBottle = spec.geometry === 'bowling' || isSport;
  const pbr = thermoBodyPbr(config.finish, input.bodyColor, spec);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pbr.color),
    metalness: pbr.metalness,
    roughness: pbr.roughness,
  });
  group.add(new THREE.Mesh(buildThermoBodyGeometry(spec), bodyMat));
  disposables.push(bodyMat);

  const steelMat = new THREE.MeshStandardMaterial({
    color: '#E6EBF0',
    metalness: 0.92,
    roughness: 0.22,
    envMapIntensity: 0.9,
  });
  const steelDoubleMat = new THREE.MeshStandardMaterial({
    color: '#E6EBF0',
    metalness: 0.92,
    roughness: 0.22,
    envMapIntensity: 0.9,
    side: THREE.DoubleSide,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: '#16181D',
    metalness: 0.15,
    roughness: 0.48,
  });
  const siliconeMat = new THREE.MeshStandardMaterial({
    color: '#111317',
    metalness: 0.05,
    roughness: 0.85,
  });
  const sportPlasticMat = new THREE.MeshStandardMaterial({
    color: '#151619',
    metalness: 0.08,
    roughness: 0.3,
    envMapIntensity: 0.95,
  });
  const spoutMat = new THREE.MeshStandardMaterial({
    color: '#E4E9EF',
    metalness: 0,
    roughness: 0.14,
    envMapIntensity: 1.3,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  const carabinerMat = new THREE.MeshStandardMaterial({
    color: '#18181B',
    metalness: 0.65,
    roughness: 0.3,
    envMapIntensity: 1.1,
  });
  /* Quencher: tapa acrílica transmisiva, sorbete translúcido y mecanismo oscuro
   * (mismos valores que el modelo compartido del editor y el visor). */
  const quencherLidMat = new THREE.MeshPhysicalMaterial({
    color: '#FFFFFF',
    metalness: 0,
    roughness: 0.12,
    transparent: true,
    opacity: 0.45,
    transmission: 0.55,
    ior: 1.48,
    depthWrite: false,
  });
  const quencherStrawMat = new THREE.MeshPhysicalMaterial({
    color: '#F1F5F9',
    metalness: 0,
    roughness: 0.25,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const quencherSpinnerMat = new THREE.MeshStandardMaterial({
    color: '#1E2024',
    metalness: 0.05,
    roughness: 0.45,
  });
  if (!isBottle && !isMateThermo && !isQuencher) {
    group.add(new THREE.Mesh(buildThermoBaseGeometry(spec), steelMat));
  }
  if (!isMateThermo) {
    group.add(
      new THREE.Mesh(
        buildThermoLidGeometry(spec),
        isSport ? sportPlasticMat : isQuencher ? quencherLidMat : steelMat,
      ),
    );
  }
  if (isMateThermo) {
    group.add(new THREE.Mesh(buildThermoBaseDiscGeometry(spec), steelMat));
    group.add(new THREE.Mesh(buildThermoRimGeometry(spec), steelDoubleMat));
    group.add(new THREE.Mesh(buildThermoInnerGeometry(spec), steelDoubleMat));
  }
  if (isQuencher) {
    group.add(new THREE.Mesh(buildThermoBaseDiscGeometry(spec), steelMat));
    group.add(new THREE.Mesh(buildThermoInnerGeometry(spec), steelDoubleMat));
    group.add(new THREE.Mesh(buildThermoBottomRimGeometry(spec), bodyMat));
    group.add(new THREE.Mesh(buildThermoLidRingGeometry(spec), quencherLidMat));
    group.add(new THREE.Mesh(buildThermoSpinnerGeometry(spec), quencherSpinnerMat));
    group.add(new THREE.Mesh(buildThermoStrawGeometry(spec), quencherStrawMat));
  }
  disposables.push(
    steelMat,
    steelDoubleMat,
    collarMat,
    siliconeMat,
    sportPlasticMat,
    spoutMat,
    carabinerMat,
    quencherLidMat,
    quencherStrawMat,
    quencherSpinnerMat,
  );

  if (isSport) {
    group.add(new THREE.Mesh(buildThermoSportCapDetailsGeometry(spec), sportPlasticMat));
    group.add(new THREE.Mesh(buildThermoSportHandleGeometry(spec), sportPlasticMat));
    group.add(new THREE.Mesh(buildThermoSportSpoutGeometry(spec), spoutMat));
    group.add(new THREE.Mesh(buildThermoSportCarabinerGeometry(spec), carabinerMat));
    group.add(new THREE.Mesh(buildThermoSportRingGeometry(spec), steelMat));
  }

  if (isMateThermo) {
    // Los mates térmicos no tienen collarín: la virola y el interior de acero
    // ya se agregaron arriba; el dorso queda libre para el grabado.
  } else if (isBottle) {
    // Aro de silicona (Bowling) o cuello de acero (Deportiva) bajo la tapa.
    group.add(
      new THREE.Mesh(buildThermoCollarGeometry(spec), isSport ? steelMat : siliconeMat),
    );
  } else if (isQuencher) {
    // Aro de acero pulido que corona el cilindro grabable.
    group.add(new THREE.Mesh(buildThermoCollarGeometry(spec), steelMat));
  } else if (!isSystem) {
    group.add(new THREE.Mesh(buildThermoCollarGeometry(spec), collarMat));
    const grooveGeo = buildThermoGrooveGeometry(spec);
    const grooveMat = new THREE.MeshStandardMaterial({ color: '#0B0C0E', roughness: 0.7 });
    disposables.push(grooveMat);
    for (const dy of [-1.26, 0, 1.26]) {
      const groove = new THREE.Mesh(grooveGeo, grooveMat);
      groove.position.set(0, spec.collarBottomMm + 7.56 + dy, 0);
      groove.rotation.set(Math.PI / 2, 0, -Math.PI * 0.72);
      group.add(groove);
    }
  } else {
    const seam = new THREE.Mesh(buildThermoSeamGeometry(spec), collarMat);
    seam.position.y = spec.lidBottomMm;
    seam.rotation.x = Math.PI / 2;
    group.add(seam);
  }

  if (!isBottle && !isMateThermo) {
    const handleGroup = new THREE.Group();
    handleGroup.rotation.y = spec.handleAngleRad;
    handleGroup.add(new THREE.Mesh(buildThermoHandleGeometry(spec), isQuencher ? bodyMat : collarMat));

    if (!isSystem && !isQuencher) {
      const knobGeo = new THREE.CylinderGeometry(0.11 * 36, 0.11 * 36, 0.24 * 36, 24);
      const knob = new THREE.Mesh(knobGeo, collarMat);
      knob.position.set(0, spec.collarBottomMm + 7.2, spec.radiusMm - 0.015 * 36);
      knob.rotation.x = Math.PI / 2;
      handleGroup.add(knob);
      disposables.push(knobGeo);
    } else {
      const mounts = thermoHandleMounts(spec);
      if (mounts.length > 0) {
        const mountGeo = new THREE.BoxGeometry(...mounts[0]!.sizeMm);
        disposables.push(mountGeo);
        for (const m of mounts) {
          const mount = new THREE.Mesh(mountGeo, collarMat);
          mount.position.set(0, m.yMm, m.zMm);
          handleGroup.add(mount);
        }
      }
      const up = new THREE.Vector3(0, 1, 0);
      for (const l of thermoHandleLinks(spec)) {
        const start = new THREE.Vector3(l.xMm, l.y1Mm, l.z1Mm);
        const end = new THREE.Vector3(l.xMm, l.y2Mm, l.z2Mm);
        const dir = end.clone().sub(start);
        const rodGeo = new THREE.CylinderGeometry(l.radiusMm, l.radiusMm, dir.length(), 16);
        const rod = new THREE.Mesh(rodGeo, steelMat);
        rod.position.copy(start).addScaledVector(dir, 0.5);
        rod.quaternion.setFromUnitVectors(up, dir.clone().normalize());
        handleGroup.add(rod);
        disposables.push(rodGeo);
      }
    }
    group.add(handleGroup);
  }

  if (input.designAsset) {
    const burn = thermoLaserBurn(input.bodyColor, spec);
    const texCanvas = document.createElement('canvas');
    texCanvas.width = ENGRAVING_HD_PX;
    texCanvas.height = thermoCanvasHeight(spec, ENGRAVING_HD_PX);
    const heightCanvas = document.createElement('canvas');
    heightCanvas.width = texCanvas.width;
    heightCanvas.height = texCanvas.height;
    composeThermoEngravingCanvas(
      texCanvas,
      input.designAsset,
      {
        rotationDeg,
        scalePct: input.scalePct,
        mirror: input.mirror,
        offsetYPct: config.offsetYPct,
        invert: config.invert,
      },
      spec,
      burn,
    );
    composeEngravingHeightCanvas(heightCanvas, texCanvas);
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const tex = new THREE.CanvasTexture(texCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    const heightTex = new THREE.CanvasTexture(heightCanvas);
    heightTex.colorSpace = THREE.NoColorSpace;
    heightTex.anisotropy = maxAnisotropy;
    heightTex.needsUpdate = true;
    const engravePbr = thermoEngravingPbr(spec);
    const engraveMat = new THREE.MeshStandardMaterial({
      map: tex,
      bumpMap: heightTex,
      bumpScale: engravePbr.bumpScale,
      transparent: true,
      opacity: burn.opacity,
      depthWrite: false,
      metalness: engravePbr.metalness,
      roughness: engravePbr.roughness,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const surface = thermoSurface(spec);
    const engraveMesh = new THREE.Mesh(buildThermoEngravingGeometry(spec), engraveMat);
    engraveMesh.position.set(0, surface.centerYMm, 0);
    engraveMesh.renderOrder = 1;
    group.add(engraveMesh);
    disposables.push(engraveMat, tex, heightTex);
  }

  const floorGeo = new THREE.CircleGeometry(1200, 64);
  const floorMat = new THREE.MeshBasicMaterial({ color: '#f4f2ec', toneMapped: false });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  disposables.push(floorGeo, floorMat);

  try {
    renderer.render(scene, camera);
    const out = document.createElement('canvas');
    out.width = Math.round(input.widthCss * dpr);
    out.height = Math.round(input.heightCss * dpr);
    const octx = out.getContext('2d');
    if (!octx) return null;
    octx.drawImage(renderer.domElement, 0, 0, out.width, out.height);
    return out;
  } catch (err) {
    console.error('[ficha] render termo HD:', err instanceof Error ? err.message : err);
    return null;
  } finally {
    for (const d of disposables) d.dispose();
    envTarget.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}

/* -------------------------------------------------------------------------- */
/* Utilidades de dibujo                                                       */
/* -------------------------------------------------------------------------- */

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Envuelve texto por palabras con medición real del ctx (cortes por ancho). */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter((w) => w.length > 0);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && ctx.measureText(candidate).width > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** Fecha legible de la ficha (es-AR). */
export function formatFichaDate(epochMs: number): string {
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(epochMs));
}

/** Carga el logo por fetch CORS→blob (canvas-safe) o null ⇒ escudo (R4). */
async function loadBrandImage(url: string): Promise<HTMLImageElement | null> {
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('logo ilegible'));
      img.src = URL.createObjectURL(blob);
    });
  } catch {
    return null; // R4: sin logo ⇒ escudo de iniciales (jamás bloquea el export)
  }
}

/* -------------------------------------------------------------------------- */
/* R6 — makeQuoteCanvas: el único motor gráfico de la Ficha                    */
/* -------------------------------------------------------------------------- */

/** Escala del motor: 2× ⇒ lado mínimo 2160 px con ancho CSS fijo de 1080. */
export const QUOTE_SCALE = 2;
export const QUOTE_CSS_WIDTH = 1080;
export const QUOTE_MIN_SIDE_PX = 2160;

export interface QuoteCanvasInput {
  /** Snapshot congelado (R1): TODO el contenido impreso sale de acá. */
  snapshot: FichaSnapshot;
  /** Vista HD previa (renderMateView); null ⇒ placa oscura con iniciales. */
  renderCanvas: HTMLCanvasElement | null;
  /**
   * Calidad del JPEG intermedio del render embebido (control de peso R6: el
   * PNG final debe quedar ≤ 5 MB). El caller puede re-generar con menos
   * calidad si el blob excede la cota.
   */
  jpegQuality?: number;
}

export async function makeQuoteCanvas(input: QuoteCanvasInput): Promise<HTMLCanvasElement> {
  const s = input.snapshot;
  const S = QUOTE_SCALE;
  const W = QUOTE_CSS_WIDTH;
  const PAD = 56;

  /* ---- Pasada 1: medición pura (el alto se ajusta al contenido, R6) ---- */
  const scratch = document.createElement('canvas');
  scratch.width = 10;
  scratch.height = 10;
  const m = scratch.getContext('2d')!;

  const RW = 430;
  const RH = 470;

  const gridW = W - PAD * 2;
  const gap = 14;
  const prodCardW = (gridW - gap * 3) / 4; // Producto: 4 tarjetas (R2)
  const grabCardW = (gridW - gap * 2) / 3; // Grabado: 3 tarjetas
  const acaCardW = (gridW - gap) / 2; // Acabados: 2 tarjetas

  const CARD_TITLE = 11;
  const CARD_VALUE = 20;
  const CARD_LINE = 26;
  const CARD_PAD = 16;
  const TITLE_GAP = 9;

  const fmtMm = (v: number | null): string | null =>
    typeof v === 'number' && Number.isFinite(v) ? `${v.toFixed(1)} mm` : null;

  const valueLines = (value: string | null, width: number, maxLines: number): number => {
    m.font = font(CARD_VALUE, 600);
    const text = value ?? '—';
    return Math.max(1, Math.min(wrapText(m, text, width - CARD_PAD * 2).length || 1, maxLines));
  };
  const rowValueLines = (vs: (string | null)[], cw: number, maxLines: number): number =>
    Math.max(...vs.map((v) => valueLines(v, cw, maxLines)));

  const isThermo = s.family === 'thermo' && s.thermo !== null;
  const isBox = s.family === 'box' && s.box !== null;
  const isBoard = s.family === 'board' && s.board !== null;
  const isMateBox = s.family === 'matebox' && s.matebox !== null;
  /* Torpedo: la pieza metálica se rotula "Banda" (cono sobre el hombro). */
  const isTorpedo = isTorpedoProduct(resolveProduct(s.productId));
  /* Imperial (y su variante metálica) y Camionero: sin tarjeta Margen. */
  const hideMargen =
    s.productId === 'camionero' || isImperialProduct(resolveProduct(s.productId));
  const prodValues: Array<string | null> = isMateBox
    ? [
        s.matebox!.medidasEtiqueta,
        s.matebox!.superficieEtiqueta,
        `${s.matebox!.modoEtiqueta} · ${s.matebox!.intensidadEtiqueta}`,
      ]
    : isBoard || isBox || isThermo || isTorpedo
      ? []
      : [fmtMm(s.extDiameterMm), fmtMm(s.intDiameterMm), fmtMm(s.bandaMm)];
  const prodCH =
    CARD_PAD * 2 +
    CARD_TITLE +
    TITLE_GAP +
    CARD_LINE * rowValueLines([s.modeloEtiqueta, ...prodValues], prodCardW, 2);

  const gEmpty = s.grabadoSinDiseno;
  const grabValues: Array<string | null> = [
    gEmpty ? 'Sin diseño cargado' : s.escalaEtiqueta,
    gEmpty
      ? 'Sin diseño cargado'
      : isMateBox
        ? (s.matebox?.posicionEtiqueta ?? '—')
        : isThermo
          ? (s.thermo?.posicionEtiqueta ?? '—')
          : s.rotacionEtiqueta,
    ...(hideMargen
      ? []
      : [gEmpty ? 'Sin diseño cargado' : (s.margenEtiqueta ?? '—')]),
  ];
  const grabCH =
    CARD_PAD * 2 + CARD_TITLE + TITLE_GAP + CARD_LINE * rowValueLines(grabValues, grabCardW, 3);

  const acaValues: Array<string | null> = isMateBox
    ? [s.matebox!.colorEtiqueta, s.matebox!.manijaEtiqueta]
    : isBoard
      ? [s.board!.maderaEtiqueta, s.board!.quemadoEtiqueta]
      : isBox
        ? [s.box!.colorEtiqueta, s.box!.tinteEtiqueta]
        : [s.virolaEtiqueta, s.cuerpoEtiqueta];
  const acaCH =
    CARD_PAD * 2 + CARD_TITLE + TITLE_GAP + CARD_LINE * rowValueLines(acaValues, acaCardW, 2);

  const LINE_ROW = 26;

  // Observaciones (R5): hasta 2 líneas truncadas o NADA (sin bloque vacío).
  const obsText = s.observaciones.trim();
  const obsCardW = gridW - 2 * CARD_PAD - 30 - 6;
  let obsH = 0;
  let obsLines: string[] = [];
  if (obsText.length > 0) {
    m.font = font(18, 400);
    obsLines = wrapObservations(obsText, obsCardW, (t) => m.measureText(t).width, 2);
    obsH = CARD_PAD * 2 + CARD_TITLE + TITLE_GAP + obsLines.length * LINE_ROW;
  }

  // Pie (R4): hairline + fila del taller (IG en línea) + linkId opcional +
  // CTA opcional + firma fina — la reserva cubre el bloque completo.
  const linkLine = s.linkId ? 22 : 0;
  const footH = 26 + 22 + 22 + linkLine + 40;

  const headerH = RH + 26;
  const SECT = 22; // aire entre secciones
  const sectionsH = 34 + prodCH + SECT + 34 + grabCH + SECT + 34 + acaCH;
  const H = Math.max(
    QUOTE_CSS_WIDTH, // el alto nunca baja del lado mínimo (2160 device)
    PAD + headerH + 6 + sectionsH + (obsLines.length > 0 ? obsH + SECT : 0) + footH + PAD,
  );

  /* ---- Pasada 2: dibujo final ---- */
  const canvas = document.createElement('canvas');
  canvas.width = W * S; // 2160 px — lado mínimo (R6)
  canvas.height = Math.round(H * S);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas no disponible');
  ctx.scale(S, S);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, W, H);

  /* ── Encabezado: marca (R4) + vista HD del render (sin guías) ── */
  let y = PAD;

  // Placa del render a la derecha (sombra + marco)
  const rx = W - PAD - RW;
  const ry = y;
  ctx.save();
  ctx.shadowColor = 'rgba(60, 40, 10, 0.18)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, rx, ry, RW, RH, 26);
  ctx.fillStyle = '#12100C';
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRect(ctx, rx + 4, ry + 4, RW - 8, RH - 8, 22);
  ctx.clip();
  if (input.renderCanvas) {
    const qual = input.jpegQuality ?? 0.92;
    const emb = document.createElement('canvas');
    emb.width = input.renderCanvas.width;
    emb.height = input.renderCanvas.height;
    const ectx = emb.getContext('2d');
    if (ectx) {
      /* El render ya sale con el grabado derecho desde la cámara frontal (el
       * compositor del anillo corrige el eje V); la ficha embebe la placa tal
       * cual, sin rotaciones extra. */
      ectx.drawImage(input.renderCanvas, 0, 0);
      const jpeg = await new Promise<HTMLImageElement | null>((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = emb.toDataURL('image/jpeg', qual);
      });
      if (jpeg) {
        const fit = Math.max((RW - 8) / emb.width, (RH - 8) / emb.height);
        const dw = emb.width * fit;
        const dh = emb.height * fit;
        ctx.drawImage(jpeg, rx + 4 + (RW - 8 - dw) / 2, ry + 4 + (RH - 8 - dh) / 2, dw, dh);
      }
    }
  }
  if (!input.renderCanvas) {
    // Fallback cubierto (render ausente): placa oscura con iniciales (R4)
    ctx.fillStyle = '#1A1712';
    ctx.fillRect(rx, ry, RW, RH);
    ctx.fillStyle = 'rgba(217, 178, 95, 0.14)';
    ctx.fillRect(rx, ry, RW, RH);
    ctx.fillStyle = P.goldSoft;
    ctx.font = font(84, 800);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.brand.initials, rx + RW / 2, ry + RH / 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
  ctx.strokeStyle = P.cardBorder;
  ctx.lineWidth = 1.2;
  roundRect(ctx, rx + 0.5, ry + 0.5, RW - 1, RH - 1, 26);
  ctx.stroke();

  // Columna de marca a la izquierda
  const colX = PAD + 78;
  const colW = rx - colX - 34;

  ctx.save();
  // Escudo del taller: logo PRO o iniciales (R4 — degradación canónica)
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = P.cardBorder;
  ctx.lineWidth = 1.4;
  roundRect(ctx, PAD, y, 62, 62, 16);
  ctx.fill();
  ctx.stroke();
  let pendingInitials = true;
  if (s.brand.logoThumbUrl) {
    const logo = await loadBrandImage(s.brand.logoThumbUrl);
    if (logo) {
      const fit = Math.max(54 / logo.naturalWidth, 54 / logo.naturalHeight);
      const dw = logo.naturalWidth * fit;
      const dh = logo.naturalHeight * fit;
      ctx.save();
      ctx.imageSmoothingQuality = 'high';
      roundRect(ctx, PAD + 3, y + 3, 56, 56, 13);
      ctx.clip();
      ctx.drawImage(logo, PAD + 3 + (56 - dw) / 2, y + 3 + (56 - dh) / 2, dw, dh);
      ctx.restore();
      pendingInitials = false;
    }
  }
  if (pendingInitials) {
    ctx.fillStyle = P.gold;
    ctx.font = font(24, 800);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.brand.initials, PAD + 31, y + 32);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  // Título (hasta 2 líneas) + caption + fecha
  ctx.font = font(24, 800);
  ctx.fillStyle = P.ink;
  const titleLines = wrapText(ctx, s.brand.title, colW).slice(0, 2);
  let ty = y + 20;
  for (const line of titleLines) {
    ctx.fillText(line, colX, ty);
    ty += 30;
  }
  ctx.font = font(12, 700);
  ctx.fillStyle = P.gold;
  ctx.fillText('F I C H A   T É C N I C A   D E   P R O D U C T O', colX, ty + 10);
  ctx.font = font(13, 400);
  ctx.fillStyle = P.muted;
  ctx.fillText(`Generada el ${formatFichaDate(s.capturedAt)}`, colX, ty + 32);
  ctx.restore();

  y += headerH;

  /* ── Grilla: 3 secciones con las 9 tarjetas (R2) ── */
  type CardState = 'plain' | 'safe' | 'risk';
  const sectionCard = (
    cx: number,
    cy: number,
    cw: number,
    ch: number,
    title: string,
    value: string | null,
    state: CardState,
    caption?: string | null,
  ): void => {
    ctx.save();
    if (state === 'safe') {
      ctx.fillStyle = P.safeBg;
      ctx.strokeStyle = P.safeBorder;
      ctx.lineWidth = 1.6;
    } else if (state === 'risk') {
      ctx.fillStyle = P.riskBg;
      ctx.strokeStyle = P.riskBorder;
      ctx.lineWidth = 1.6;
    } else {
      ctx.fillStyle = P.card;
      ctx.strokeStyle = P.cardBorder;
      ctx.lineWidth = 1.2;
    }
    roundRect(ctx, cx, cy, cw, ch, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = P.muted;
    ctx.font = font(CARD_TITLE, 700);
    ctx.fillText(title.toUpperCase(), cx + CARD_PAD, cy + CARD_PAD + CARD_TITLE * 0.85);

    ctx.fillStyle = state === 'risk' ? P.riskInk : state === 'safe' ? P.safeInk : P.ink;
    ctx.font = font(CARD_VALUE, 600);
    const text = value ?? '—';
    const lines = wrapText(ctx, text, cw - CARD_PAD * 2).slice(0, title === 'Margen' ? 3 : 2);
    let ly = cy + CARD_PAD + CARD_TITLE + TITLE_GAP + CARD_LINE * 0.8;
    for (const line of lines) {
      ctx.fillText(line, cx + CARD_PAD, ly);
      ly += CARD_LINE;
    }
    if (caption) {
      ctx.font = font(11, 600);
      ctx.fillText(caption, cx + CARD_PAD, ly - CARD_LINE + 6);
    }
    ctx.restore();
  };

  const sectionTitle = (label: string, baseline: number): void => {
    ctx.fillStyle = P.gold;
    ctx.font = font(15, 800);
    ctx.fillText(label.toUpperCase(), PAD, baseline);
    const textW = ctx.measureText(label.toUpperCase()).width;
    ctx.strokeStyle = P.hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD + textW + 24, baseline + 1);
    ctx.lineTo(W - PAD, baseline + 1);
    ctx.stroke();
  };

  // 1) PRODUCTO (4 tarjetas)
  let cursor = y + 14;
  sectionTitle('Producto', cursor);
  const py = cursor + 14;
  cursor = py + prodCH;
  let cx = PAD;
  /* Caja, tabla, termos y Torpedo: la ficha muestra solo el Modelo; las
   * medidas técnicas quedan fuera y los huecos de la grilla se conservan. */
  const prodCards: Array<[string, string | null]> = isMateBox
    ? [
        ['Modelo', s.modeloEtiqueta],
        ['Medidas', prodValues[0] ?? null],
        ['Superficie Frontal', prodValues[1] ?? null],
        ['Modo', prodValues[2] ?? null],
      ]
    : isBoard || isBox || isThermo || isTorpedo
      ? [['Modelo', s.modeloEtiqueta]]
      : [
          ['Modelo', s.modeloEtiqueta],
          ['Diámetro Exterior', prodValues[0] ?? null],
          ['Diámetro Interior', prodValues[1] ?? null],
          ['Ancho de Banda', prodValues[2] ?? null],
        ];
  for (const [t, v] of prodCards) {
    sectionCard(cx, py, prodCardW, prodCH, t, v, 'plain');
    cx += prodCardW + gap;
  }

  // 2) GRABADO / ESTAMPADO (3 tarjetas; "Sin diseño cargado" cuando no hay archivo)
  cursor += SECT;
  sectionTitle(
    isMateBox
      ? 'Grabado / Sticker'
      : isBoard
        ? 'Grabado Láser'
        : isBox
          ? 'Estampado'
          : 'Grabado',
    cursor + 12,
  );
  const gy = cursor + 26;
  cursor = gy + grabCH;
  cx = PAD;
  const margenState: CardState = gEmpty
    ? 'plain'
    : s.margenEstado === 'safe'
      ? 'safe'
      : s.margenEstado === 'overflow'
        ? 'risk'
        : 'plain';
  const grabCards: Array<[string, string | null, CardState]> = [
    ['Escala', gEmpty ? 'Sin diseño cargado' : s.escalaEtiqueta, 'plain'],
    [
      isThermo || isMateBox ? 'Posición' : 'Rotación',
      gEmpty
        ? 'Sin diseño cargado'
        : isMateBox
          ? (s.matebox?.posicionEtiqueta ?? '—')
          : isThermo
            ? (s.thermo?.posicionEtiqueta ?? '—')
            : s.rotacionEtiqueta,
      'plain',
    ],
  ];
  if (!hideMargen) {
    grabCards.push(['Margen', gEmpty ? 'Sin diseño cargado' : s.margenEtiqueta, margenState]);
  }
  for (const [t, v, st] of grabCards) {
    sectionCard(
      cx,
      gy,
      grabCardW,
      grabCH,
      t,
      v,
      st,
      t === 'Margen' && s.margenAproximado ? 'Detección aproximada' : null,
    );
    cx += grabCardW + gap;
  }

  // 3) ACABADOS (2 tarjetas — descriptores fijos R3)
  cursor += SECT;
  sectionTitle('Acabados', cursor + 12);
  const ay = cursor + 26;
  cursor = ay + acaCH;
  cx = PAD;
  const acaCards: Array<[string, string | null]> = isMateBox
    ? [
        ['Color del Cartón', s.matebox!.colorEtiqueta],
        ['Color de la Manija', s.matebox!.manijaEtiqueta],
      ]
    : isBoard
      ? [
        ['Madera', s.board!.maderaEtiqueta],
        ['Intensidad de Quemado', s.board!.quemadoEtiqueta],
      ]
    : isBox
      ? [
          ['Color del Cartón', s.box!.colorEtiqueta],
          ['Tinte del Estampado', s.box!.tinteEtiqueta],
        ]
      : isThermo
      ? [
          ['Acabado', s.thermo?.acabadoEtiqueta ?? null],
          ['Color / Cuerpo', s.cuerpoEtiqueta],
        ]
      : [
          [isTorpedo ? 'Banda' : 'Virola', s.virolaEtiqueta],
          ['Color / Cuerpo', s.cuerpoEtiqueta],
        ];
  for (const [t, v] of acaCards) {
    sectionCard(cx, ay, acaCardW, acaCH, t, v, 'plain');
    cx += acaCardW + gap;
  }
  y = cursor;

  /* ── Observaciones (R5: bloque opcional, máx 2 líneas con `…`) ── */
  if (obsLines.length > 0) {
    y += SECT;
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = P.cardBorder;
    ctx.lineWidth = 1.2;
    roundRect(ctx, PAD, y, gridW, obsH, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = P.goldSoft;
    roundRect(ctx, PAD + 10, y + 14, 4, obsH - 28, 2);
    ctx.fill();

    ctx.fillStyle = P.muted;
    ctx.font = font(CARD_TITLE, 700);
    ctx.fillText('OBSERVACIONES', PAD + 30, y + CARD_PAD + CARD_TITLE * 0.85);
    ctx.fillStyle = P.ink;
    ctx.font = font(18, 400);
    let ly = y + CARD_PAD + CARD_TITLE + TITLE_GAP + LINE_ROW * 0.8;
    for (const line of obsLines) {
      ctx.fillText(line, PAD + 30, ly);
      ly += LINE_ROW;
    }
    ctx.restore();
    y += obsH;
  }

  /* ── Pie del taller (R4: sin nombre ⇒ fallback; sin IG ⇒ removido; sin WA ⇒ sin CTA) ── */
  y += 26;
  ctx.strokeStyle = P.hairline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(W - PAD, y);
  ctx.stroke();
  y += 22;

  ctx.fillStyle = P.ink;
  ctx.font = font(15, 700);
  ctx.fillText(s.brand.title, PAD, y);
  if (s.linkId) {
    ctx.fillStyle = P.muted;
    ctx.font = font(11, 600);
    ctx.fillText(`Enlace comercial ${s.linkId}`, PAD, y + 22);
  }

  // CTA del pie: SOLO con WhatsApp válido (R4: sin WA ⇒ pie sin CTA claro)
  if (s.brand.whatsappE164) {
    const label = `WhatsApp ${s.brand.whatsappE164}`;
    ctx.font = font(13, 700);
    const tw = ctx.measureText(label).width;
    const pillW = tw + 44;
    const pillH = 30;
    const px = W - PAD - pillW;
    const ppy = y - 10;
    ctx.save();
    ctx.fillStyle = P.chipGreen;
    roundRect(ctx, px, ppy, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(label, px + 26, ppy + pillH / 2 + 4.5);
    ctx.beginPath();
    ctx.arc(px + 15, ppy + pillH / 2, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = P.chipGreen;
    ctx.font = font(9, 900);
    ctx.textAlign = 'center';
    ctx.fillText('W', px + 15, ppy + pillH / 2 + 3.5);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  // Firma fina (fecha + plataforma — nunca tapa el contacto, R6)
  ctx.fillStyle = 'rgba(34, 26, 16, 0.55)';
  ctx.font = font(10, 400);
  ctx.textAlign = 'center';
  ctx.fillText(`Ficha generada con YunqueDeIdeas · ${formatFichaDate(s.capturedAt)}`, W / 2, H - 20);
  ctx.textAlign = 'left';

  return canvas;
}

/** PNG del canvas final — el caller verifica la cota ≤ 5 MB (R6). */
export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
