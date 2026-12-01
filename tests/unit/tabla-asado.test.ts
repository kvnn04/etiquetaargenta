/* ============================================================================
 * TABLA DE ASADO — contrato FREE del catálogo
 * ----------------------------------------------------------------------------
 * Pinnea lo que el producto promete:
 *   · registro/categoría/familia y medidas del prototipo;
 *   · escala 10–100 % (default 45) con rotación 2D;
 *   · 100 % = área interior 492 × 272 mm con 2.5 % de margen por lado;
 *   · 5 maderas con su tono de quemado, posición X/Y y 35–100 % de quemado;
 *   · snapshot de la ficha (familia board) y payload/visor del enlace.
 * ============================================================================ */

import { describe, expect, it } from 'vitest';
import {
  BOARD_MODEL_ID,
  BOARD_SPEC,
  getCatalogProduct,
  isBoardProduct,
  resolveBoardProduct,
  resolveProduct,
} from '@/lib/catalog';
import {
  BOARD_DEFAULT_BURN_PCT,
  DEFAULT_BOARD_CONFIG,
  BOARD_DEFAULT_SCALE_PCT,
  BOARD_WOODS,
  boardDesignSizeMm,
  boardEngraveSurface,
  boardPlacementMm,
  boardSurface,
  boardWoodById,
  boardWoodName,
  evaluateBoardOverflow,
  formatBoardBurnLabel,
  formatBoardScaleLabel,
  normalizeBoardBurn,
  normalizeBoardConfig,
  normalizeBoardPosition,
  normalizeBoardScale,
  normalizeBoardScaleFor,
  normalizeBoardWood,
} from '@/lib/board';
import {
  captureFichaSnapshot,
  currentOverflowCheck,
  formatModeloCard,
} from '@/lib/quote/snapshot';
import {
  buildLinkPayload,
  buildPublishVariant,
  scaleFractionFromPct,
} from '@/lib/links/payload';
import { buildPublicView } from '@/lib/links/view-shape';
import { defaultSnapshot, normalizeState } from '@/lib/projects/persistence';

const BOARD = resolveProduct(BOARD_MODEL_ID);

function brand() {
  return {
    title: 'Etiqueta Argenta',
    initials: 'EA',
    logoThumbUrl: null,
    logoAllowed: false,
    instagramHandle: 'etiqueta.argenta',
    cta: { kind: 'whatsapp' as const, href: 'https://wa.me/5491100000000' },
  };
}

describe('catálogo — Tabla de Asado · FREE', () => {
  it('entra al registro como familia board, categoría tablas y sin candado', () => {
    expect(BOARD.id).toBe(BOARD_MODEL_ID);
    expect(BOARD.family).toBe('board');
    expect(BOARD.category).toBe('tablas');
    expect(BOARD.pro).toBe(false);
    expect(isBoardProduct(BOARD)).toBe(true);
    expect(getCatalogProduct(BOARD_MODEL_ID)).toBe(BOARD);
    expect(resolveBoardProduct('desconocido')).toBe(BOARD);
  });

  it('medidas del prototipo: 580 × 360 × 35 con canaleta y área interior', () => {
    const spec = BOARD_SPEC;
    expect([spec.widthMm, spec.depthMm, spec.thicknessMm]).toEqual([580, 360, 35]);
    expect(spec.outerRimMm).toBe(28);
    expect(spec.grooveWidthMm).toBe(16);
    expect(spec.grooveDepthMm).toBe(7.5);
    expect(spec.cornerRadiusMm).toBe(24);
    expect(spec.innerCornerRadiusMm).toBeCloseTo(6.4, 5);
    expect([spec.innerWidthMm, spec.innerDepthMm]).toEqual([492, 272]);
    expect(spec.printMarginPct).toBe(2.5);
  });

  it('la ficha imprime el nombre comercial completo (sin prefijo "Mate")', () => {
    expect(formatModeloCard(BOARD_MODEL_ID)).toEqual({
      etiqueta: 'Tabla de Asado',
      modelId: BOARD_MODEL_ID,
    });
  });
});

