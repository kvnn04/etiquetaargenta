/* ============================================================================
 * CAJA BOLSA MATE 15×15×15 — contrato FREE del catálogo
 * ----------------------------------------------------------------------------
 * Pinnea lo que el producto promete:
 *   · registro/categoría/familia y medidas del prototipo (cubo 150 mm);
 *   · área útil frontal 134 × 134 mm con 8 mm de margen por lado;
 *   · escala 12–100 % (default 50) sin rotación 2D ni espejo;
 *   · 6 colores de caja + 6 de manija, modo láser/sticker y posición X/Y;
 *   · snapshot de la ficha (familia matebox) y payload/visor del enlace.
 * ============================================================================ */

import { describe, expect, it } from 'vitest';
import {
  MATEBOX_21_MODEL_ID,
  MATEBOX_21_SPEC,
  MATEBOX_MODEL_ID,
  MATEBOX_SPEC,
  getCatalogProduct,
  isMateBoxProduct,
  resolveMateBoxProduct,
  resolveProduct,
} from '@/lib/catalog';
import {
  DEFAULT_MATEBOX_CONFIG,
  MATEBOX_BOX_COLORS,
  MATEBOX_DEFAULT_BURN_PCT,
  MATEBOX_DEFAULT_SCALE_PCT,
  MATEBOX_HANDLE_COLORS,
  formatMateBoxBurnLabel,
  formatMateBoxScaleLabel,
  mateBoxBurnColor,
  mateBoxColorName,
  mateBoxDesignSizeMm,
  mateBoxDrawRectPx,
  mateBoxHandleColorName,
  mateBoxLayout,
  mateBoxModeLabel,
  mateBoxPlacementMm,
  mateBoxSurface,
  mateBoxVisualTopMm,
  evaluateMateBoxOverflow,
  normalizeMateBoxBurn,
  normalizeMateBoxConfig,
  normalizeMateBoxPosition,
  normalizeMateBoxScale,
  normalizeMateBoxScaleFor,
} from '@/lib/matebox';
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

const MATEBOX = resolveProduct(MATEBOX_MODEL_ID);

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

describe('catálogo — Caja Bolsa Mate 15×15×15 · FREE', () => {
  it('entra al registro como familia matebox, categoría cajas y sin candado', () => {
    expect(MATEBOX.id).toBe(MATEBOX_MODEL_ID);
    expect(MATEBOX.family).toBe('matebox');
    expect(MATEBOX.category).toBe('cajas');
    expect(MATEBOX.pro).toBe(false);
    expect(isMateBoxProduct(MATEBOX)).toBe(true);
    expect(getCatalogProduct(MATEBOX_MODEL_ID)).toBe(MATEBOX);
    expect(resolveMateBoxProduct('desconocido')).toBe(MATEBOX);
  });

  it('medidas del prototipo: cubo 150 mm y área útil 134 × 134 con 8 mm', () => {
    const spec = MATEBOX_SPEC;
    expect([spec.widthMm, spec.depthMm, spec.heightMm]).toEqual([150, 150, 150]);
    expect([spec.printWidthMm, spec.printHeightMm]).toEqual([134, 134]);
    expect(spec.printMarginMm).toBe(8);
    expect(spec.defaultScalePct).toBe(50);
    expect([spec.minScalePct, spec.maxScalePct]).toEqual([12, 100]);
    expect(spec.dimensionsLabel).toBe('150 × 150 × 150 mm');
  });

  it('la ficha imprime el nombre comercial completo (sin prefijo "Mate")', () => {
    expect(formatModeloCard(MATEBOX_MODEL_ID)).toEqual({
      etiqueta: 'Caja Bolsa Mate 15×15×15',
      modelId: MATEBOX_MODEL_ID,
    });
  });
});

