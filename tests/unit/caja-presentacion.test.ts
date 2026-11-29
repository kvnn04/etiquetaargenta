/* ============================================================================
 * CAJA DE PRESENTACIÓN MATERA — contrato FREE del catálogo
 * ----------------------------------------------------------------------------
 * Pinna lo que el producto promete:
 *   · registro/categoría/familia y medidas del prototipo;
 *   · escala 20–100 % (default 85) y rotación 2D;
 *   · 100 % = tapa completa 264 × 164 mm con fit consciente de la rotación;
 *   · paleta + tinte (Auto/Dorado/Blanco/Original), tinte en SVG e imágenes;
 *   · snapshot de la ficha (familia box) y payload/visor del enlace.
 * ============================================================================ */

import { describe, expect, it } from 'vitest';
import {
  BOX_MODEL_ID,
  BOX_SPEC,
  getCatalogProduct,
  isBoxProduct,
  resolveProduct,
} from '@/lib/catalog';
import {
  BOX_DEFAULT_SCALE_PCT,
  BOX_PALETTE,
  boxBodyColor,
  boxColorName,
  boxDesignSizeMm,
  boxPrintColor,
  boxSurface,
  evaluateBoxOverflow,
  formatBoxScaleLabel,
  normalizeBoxConfig,
  normalizeBoxScale,
  normalizeBoxScaleFor,
  normalizeBoxTint,
} from '@/lib/box';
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

const BOX = resolveProduct(BOX_MODEL_ID);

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

describe('catálogo — Caja de Presentación Matera · FREE', () => {
  it('entra al registro como familia box, categoría cajas y sin candado', () => {
    expect(BOX.id).toBe(BOX_MODEL_ID);
    expect(BOX.family).toBe('box');
    expect(BOX.category).toBe('cajas');
    expect(BOX.pro).toBe(false);
    expect(isBoxProduct(BOX)).toBe(true);
    expect(getCatalogProduct(BOX_MODEL_ID)).toBe(BOX);
  });

  it('medidas del prototipo: caja 260 × 160 × 118 y tapa 264 × 164 × 36', () => {
    const spec = BOX_SPEC;
    expect([spec.widthMm, spec.depthMm, spec.heightMm]).toEqual([260, 160, 118]);
    expect([spec.lidWidthMm, spec.lidDepthMm, spec.lidHeightMm]).toEqual([264, 164, 36]);
    expect([spec.printWidthMm, spec.printHeightMm]).toEqual([264, 164]);
    expect(spec.lidTopYMm).toBeCloseTo(121.2, 5);
  });

  it('la ficha imprime el nombre comercial completo (sin prefijo "Mate")', () => {
    expect(formatModeloCard(BOX_MODEL_ID)).toEqual({
      etiqueta: 'Caja de Presentación Matera',
      modelId: BOX_MODEL_ID,
    });
  });
});

describe('escala y rotación 2D de la caja', () => {
  it('default 85 % y rango 20–100 % con paso 0.5 %', () => {
    expect(BOX_SPEC.defaultScalePct).toBe(85);
    expect(BOX_DEFAULT_SCALE_PCT).toBe(85);
    expect(normalizeBoxScale(undefined)).toBe(85);
    expect(normalizeBoxScale(10)).toBe(20);
    expect(normalizeBoxScale(120)).toBe(100);
    expect(normalizeBoxScale(84.74)).toBe(84.5);
    expect(normalizeBoxScaleFor(BOX_SPEC, 20.24)).toBe(20);
    expect(formatBoxScaleLabel(85)).toBe('85%');
    expect(formatBoxScaleLabel(84.5)).toBe('84.5%');
  });

  it('100 % = tapa completa (264 × 164 mm) en la orientación del diseño', () => {
    const landscape = boxDesignSizeMm(BOX_SPEC, 264 / 164, 100, 0);
    expect(landscape.widthMm).toBeCloseTo(264, 5);
    expect(landscape.heightMm).toBeCloseTo(164, 5);

    const portrait = boxDesignSizeMm(BOX_SPEC, 164 / 264, 100, 0);
    expect(portrait.widthMm).toBeCloseTo((164 * 164) / 264, 5);
    expect(portrait.heightMm).toBeCloseTo(164, 5);

    const at85 = boxDesignSizeMm(BOX_SPEC, 264 / 164, 85, 0);
    expect(at85.widthMm).toBeCloseTo(224.4, 5);
    expect(at85.heightMm).toBeCloseTo(139.4, 5);
  });

  it('la rotación se compensa: el estampado rotado sigue entrando en la tapa', () => {
    const surface = boxSurface(BOX_SPEC);
    for (const deg of [0, 30, 45, 90, 180, 270]) {
      const size = boxDesignSizeMm(BOX_SPEC, 2, 100, deg);
      const rad = (deg * Math.PI) / 180;
      const bboxW = size.widthMm * Math.abs(Math.cos(rad)) + size.heightMm * Math.abs(Math.sin(rad));
      const bboxH = size.widthMm * Math.abs(Math.sin(rad)) + size.heightMm * Math.abs(Math.cos(rad));
      expect(bboxW).toBeLessThanOrEqual(surface.widthMm + 1e-6);
      expect(bboxH).toBeLessThanOrEqual(surface.heightMm + 1e-6);
      expect(evaluateBoxOverflow(BOX_SPEC, { scalePct: 100, rotationDeg: deg, aspect: 2 }).status).toBe(
        'safe',
      );
    }
  });
});