describe('escala, rotación y posición del grabado', () => {
  it('default 45 % y rango 10–100 % con paso 0.5 %', () => {
    expect(BOARD_SPEC.defaultScalePct).toBe(45);
    expect(BOARD_DEFAULT_SCALE_PCT).toBe(45);
    expect(normalizeBoardScale(undefined)).toBe(45);
    expect(normalizeBoardScale(5)).toBe(10);
    expect(normalizeBoardScale(120)).toBe(100);
    expect(normalizeBoardScale(44.74)).toBe(44.5);
    expect(normalizeBoardScaleFor(BOARD_SPEC, 10.24)).toBe(10);
    expect(formatBoardScaleLabel(45)).toBe('45%');
    expect(formatBoardScaleLabel(44.5)).toBe('44.5%');
  });

  it('100 % = área interior con 2.5 % de margen por lado (467.4 × 258.4 mm)', () => {
    const surface = boardSurface(BOARD_SPEC);
    expect(surface.widthMm).toBe(492);
    expect(surface.heightMm).toBe(272);

    const engrave = boardEngraveSurface(BOARD_SPEC);
    expect(engrave.widthMm).toBeCloseTo(467.4, 5);
    expect(engrave.heightMm).toBeCloseTo(258.4, 5);

    const size = boardDesignSizeMm(BOARD_SPEC, 492 / 272, 100, 0);
    expect(size.widthMm).toBeCloseTo(467.4, 5);
    expect(size.heightMm).toBeCloseTo(258.4, 5);
  });

  it('el diseño rotado se re-inscribe y sigue dentro del área interior', () => {
    for (const deg of [0, 30, 45, 90, 180, 270]) {
      const p = boardPlacementMm(BOARD_SPEC, 2, 100, deg);
      expect(p.bboxWidthMm).toBeLessThanOrEqual(BOARD_SPEC.innerWidthMm + 1e-6);
      expect(p.bboxHeightMm).toBeLessThanOrEqual(BOARD_SPEC.innerDepthMm + 1e-6);
      expect(
        evaluateBoardOverflow(BOARD_SPEC, {
          scalePct: 100,
          rotationDeg: deg,
          aspect: 2,
        }).status,
      ).toBe('safe');
    }
  });

  it('la posición X/Y se limita al espacio libre del grabado', () => {
    const centered = boardPlacementMm(BOARD_SPEC, 492 / 272, 45, 0, 0, 0);
    const right = boardPlacementMm(BOARD_SPEC, 492 / 272, 45, 0, 100, 100);
    expect(right.centerXMm).toBeCloseTo(right.maxOffsetXMm, 5);
    expect(right.centerYMm).toBeCloseTo(right.maxOffsetYMm, 5);
    expect(right.centerXMm).toBeGreaterThan(centered.centerXMm);
    expect(right.centerYMm).toBeGreaterThan(centered.centerYMm);

    const clamped = boardPlacementMm(BOARD_SPEC, 492 / 272, 45, 0, 999, -999);
    expect(clamped.centerXMm).toBeCloseTo(right.maxOffsetXMm, 5);
    expect(clamped.centerYMm).toBeCloseTo(-right.maxOffsetYMm, 5);
    expect(normalizeBoardPosition(999)).toBe(100);
    expect(normalizeBoardPosition(-999)).toBe(-100);
    expect(normalizeBoardPosition(Number.NaN)).toBe(0);
  });
});

describe('maderas y quemado', () => {
  it('paleta comercial de 5 maderas con su tono de quemado', () => {
    expect(BOARD_WOODS.map((w) => w.name)).toEqual([
      'Algarrobo',
      'Quebracho',
      'Nogal',
      'Roble',
      'Eucalipto',
    ]);
    expect(BOARD_WOODS.map((w) => w.hex)).toEqual([
      '#B87A4B',
      '#8C3B2B',
      '#5C3C28',
      '#D4A76A',
      '#DFC39D',
    ]);
    expect(BOARD_WOODS.map((w) => w.burnTint)).toEqual([
      '#2B1205',
      '#1F0804',
      '#120803',
      '#381C08',
      '#3D210D',
    ]);
    expect(boardWoodName('nogal')).toBe('Nogal');
    expect(boardWoodById('raro').id).toBe('algarrobo');
  });

  it('quemado 35–100 % (default 85) y configuración tolerante', () => {
    expect(BOARD_DEFAULT_BURN_PCT).toBe(85);
    expect(normalizeBoardBurn(undefined)).toBe(85);
    expect(normalizeBoardBurn(10)).toBe(35);
    expect(normalizeBoardBurn(150)).toBe(100);
    expect(formatBoardBurnLabel(92.4)).toBe('92%');
    expect(normalizeBoardConfig({ wood: 'roble', posX: 999, posY: -999, burnIntensity: 10 })).toEqual({
      wood: 'roble',
      posX: 100,
      posY: -100,
      burnIntensity: 35,
    });
    expect(normalizeBoardConfig(null)).toEqual(DEFAULT_BOARD_CONFIG);
  });
});