describe('catálogo — Caja Bolsa Mate 21×21×12 · FREE', () => {
  const BOX_21 = resolveProduct(MATEBOX_21_MODEL_ID);

  it('se suma como producto matebox FREE de la categoría cajas', () => {
    expect(BOX_21.id).toBe(MATEBOX_21_MODEL_ID);
    expect(BOX_21.family).toBe('matebox');
    expect(BOX_21.category).toBe('cajas');
    expect(BOX_21.pro).toBe(false);
    expect(isMateBoxProduct(BOX_21)).toBe(true);
    expect(getCatalogProduct(MATEBOX_21_MODEL_ID)).toBe(BOX_21);
    expect(resolveMateBoxProduct(MATEBOX_21_MODEL_ID)).toBe(BOX_21);
    // El fallback histórico sigue siendo la caja de 15 cm.
    expect(resolveMateBoxProduct('desconocido').id).toBe(MATEBOX_MODEL_ID);
  });

  it('mide 210 × 120 × 210 mm con área útil 194 × 194 y 8 mm de margen', () => {
    const spec = MATEBOX_21_SPEC;
    expect([spec.widthMm, spec.depthMm, spec.heightMm]).toEqual([210, 120, 210]);
    expect([spec.printWidthMm, spec.printHeightMm]).toEqual([194, 194]);
    expect(spec.printMarginMm).toBe(8);
    expect(spec.defaultScalePct).toBe(50);
    expect([spec.minScalePct, spec.maxScalePct]).toEqual([12, 100]);
    expect(spec.dimensionsLabel).toBe('210 × 210 × 120 mm');
  });

  it('la ficha imprime el nombre comercial completo', () => {
    expect(formatModeloCard(MATEBOX_21_MODEL_ID)).toEqual({
      etiqueta: 'Caja Bolsa Mate 21×21×12',
      modelId: MATEBOX_21_MODEL_ID,
    });
  });

  it('100 % = 194 × 194 mm y 50 % = 97 × 97 mm', () => {
    const surface = mateBoxSurface(MATEBOX_21_SPEC);
    expect([surface.widthMm, surface.heightMm]).toEqual([194, 194]);
    expect(surface.aspect).toBe(1);

    const full = mateBoxDesignSizeMm(MATEBOX_21_SPEC, 1, 100);
    expect(full.widthMm).toBeCloseTo(194, 5);
    expect(full.heightMm).toBeCloseTo(194, 5);

    const half = mateBoxDesignSizeMm(MATEBOX_21_SPEC, 1, 50);
    expect(half.widthMm).toBeCloseTo(97, 5);
    expect(half.heightMm).toBeCloseTo(97, 5);
  });

  it('la posición X/Y se limita al espacio libre de 194 × 194 mm', () => {
    const corner = mateBoxPlacementMm(MATEBOX_21_SPEC, 1, 50, 100, 100);
    expect(corner.maxOffsetXMm).toBeCloseTo(48.5, 5);
    expect(corner.maxOffsetYMm).toBeCloseTo(48.5, 5);
    expect(corner.centerXMm).toBeCloseTo(48.5, 5);
    expect(corner.centerYMm).toBeCloseTo(48.5, 5);

    const full = mateBoxPlacementMm(MATEBOX_21_SPEC, 1, 100, 100, -100);
    expect(full.maxOffsetXMm).toBe(0);
    expect(full.maxOffsetYMm).toBe(0);
  });

  it('la manija escala 1,4× y llega a los 296,8 mm', () => {
    const layout = mateBoxLayout(MATEBOX_21_SPEC);
    expect(layout.detailScale).toBeCloseTo(1.4, 10);
    expect(layout.handleHalfWidthMm).toBeCloseTo(14.7, 10);
    const ys = layout.handlePoints.map((p) => p[1]);
    expect(Math.min(...ys)).toBeCloseTo(207.2, 5);
    expect(Math.max(...ys)).toBeCloseTo(296.8, 5);
    expect(Math.max(...ys)).toBeCloseTo(mateBoxVisualTopMm(MATEBOX_21_SPEC), 10);
  });

  it('la textura frontal mapea 194 mm sobre la cara de 210 mm (8 mm de margen)', () => {
    const face = 1024;
    const full = mateBoxPlacementMm(MATEBOX_21_SPEC, 1, 100, 0, 0);
    const fullRect = mateBoxDrawRectPx(face, face, MATEBOX_21_SPEC, full);
    expect(fullRect.width).toBeCloseTo((194 / 210) * face, 5);
    expect(fullRect.x).toBeCloseTo((8 / 210) * face, 5);

    const half = mateBoxPlacementMm(MATEBOX_21_SPEC, 1, 50, 0, 0);
    const halfRect = mateBoxDrawRectPx(face, face, MATEBOX_21_SPEC, half);
    expect(halfRect.width).toBeCloseTo((97 / 210) * face, 5);
    expect(halfRect.x).toBeCloseTo((face - halfRect.width) / 2, 5);
  });

  it('la ficha usa las medidas y la superficie de la caja de 21 cm', () => {
    const snap = captureFichaSnapshot({
      state: {
        mateModel: MATEBOX_21_MODEL_ID,
        extDiameter: null,
        intDiameter: null,
        bodyPreset: 'algarrobo',
        metalPreset: 'alpaca',
        bodyColor: null,
        virolaColor: null,
        design: { rotation: 0, scale: 50, mirror: false },
        matebox: { ...DEFAULT_MATEBOX_CONFIG },
      },
      designAssetPresent: true,
      designAspect: 1,
      hasProject: true,
      overflow: evaluateMateBoxOverflow(MATEBOX_21_SPEC, { scalePct: 50, aspect: 1 }),
      inkDegraded: false,
      brand: brand(),
      nowMs: 1_700_000_000_000,
    });

    expect(snap.family).toBe('matebox');
    expect(snap.matebox?.medidasEtiqueta).toBe('210 × 210 × 120 mm');
    expect(snap.matebox?.superficieEtiqueta).toBe('194.0 × 194.0 mm');
    expect(snap.escalaEtiqueta).toBe('50%');
    expect(snap.margenEstado).toBe('safe');
  });

  it('el link normaliza la escala con el spec de 21 cm', () => {
    expect(scaleFractionFromPct(50, 'matebox', null, null, null, MATEBOX_21_SPEC)).toBe(0.5);
    expect(normalizeMateBoxScaleFor(MATEBOX_21_SPEC, 5)).toBe(12);
    expect(normalizeMateBoxScaleFor(MATEBOX_21_SPEC, 120)).toBe(100);
  });
});