describe('paleta y tinte del estampado', () => {
  it('paleta comercial del prototipo con su color Auto de estampado', () => {
    expect(BOX_PALETTE.map((p) => p.hex)).toEqual([
      '#171717',
      '#09090B',
      '#B5895A',
      '#27272A',
      '#E5E5E5',
    ]);
    expect(boxBodyColor({ color: null, tint: 'auto' })).toBe('#171717');
    expect(boxBodyColor({ color: '#b5895a', tint: 'auto' })).toBe('#B5895A');
    expect(boxColorName('#B5895A')).toBe('Kraft');
    expect(boxColorName('#123456')).toBe('Color Libre');
  });

  it('Auto usa el color del cartón; Dorado/Blanco/Original son canónicos', () => {
    expect(boxPrintColor('#171717', 'auto')).toBe('#EDE8DE');
    expect(boxPrintColor('#09090B', 'auto')).toBe('#EDE8DE');
    expect(boxPrintColor('#B5895A', 'auto')).toBe('#1C140D');
    expect(boxPrintColor('#171717', 'gold')).toBe('#E5C158');
    expect(boxPrintColor('#B5895A', 'white')).toBe('#FFFFFF');
    expect(boxPrintColor('#B5895A', 'original')).toBeNull();
  });

  it('normaliza tinte y color libre de forma tolerante', () => {
    expect(normalizeBoxTint('gold')).toBe('gold');
    expect(normalizeBoxTint('raro')).toBe('auto');
    expect(normalizeBoxConfig({ color: '#abcdef', tint: 'white' })).toEqual({
      color: '#ABCDEF',
      tint: 'white',
    });
    expect(normalizeBoxConfig(null)).toEqual({ color: null, tint: 'auto' });
  });
});

describe('ficha de la caja', () => {
  it('captura familia box con medidas, superficie y acabados propios', () => {
    const overflow = evaluateBoxOverflow(BOX_SPEC, {
      scalePct: 85,
      rotationDeg: 90,
      aspect: 2,
    });
    const snap = captureFichaSnapshot({
      state: {
        mateModel: BOX_MODEL_ID,
        extDiameter: null,
        intDiameter: null,
        bodyPreset: 'algarrobo',
        metalPreset: 'alpaca',
        bodyColor: null,
        virolaColor: null,
        design: { rotation: 90, scale: 85, mirror: true },
        box: { color: '#B5895A', tint: 'white' },
      },
      designAssetPresent: true,
      designAspect: 2,
      hasProject: true,
      overflow,
      brand: brand(),
      nowMs: 1_700_000_000_000,
    });

    expect(snap.family).toBe('box');
    expect(snap.thermo).toBeNull();
    expect(snap.box).toEqual({
      medidasEtiqueta: '260.0 × 160.0 × 118.0 mm',
      superficieEtiqueta: '264.0 × 164.0 mm',
      tapaEtiqueta: '264.0 × 164.0 × 36.0 mm',
      colorEtiqueta: 'Kraft',
      tinteEtiqueta: 'Blanco · #FFFFFF',
    });
    expect(snap.escalaEtiqueta).toBe('85%');
    expect(snap.rotacionEtiqueta).toBe('90°');
    expect(snap.margenEstado).toBe('safe');
    expect(snap.extDiameterMm).toBeNull();
    expect(snap.intDiameterMm).toBeNull();
    expect(snap.bandaMm).toBeNull();
    expect(snap.hash.startsWith('f1:')).toBe(true);
  });

  it('currentOverflowCheck usa la superficie de la tapa (no el anillo del mate)', () => {
    const check = currentOverflowCheck({
      hasDesignAsset: true,
      inkEnvelope: { inkMaxMm: 999, inkMinMm: 0 },
      inkScanDegraded: false,
      baseSideMm: 264,
      extDiameterMm: 123,
      intDiameterMm: 95,
      scalePct: 100,
      box: { spec: BOX_SPEC, rotationDeg: 0, aspect: 264 / 164 },
    });
    expect(check?.status).toBe('safe');
    expect(check?.overflowOuterMm).toBe(0);
    expect(check?.overflowInnerMm).toBe(0);
  });
});