describe('ficha de la tabla', () => {
  it('captura familia board con medidas, superficie, canaleta y acabados', () => {
    const overflow = evaluateBoardOverflow(BOARD_SPEC, {
      scalePct: 45,
      rotationDeg: 90,
      aspect: 2,
    });
    const snap = captureFichaSnapshot({
      state: {
        mateModel: BOARD_MODEL_ID,
        extDiameter: null,
        intDiameter: null,
        bodyPreset: 'algarrobo',
        metalPreset: 'alpaca',
        bodyColor: null,
        virolaColor: null,
        design: { rotation: 90, scale: 45, mirror: true },
        board: { wood: 'nogal', posX: 100, posY: -100, burnIntensity: 92 },
      },
      designAssetPresent: true,
      designAspect: 2,
      hasProject: true,
      overflow,
      inkDegraded: true,
      brand: brand(),
      nowMs: 1_700_000_000_000,
    });

    expect(snap.family).toBe('board');
    expect(snap.thermo).toBeNull();
    expect(snap.box).toBeNull();
    expect(snap.board).toEqual({
      medidasEtiqueta: '580.0 × 360.0 × 35.0 mm',
      superficieEtiqueta: '492.0 × 272.0 mm',
      canaletaEtiqueta: '16.0 × 7.5 mm',
      maderaEtiqueta: 'Nogal',
      quemadoEtiqueta: '92%',
    });
    expect(snap.escalaEtiqueta).toBe('45%');
    expect(snap.rotacionEtiqueta).toBe('90°');
    expect(snap.margenEstado).toBe('safe');
    // La tabla es planar: el margen es exacto, nunca "aproximado".
    expect(snap.margenAproximado).toBe(false);
    expect(snap.extDiameterMm).toBeNull();
    expect(snap.intDiameterMm).toBeNull();
    expect(snap.bandaMm).toBeNull();
    expect(snap.hash.startsWith('f1:')).toBe(true);
  });

  it('currentOverflowCheck usa el área interior de la tabla', () => {
    const check = currentOverflowCheck({
      hasDesignAsset: true,
      inkEnvelope: { inkMaxMm: 999, inkMinMm: 0 },
      inkScanDegraded: false,
      baseSideMm: 492,
      extDiameterMm: 123,
      intDiameterMm: 95,
      scalePct: 100,
      board: { spec: BOARD_SPEC, rotationDeg: 0, aspect: 492 / 272 },
    });
    expect(check?.status).toBe('safe');
    expect(check?.overflowOuterMm).toBe(0);
    expect(check?.overflowInnerMm).toBe(0);
  });
});