describe('escala, superficie y posición del diseño', () => {
  it('default 50 % y rango 12–100 % con paso 1 %', () => {
    expect(MATEBOX_DEFAULT_SCALE_PCT).toBe(50);
    expect(normalizeMateBoxScale(undefined)).toBe(50);
    expect(normalizeMateBoxScale(5)).toBe(12);
    expect(normalizeMateBoxScale(120)).toBe(100);
    expect(normalizeMateBoxScale(49.6)).toBe(50);
    expect(normalizeMateBoxScaleFor(MATEBOX_SPEC, 12.4)).toBe(12);
    expect(formatMateBoxScaleLabel(50)).toBe('50%');
    expect(formatMateBoxScaleLabel(49.5)).toBe('50%');
  });

  it('100 % = área útil completa (134 × 134 mm) y 50 % = mitad', () => {
    const surface = mateBoxSurface(MATEBOX_SPEC);
    expect(surface.widthMm).toBe(134);
    expect(surface.heightMm).toBe(134);
    expect(surface.aspect).toBe(1);

    const full = mateBoxDesignSizeMm(MATEBOX_SPEC, 1, 100);
    expect(full.widthMm).toBeCloseTo(134, 5);
    expect(full.heightMm).toBeCloseTo(134, 5);

    const half = mateBoxDesignSizeMm(MATEBOX_SPEC, 1, 50);
    expect(half.widthMm).toBeCloseTo(67, 5);
    expect(half.heightMm).toBeCloseTo(67, 5);
  });

  it('la posición X/Y se limita al espacio libre del área frontal', () => {
    const centered = mateBoxPlacementMm(MATEBOX_SPEC, 1, 50, 0, 0);
    const corner = mateBoxPlacementMm(MATEBOX_SPEC, 1, 50, 100, 100);
    expect(corner.maxOffsetXMm).toBeCloseTo(33.5, 5);
    expect(corner.maxOffsetYMm).toBeCloseTo(33.5, 5);
    expect(corner.centerXMm).toBeCloseTo(33.5, 5);
    expect(corner.centerYMm).toBeCloseTo(33.5, 5);
    expect(corner.centerXMm).toBeGreaterThan(centered.centerXMm);

    const clamped = mateBoxPlacementMm(MATEBOX_SPEC, 1, 50, 999, -999);
    expect(clamped.centerXMm).toBeCloseTo(corner.maxOffsetXMm, 5);
    expect(clamped.centerYMm).toBeCloseTo(-corner.maxOffsetYMm, 5);
    expect(normalizeMateBoxPosition(999)).toBe(100);
    expect(normalizeMateBoxPosition(-999)).toBe(-100);
    expect(normalizeMateBoxPosition(Number.NaN)).toBe(0);
  });

  it('al 100 % no hay espacio para desplazar: el diseño queda centrado', () => {
    const full = mateBoxPlacementMm(MATEBOX_SPEC, 1, 100, 100, -100);
    expect(full.maxOffsetXMm).toBe(0);
    expect(full.maxOffsetYMm).toBe(0);
    expect(full.centerXMm).toBeCloseTo(0, 5);
    expect(full.centerYMm).toBeCloseTo(0, 5);
  });

  it('la manija nace en la tapa y llega a los 212 mm (base apoyada en Y=0)', () => {
    const layout = mateBoxLayout(MATEBOX_SPEC);
    const ys = layout.handlePoints.map((p) => p[1]);
    // 150 mm de cubo + 62 mm de arco; la base de la manija queda 2 mm bajo la tapa.
    expect(Math.min(...ys)).toBe(148);
    expect(Math.max(...ys)).toBe(212);
    expect(Math.max(...ys)).toBe(mateBoxVisualTopMm(MATEBOX_SPEC));
    // Nunca dentro del cuerpo: el arranque está sobre la cara superior.
    expect(Math.min(...ys)).toBeGreaterThan(MATEBOX_SPEC.heightMm - 3);
  });

  it('la textura frontal mapea 134 mm sobre la cara de 150 mm (8 mm de margen)', () => {
    const face = 1024;
    const full = mateBoxPlacementMm(MATEBOX_SPEC, 1, 100, 0, 0);
    const fullRect = mateBoxDrawRectPx(face, face, MATEBOX_SPEC, full);
    // 100 % ⇒ 134/150 del canvas, con 8/150 de margen por lado.
    expect(fullRect.width).toBeCloseTo((134 / 150) * face, 5);
    expect(fullRect.x).toBeCloseTo((8 / 150) * face, 5);

    const half = mateBoxPlacementMm(MATEBOX_SPEC, 1, 50, 0, 0);
    const halfRect = mateBoxDrawRectPx(face, face, MATEBOX_SPEC, half);
    expect(halfRect.width).toBeCloseTo((67 / 150) * face, 5);
    expect(halfRect.x).toBeCloseTo((face - halfRect.width) / 2, 5);
  });
});