describe('payload y visor del enlace — familia box', () => {
  it('publica la escala de caja como fracción y conserva el tinte', () => {
    const variant = buildPublishVariant({
      scale: 85,
      rotation: 90,
      mirror: true, // la caja no tiene espejo: se apaga
      family: 'box',
      boxSpec: BOX_SPEC,
      tintApplies: true,
    });
    expect(variant.scalePct).toBe(85);
    expect(variant.mirror).toBe(false);
    expect(variant.tintApplies).toBe(true);
    expect(scaleFractionFromPct(85, 'box', null, BOX_SPEC)).toBe(0.85);
    expect(scaleFractionFromPct(undefined, 'box', null, BOX_SPEC)).toBe(0.85);

    const payload = buildLinkPayload({
      linkId: 'abc123',
      nowMs: 1_700_000_000_000,
      expiresMs: 1_700_000_000_000 + 30 * 24 * 3600_000,
      workshop: { name: 'Taller', logoUrl: null, whatsapp: null, instagram: null },
      mateConfig: {
        model: BOX_MODEL_ID,
        extDiameter: 260,
        intDiameter: 160,
        metal: 'alpaca',
        virolaColor: null,
        topFaceColor: null,
        cupMaterial: 'algarrobo',
        cupColor: null,
        family: 'box',
        thermo: null,
        box: { color: '#B5895A', tint: 'white' },
      },
      variants: [variant],
      assetUrl: 'https://cdn.test/design.png',
    });
    expect(payload.mateConfig.family).toBe('box');
    expect(payload.mateConfig.box).toEqual({ color: '#B5895A', tint: 'white' });
    expect(payload.variants[0]!.scale).toBe(0.85);
    expect(payload.variants[0]!.mirror).toBe(false);
    expect(payload.variants[0]!.tintApplies).toBe(true);
  });

  it('el visor re-arbitra la caja con su spec y mantiene el modelo del catálogo', () => {
    const view = buildPublicView({
      schemaVersion: 2,
      linkId: 'abc123',
      createdAt: new Date(1_700_000_000_000).toISOString(),
      expiresAt: new Date(1_700_000_000_000 + 30 * 24 * 3600_000).toISOString(),
      workshop: { name: 'Taller', logoUrl: null, whatsapp: null, instagram: null },
      mateConfig: {
        model: BOX_MODEL_ID,
        extDiameter: 260,
        intDiameter: 160,
        metal: 'alpaca',
        virolaColor: null,
        topFaceColor: null,
        cupMaterial: 'algarrobo',
        cupColor: null,
        family: 'box',
        box: { color: '#B5895A', tint: 'white' },
      },
      variants: [
        {
          id: 'A',
          label: 'Diseño actual',
          assetUrl: 'https://cdn.test/design.png',
          scale: 0.85,
          rotation: 90,
          mirror: true,
          tintApplies: true,
          risk: null,
        },
      ],
    });
    expect(view.mate.family).toBe('box');
    expect(view.mate.modelId).toBe(BOX_MODEL_ID);
    expect(view.mate.box).toEqual({ color: '#B5895A', tint: 'white' });
    expect(view.variants[0]!.scalePct).toBe(85);
    expect(view.variants[0]!.rotationDeg).toBe(90);
    expect(view.variants[0]!.mirror).toBe(false);
    expect(view.variants[0]!.tintApplies).toBe(true);
  });
});