describe('payload y visor del enlace — familia board', () => {
  it('publica la escala de tabla como fracción y apaga el espejo', () => {
    const variant = buildPublishVariant({
      scale: 45,
      rotation: 90,
      mirror: true, // la tabla no tiene espejo: se apaga
      family: 'board',
      boardSpec: BOARD_SPEC,
    });
    expect(variant.scalePct).toBe(45);
    expect(variant.rotationDeg).toBe(90);
    expect(variant.mirror).toBe(false);
    expect(scaleFractionFromPct(45, 'board', null, null, BOARD_SPEC)).toBe(0.45);
    expect(scaleFractionFromPct(undefined, 'board', null, null, BOARD_SPEC)).toBe(0.45);

    const payload = buildLinkPayload({
      linkId: 'abc123',
      nowMs: 1_700_000_000_000,
      expiresMs: 1_700_000_000_000 + 30 * 24 * 3600_000,
      workshop: { name: 'Taller', logoUrl: null, whatsapp: null, instagram: null },
      mateConfig: {
        model: BOARD_MODEL_ID,
        extDiameter: 580,
        intDiameter: 360,
        metal: 'alpaca',
        virolaColor: null,
        topFaceColor: null,
        cupMaterial: 'algarrobo',
        cupColor: null,
        family: 'board',
        thermo: null,
        box: null,
        board: { wood: 'nogal', posX: 100, posY: -100, burnIntensity: 92 },
      },
      variants: [variant],
      assetUrl: 'https://cdn.test/design.png',
    });
    expect(payload.mateConfig.family).toBe('board');
    expect(payload.mateConfig.board).toEqual({
      wood: 'nogal',
      posX: 100,
      posY: -100,
      burnIntensity: 92,
    });
    expect(payload.variants[0]!.scale).toBe(0.45);
    expect(payload.variants[0]!.rotation).toBe(90);
    expect(payload.variants[0]!.mirror).toBe(false);
    expect(payload.variants[0]!.tintApplies).toBeUndefined();
  });

  it('el visor re-arbitra la tabla con su spec y mantiene el modelo del catálogo', () => {
    const view = buildPublicView({
      schemaVersion: 2,
      linkId: 'abc123',
      createdAt: new Date(1_700_000_000_000).toISOString(),
      expiresAt: new Date(1_700_000_000_000 + 30 * 24 * 3600_000).toISOString(),
      workshop: { name: 'Taller', logoUrl: null, whatsapp: null, instagram: null },
      mateConfig: {
        model: BOARD_MODEL_ID,
        extDiameter: 580,
        intDiameter: 360,
        metal: 'alpaca',
        virolaColor: null,
        topFaceColor: null,
        cupMaterial: 'algarrobo',
        cupColor: null,
        family: 'board',
        board: { wood: 'roble', posX: 50, posY: -50, burnIntensity: 70 },
      },
      variants: [
        {
          id: 'A',
          label: 'Diseño actual',
          assetUrl: 'https://cdn.test/design.png',
          scale: 0.45,
          rotation: 90,
          mirror: true,
          risk: null,
        },
      ],
    });
    expect(view.mate.family).toBe('board');
    expect(view.mate.modelId).toBe(BOARD_MODEL_ID);
    expect(view.mate.board).toEqual({
      wood: 'roble',
      posX: 50,
      posY: -50,
      burnIntensity: 70,
    });
    expect(view.variants[0]!.scalePct).toBe(45);
    expect(view.variants[0]!.rotationDeg).toBe(90);
    expect(view.variants[0]!.mirror).toBe(false);
  });
});

describe('persistencia de la tabla', () => {
  it('el snapshot default trae la configuración de tabla', () => {
    expect(defaultSnapshot().board).toEqual(DEFAULT_BOARD_CONFIG);
  });

  it('normalizeState conserva la escala cruda de la tabla y normaliza su bloque', () => {
    const state = normalizeState({
      mateModel: BOARD_MODEL_ID,
      design: { scale: 45, rotation: 90, mirror: true },
      board: { wood: 'roble', posX: 999, posY: -999, burnIntensity: 10 },
    });
    // No debe caer al rango del mate [70,110]: 45 % es válido en la tabla.
    expect(state.design.scale).toBe(45);
    expect(state.board).toEqual({
      wood: 'roble',
      posX: 100,
      posY: -100,
      burnIntensity: 35,
    });
  });

  it('un proyecto viejo sin bloque board recibe los defaults', () => {
    const state = normalizeState({ mateModel: BOARD_MODEL_ID });
    expect(state.board).toEqual(DEFAULT_BOARD_CONFIG);
    expect(state.design.scale).toBe(45);
  });

  it('normalizeBoardWood descarta ids desconocidos', () => {
    expect(normalizeBoardWood('eucalipto')).toBe('eucalipto');
    expect(normalizeBoardWood('plastico')).toBe('algarrobo');
  });
});