describe('paletas, modos y color de quemado', () => {
  it('6 colores de caja + 6 de manija del prototipo', () => {
    expect(MATEBOX_BOX_COLORS.map((c) => c.name)).toEqual([
      'Kraft Natural',
      'Blanco Mate',
      'Negro Mate',
      'Cartón Gris',
      'Rosa Pastel',
      'Verde Salvia',
    ]);
    expect(MATEBOX_BOX_COLORS.map((c) => c.hex)).toEqual([
      '#C29B6E',
      '#F4F4F2',
      '#262626',
      '#9E9A93',
      '#E8C3C8',
      '#A3B19B',
    ]);
    expect(MATEBOX_HANDLE_COLORS.map((c) => c.name)).toEqual([
      'Negro',
      'Crudo / Natural',
      'Blanco',
      'Rojo',
      'Azul Marino',
      'Verde Oliva',
    ]);
    expect(mateBoxColorName('#C29B6E')).toBe('Kraft Natural');
    expect(mateBoxHandleColorName('#1A1A1A')).toBe('Negro');
    expect(mateBoxColorName('#123456')).toBe('Color Libre');
  });

  it('modos comerciales con sus etiquetas', () => {
    expect(mateBoxModeLabel('laser')).toBe('Grabado Láser');
    expect(mateBoxModeLabel('sticker')).toBe('Sticker Color');
  });

  it('intensidad 35–100 % (default 85) y configuración tolerante', () => {
    expect(MATEBOX_DEFAULT_BURN_PCT).toBe(85);
    expect(normalizeMateBoxBurn(undefined)).toBe(85);
    expect(normalizeMateBoxBurn(10)).toBe(35);
    expect(normalizeMateBoxBurn(150)).toBe(100);
    expect(formatMateBoxBurnLabel(92.4)).toBe('92%');
    expect(
      normalizeMateBoxConfig({
        boxColor: '#abcdef',
        handleColor: '#123456',
        mode: 'sticker',
        posX: 999,
        posY: -999,
        burnIntensity: 10,
      }),
    ).toEqual({
      boxColor: '#ABCDEF',
      handleColor: '#123456',
      mode: 'sticker',
      posX: 100,
      posY: -100,
      burnIntensity: 35,
    });
    expect(normalizeMateBoxConfig(null)).toEqual(DEFAULT_MATEBOX_CONFIG);
  });

  it('cartón claro ⇒ quemado oscuro; cartón oscuro ⇒ quemado claro', () => {
    const kraft = mateBoxBurnColor('#C29B6E');
    expect(kraft.isLightOnDark).toBe(false);
    expect([kraft.r, kraft.g, kraft.b]).toEqual([43, 25, 13]);
    expect(kraft.css).toBe('#2B190D');

    const black = mateBoxBurnColor('#262626');
    expect(black.isLightOnDark).toBe(true);
    expect([black.r, black.g, black.b]).toEqual([215, 205, 190]);
    expect(black.css).toBe('#D7CDC0');
  });
});

describe('ficha de la caja bolsa', () => {
  it('captura familia matebox con medidas, modo, colores y posición', () => {
    const snap = captureFichaSnapshot({
      state: {
        mateModel: MATEBOX_MODEL_ID,
        extDiameter: null,
        intDiameter: null,
        bodyPreset: 'algarrobo',
        metalPreset: 'alpaca',
        bodyColor: null,
        virolaColor: null,
        design: { rotation: 0, scale: 50, mirror: true },
        matebox: {
          boxColor: '#C29B6E',
          handleColor: '#1A1A1A',
          mode: 'laser',
          posX: 100,
          posY: -100,
          burnIntensity: 85,
        },
      },
      designAssetPresent: true,
      designAspect: 1,
      hasProject: true,
      overflow: evaluateMateBoxOverflow(MATEBOX_SPEC, { scalePct: 50, aspect: 1 }),
      inkDegraded: true,
      brand: brand(),
      nowMs: 1_700_000_000_000,
    });

    expect(snap.family).toBe('matebox');
    expect(snap.thermo).toBeNull();
    expect(snap.box).toBeNull();
    expect(snap.board).toBeNull();
    expect(snap.matebox).toEqual({
      medidasEtiqueta: '150 × 150 × 150 mm',
      superficieEtiqueta: '134.0 × 134.0 mm',
      modoEtiqueta: 'Grabado Láser',
      colorEtiqueta: 'Kraft Natural',
      manijaEtiqueta: 'Negro',
      intensidadEtiqueta: '85%',
      posicionEtiqueta: 'X +100 · Y -100',
    });
    expect(snap.escalaEtiqueta).toBe('50%');
    expect(snap.rotacionEtiqueta).toBe('0°');
    expect(snap.margenEstado).toBe('safe');
    // La cara frontal es plana: el margen es exacto, nunca "aproximado".
    expect(snap.margenAproximado).toBe(false);
    expect(snap.extDiameterMm).toBeNull();
    expect(snap.intDiameterMm).toBeNull();
    expect(snap.bandaMm).toBeNull();
    expect(snap.virolaEtiqueta).toBe('Kraft Natural');
    expect(snap.cuerpoEtiqueta).toBe('Negro');
    expect(snap.hash.startsWith('f1:')).toBe(true);
  });

  it('currentOverflowCheck usa el área frontal de 134 × 134 mm', () => {
    const check = currentOverflowCheck({
      hasDesignAsset: true,
      inkEnvelope: { inkMaxMm: 999, inkMinMm: 0 },
      inkScanDegraded: false,
      baseSideMm: 134,
      extDiameterMm: 123,
      intDiameterMm: 95,
      scalePct: 100,
      matebox: { spec: MATEBOX_SPEC, aspect: 1 },
    });
    expect(check?.status).toBe('safe');
    expect(check?.overflowOuterMm).toBe(0);
    expect(check?.overflowInnerMm).toBe(0);
  });
});

describe('payload y visor del enlace — familia matebox', () => {
  it('publica la escala de la caja bolsa como fracción y apaga el espejo', () => {
    const variant = buildPublishVariant({
      scale: 50,
      rotation: 0,
      mirror: true, // la caja bolsa no tiene espejo: se apaga
      family: 'matebox',
      mateboxSpec: MATEBOX_SPEC,
    });
    expect(variant.scalePct).toBe(50);
    expect(variant.rotationDeg).toBe(0);
    expect(variant.mirror).toBe(false);
    expect(scaleFractionFromPct(50, 'matebox', null, null, null, MATEBOX_SPEC)).toBe(0.5);
    expect(scaleFractionFromPct(undefined, 'matebox', null, null, null, MATEBOX_SPEC)).toBe(0.5);

    const payload = buildLinkPayload({
      linkId: 'abc123',
      nowMs: 1_700_000_000_000,
      expiresMs: 1_700_000_000_000 + 30 * 24 * 3600_000,
      workshop: { name: 'Taller', logoUrl: null, whatsapp: null, instagram: null },
      mateConfig: {
        model: MATEBOX_MODEL_ID,
        extDiameter: 150,
        intDiameter: 150,
        metal: 'alpaca',
        virolaColor: null,
        topFaceColor: null,
        cupMaterial: 'algarrobo',
        cupColor: null,
        family: 'matebox',
        thermo: null,
        box: null,
        board: null,
        matebox: {
          boxColor: '#C29B6E',
          handleColor: '#1A1A1A',
          mode: 'laser',
          posX: 100,
          posY: -100,
          burnIntensity: 85,
        },
      },
      variants: [variant],
      assetUrl: 'https://cdn.test/design.png',
    });
    expect(payload.mateConfig.family).toBe('matebox');
    expect(payload.mateConfig.matebox).toEqual({
      boxColor: '#C29B6E',
      handleColor: '#1A1A1A',
      mode: 'laser',
      posX: 100,
      posY: -100,
      burnIntensity: 85,
    });
    expect(payload.variants[0]!.scale).toBe(0.5);
    expect(payload.variants[0]!.rotation).toBe(0);
    expect(payload.variants[0]!.mirror).toBe(false);
    expect(payload.variants[0]!.tintApplies).toBeUndefined();
  });

  it('el visor re-arbitra la caja bolsa con su spec y mantiene el modelo', () => {
    const view = buildPublicView({
      schemaVersion: 2,
      linkId: 'abc123',
      createdAt: new Date(1_700_000_000_000).toISOString(),
      expiresAt: new Date(1_700_000_000_000 + 30 * 24 * 3600_000).toISOString(),
      workshop: { name: 'Taller', logoUrl: null, whatsapp: null, instagram: null },
      mateConfig: {
        model: MATEBOX_MODEL_ID,
        extDiameter: 150,
        intDiameter: 150,
        metal: 'alpaca',
        virolaColor: null,
        topFaceColor: null,
        cupMaterial: 'algarrobo',
        cupColor: null,
        family: 'matebox',
        matebox: {
          boxColor: '#262626',
          handleColor: '#B8292F',
          mode: 'sticker',
          posX: 25,
          posY: -25,
          burnIntensity: 60,
        },
      },
      variants: [
        {
          id: 'A',
          label: 'Diseño actual',
          assetUrl: 'https://cdn.test/design.png',
          scale: 0.5,
          rotation: 0,
          mirror: true,
          risk: null,
        },
      ],
    });
    expect(view.mate.family).toBe('matebox');
    expect(view.mate.modelId).toBe(MATEBOX_MODEL_ID);
    expect(view.mate.matebox).toEqual({
      boxColor: '#262626',
      handleColor: '#B8292F',
      mode: 'sticker',
      posX: 25,
      posY: -25,
      burnIntensity: 60,
    });
    expect(view.variants[0]!.scalePct).toBe(50);
    expect(view.variants[0]!.rotationDeg).toBe(0);
    expect(view.variants[0]!.mirror).toBe(false);
  });
});

describe('persistencia de la caja bolsa', () => {
  it('el snapshot default trae la configuración de la caja bolsa', () => {
    expect(defaultSnapshot().matebox).toEqual(DEFAULT_MATEBOX_CONFIG);
  });

  it('normalizeState conserva la escala cruda del 50 % y normaliza su bloque', () => {
    const state = normalizeState({
      mateModel: MATEBOX_MODEL_ID,
      design: { scale: 50, rotation: 0, mirror: true },
      matebox: {
        boxColor: '#AABBCC',
        handleColor: 'no-es-color',
        mode: 'sticker',
        posX: 999,
        posY: -999,
        burnIntensity: 10,
      },
    });
    // No debe caer al rango del mate [70,110]: 50 % es válido en la caja bolsa.
    expect(state.design.scale).toBe(50);
    expect(state.matebox).toEqual({
      boxColor: '#AABBCC',
      handleColor: DEFAULT_MATEBOX_CONFIG.handleColor,
      mode: 'sticker',
      posX: 100,
      posY: -100,
      burnIntensity: 35,
    });
  });

  it('un proyecto viejo sin bloque matebox recibe los defaults y escala 50', () => {
    const state = normalizeState({ mateModel: MATEBOX_MODEL_ID });
    expect(state.matebox).toEqual(DEFAULT_MATEBOX_CONFIG);
    expect(state.design.scale).toBe(50);
  });

  it('la caja de 21 cm persiste su modelo y normaliza la escala con su spec', () => {
    const state = normalizeState({
      mateModel: MATEBOX_21_MODEL_ID,
      design: { scale: 50, rotation: 0, mirror: true },
    });
    expect(state.mateModel).toBe(MATEBOX_21_MODEL_ID);
    expect(state.matebox).toEqual(DEFAULT_MATEBOX_CONFIG);
    // La escala de la caja bolsa (12–100 %) no cae al rango del mate [70,110].
    expect(state.design.scale).toBe(50);
  });
});
