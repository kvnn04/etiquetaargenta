/* ============================================================================
 * VASO TÉRMICO QUENCHER 40 OZ — geometría, paleta, ficha y links
 * ----------------------------------------------------------------------------
 * Variante thermo (`geometry: 'quencher'`) en la categoría vasos:
 *   · cuerpo cónico + cilindro alto, tapa acrílica, sorbete y manija lateral;
 *   · medidas del prototipo con 49.08 mm/unidad (≈241 mm × Ø 104 mm);
 *   · arco libre de 324° (±18° alrededor de la manija en +X);
 *   · escala 10–100 % con default 45 %;
 *   · grabado de acero descubierto (tinte claro, metalness alto).
 * ============================================================================ */

import { describe, expect, it } from 'vitest';
import {
  CATALOG,
  QUENCHER_MM_PER_UNIT,
  QUENCHER_MODEL_ID,
  THERMO_MODEL_ID,
  hasFixedFrontGeometry,
  isBottleGeometry,
  isMateThermoGeometry,
  isQuencherGeometry,
  resolveProduct,
  resolveThermoProduct,
  silhouetteOf,
} from '@/lib/catalog';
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
} from '@/three/thermo-builder';
import {
  QUENCHER_PALETTE,
  clampThermoRotation,
  normalizeThermoScaleFor,
  thermoAngleBounds,
  thermoBodyPbr,
  thermoColorName,
  thermoDefaultBodyColor,
  thermoDesignSizeMm,
  thermoEngravingPbr,
  thermoLaserBurn,
  thermoOverflowText,
  thermoPaletteFor,
  thermoSurface,
} from '@/lib/thermo';
import { normalizeState } from '@/lib/projects/persistence';
import { useEditorStore } from '@/lib/store/editor';
import { captureFichaSnapshot } from '@/lib/quote/snapshot';
import type { ResolvedBranding } from '@/lib/branding';
import { buildLinkPayload, type LinkMateConfigBlock } from '@/lib/links/payload';
import { buildPublicView } from '@/lib/links/view-shape';
import { thermoFramingMm } from '@/three/framing';

const product = resolveThermoProduct(QUENCHER_MODEL_ID);
const spec = product.thermo;
const S = QUENCHER_MM_PER_UNIT;

function positionCount(geometry: {
  getAttribute(name: string): { count: number } | undefined;
}): number {
  return geometry.getAttribute('position')?.count ?? 0;
}

function testBrand(): ResolvedBranding {
  return {
    title: 'Taller Quencher',
    initials: 'TQ',
    logoThumbUrl: null,
    logoAllowed: false,
    instagramHandle: 'taller.quencher',
    cta: { kind: 'whatsapp', href: 'https://wa.me/5491100000000' },
  };
}

describe('Quencher — catálogo y medidas del prototipo', () => {
  it('vive en vasos como variante thermo independiente', () => {
    expect(product.family).toBe('thermo');
    expect(product.category).toBe('vasos');
    expect(product.label).toBe('Vaso Térmico Quencher 40 oz');
    expect(product.description).toContain('manija');
    expect(spec.geometry).toBe('quencher');
    expect(isQuencherGeometry(spec.geometry)).toBe(true);
    expect(hasFixedFrontGeometry(spec.geometry)).toBe(false);
    expect(isBottleGeometry(spec.geometry)).toBe(false);
    expect(isMateThermoGeometry(spec.geometry)).toBe(false);
    expect(CATALOG.some((p) => p.id === QUENCHER_MODEL_ID)).toBe(true);
    // Los productos existentes siguen intactos.
    expect(CATALOG.some((p) => p.id === 'termo-media-manija-1l')).toBe(true);
    expect(CATALOG.some((p) => p.id === 'mate-acero-inoxidable')).toBe(true);
  });

  it('mide ≈241 mm de alto × Ø 104 mm (49.08 mm/unidad)', () => {
    expect(QUENCHER_MM_PER_UNIT).toBe(49.08);
    expect(spec.radiusMm).toBeCloseTo(52.0248, 4);
    expect(spec.neckRadiusMm).toBeCloseTo(51.534, 3);
    expect(spec.totalHeightMm).toBeCloseTo(240.9828, 3);
    expect(spec.bodyTopMm).toBeCloseTo(221.3508, 3);
    expect(spec.collarTopMm).toBeCloseTo(229.2036, 3);
    expect(spec.lidBottomMm).toBeCloseTo(228.222, 3);
    expect(spec.lidTopMm).toBeCloseTo(240.9828, 3);
    expect(spec.capacityLabel).toBe('1.2 L');
  });

  it('la zona de grabado es solo el cilindro superior', () => {
    expect(spec.engraveMinYMm).toBeCloseTo(95.4508, 3);
    expect(spec.engraveMaxYMm).toBeCloseTo(217.1888, 3);
    const surface = thermoSurface(spec);
    expect(surface.heightMm).toBeCloseTo(121.738, 3);
    expect(surface.centerYMm).toBeCloseTo(156.3198, 3);
    expect(spec.engraveRadiusMm).toBeCloseTo(52.1475, 4);
    // El perímetro útil es el 90 % del total: arco libre de 324°.
    const usableArcDeg = (surface.usableWidthMm / spec.engraveRadiusMm) * (180 / Math.PI);
    expect(usableArcDeg).toBeCloseTo(324, 4);
  });

  it('la manija ocupa +X y bloquea ±18°; el arco libre mira al dorso', () => {
    expect(spec.handleAngleRad).toBeCloseTo(Math.PI / 2, 9);
    expect((spec.handleBlockedArcRad * 180) / Math.PI).toBeCloseTo(36, 9);
    const bounds = thermoAngleBounds(spec, spec.defaultScalePct, 1);
    expect(bounds.centerDeg).toBeCloseTo(270, 5);
    // Con 45 % de escala el centro puede recorrer 136.9°..403.1°.
    expect(bounds.minDeg).toBeCloseTo(136.9, 1);
    expect(bounds.maxDeg).toBeCloseTo(403.1, 1);
    // Un ángulo viejo sobre la manija (90°) cae al borde del arco libre.
    const clamped = clampThermoRotation(spec, 90, spec.defaultScalePct, 1);
    expect(clamped).toBeGreaterThanOrEqual(bounds.minDeg - 1e-6);
    expect(clamped).toBeLessThanOrEqual(bounds.maxDeg + 1e-6);
  });

  it('escala 10–100 con default 45 %', () => {
    expect(spec.defaultScalePct).toBe(45);
    expect(spec.minScalePct).toBe(10);
    expect(spec.maxScalePct).toBe(100);
    expect(normalizeThermoScaleFor(spec, undefined)).toBe(45);
    expect(normalizeThermoScaleFor(spec, 5)).toBe(10);
    expect(normalizeThermoScaleFor(spec, 150)).toBe(100);
    expect(normalizeThermoScaleFor(spec, 45.3)).toBe(45.5);
  });

  it('el 100 % sigue entrando en el arco libre', () => {
    const surface = thermoSurface(spec);
    const size = thermoDesignSizeMm(spec, 1, 100);
    expect(size.widthMm).toBeLessThanOrEqual(surface.usableWidthMm * 0.96 + 1e-9);
    const bounds = thermoAngleBounds(spec, 100, 1);
    expect(bounds.minDeg).toBeLessThan(bounds.centerDeg);
    expect(bounds.maxDeg).toBeGreaterThan(bounds.centerDeg);
  });

  it('el aviso de desborde habla de "el vaso"', () => {
    const text = thermoOverflowText(
      {
        status: 'overflow',
        overflowOuter: true,
        overflowInner: false,
        overflowOuterMm: 2,
        overflowInnerMm: 0,
      },
      spec,
    );
    expect(text).toContain('el vaso');
  });

  it('la silueta de la card incluye manija y sorbete', () => {
    const sil = silhouetteOf(product);
    expect(sil.path.startsWith('M ')).toBe(true);
    expect(sil.path).not.toContain('NaN');
    expect(sil.viewBox).toBe('0 0 64 80');
  });

  it('el encuadre reserva aire para la manija y el sorbete', () => {
    const framing = thermoFramingMm(spec);
    expect(framing.maxRadiusMm).toBeCloseTo(1.985 * S, 3);
    expect(framing.centerYMm).toBeCloseTo(
      ((2.445 + 0.55 + 0.775 * Math.cos(0.075) + 2.465) * S) / 2,
      3,
    );
    expect(framing.sphereRadiusMm).toBeGreaterThan(spec.totalHeightMm / 2);
  });
});

describe('Quencher — paleta y materiales', () => {
  it('usa la paleta propia del prototipo y el Negro Mate como default', () => {
    expect(thermoPaletteFor(spec)).toBe(QUENCHER_PALETTE);
    expect(QUENCHER_PALETTE).toHaveLength(8);
    expect(thermoDefaultBodyColor(spec)).toBe('#18191C');
    expect(thermoPaletteFor(resolveThermoProduct(THERMO_MODEL_ID).thermo)).not.toBe(
      QUENCHER_PALETTE,
    );
  });

  it('el cuerpo pintado es powder-coat y el grabado deja acero descubierto', () => {
    const painted = thermoBodyPbr('matte', null, spec);
    expect(painted.color).toBe('#18191C');
    expect(painted.metalness).toBeLessThan(0.3);
    expect(painted.roughness).toBeGreaterThan(0.6);
    expect(thermoColorName('#E7B8BE', spec)).toBe('Rosa Cuarzo');
    expect(thermoColorName('#123456', spec)).toBe('Color Libre');

    const burn = thermoLaserBurn('#18191C', spec);
    expect(burn.color).toBe('#D8DDE4');
    expect(burn.opacity).toBe(1);
    const pbr = thermoEngravingPbr(spec);
    expect(pbr.metalness).toBeCloseTo(0.92, 2);
    expect(pbr.roughness).toBeCloseTo(0.2, 2);
    // El resto de los productos conserva el quemado fino.
    expect(thermoEngravingPbr(resolveThermoProduct(THERMO_MODEL_ID).thermo).metalness).toBeCloseTo(
      0.72,
      2,
    );
  });
});

describe('Quencher — geometría procedural', () => {
  it('el cuerpo pinta base cónica, escalón y cilindro hasta el aro', () => {
    const body = buildThermoBodyGeometry(spec);
    body.computeBoundingBox();
    expect(body.boundingBox!.max.x).toBeCloseTo(spec.radiusMm, 2);
    expect(body.boundingBox!.min.y).toBeCloseTo(spec.baseBottomMm, 2);
    expect(body.boundingBox!.max.y).toBeCloseTo(spec.bodyTopMm + 0.01 * S, 2);
  });

  it('el aro de acero corona el cilindro y la tapa acrílica llega al total', () => {
    const rim = buildThermoCollarGeometry(spec);
    rim.computeBoundingBox();
    expect(rim.boundingBox!.min.y).toBeCloseTo(spec.bodyTopMm - 0.02 * S, 2);
    expect(rim.boundingBox!.max.y).toBeCloseTo(spec.collarTopMm, 2);
    expect(rim.boundingBox!.max.x).toBeCloseTo(1.064 * S, 2);

    const lid = buildThermoLidGeometry(spec);
    lid.computeBoundingBox();
    expect(lid.boundingBox!.min.y).toBeCloseTo(spec.lidBottomMm, 2);
    expect(lid.boundingBox!.max.y).toBeCloseTo(spec.lidTopMm, 2);
    expect(lid.boundingBox!.max.x).toBeCloseTo(0.99 * 1.06 * S, 2);

    const ring = buildThermoLidRingGeometry(spec);
    ring.computeBoundingBox();
    expect(ring.boundingBox!.max.y).toBeCloseTo(spec.lidTopMm + 0.025 * S, 2);
  });

  it('el disco de acero cierra la base y el aro pintado apoya en Y=0', () => {
    const disc = buildThermoBaseDiscGeometry(spec);
    disc.computeBoundingBox();
    expect(disc.boundingBox!.max.x).toBeCloseTo(0.71 * S, 2);
    expect(disc.boundingBox!.max.y).toBeCloseTo(0, 5);
    expect(disc.boundingBox!.min.y).toBeCloseTo(0, 5);

    const bottomRim = buildThermoBottomRimGeometry(spec);
    bottomRim.computeBoundingBox();
    expect(bottomRim.boundingBox!.min.y).toBeCloseTo(0, 3);
    expect(bottomRim.boundingBox!.max.y).toBeCloseTo(0.07 * S, 2);
  });

  it('la manija sale del cuerpo hacia +Z y el sorbete supera la tapa', () => {
    const handle = buildThermoHandleGeometry(spec);
    handle.computeBoundingBox();
    // El builder orienta la manija sobre +Z; el grupo la gira a +X.
    expect(handle.boundingBox!.max.z).toBeCloseTo(1.985 * S, 2);
    expect(handle.boundingBox!.min.z).toBeLessThan(spec.radiusMm);

    const straw = buildThermoStrawGeometry(spec);
    straw.computeBoundingBox();
    const strawTop = spec.lidTopMm + (0.55 + 0.775) * S;
    expect(straw.boundingBox!.max.y).toBeGreaterThan(strawTop - 1);
    expect(straw.boundingBox!.max.y).toBeLessThan(strawTop + 1);
    expect(straw.boundingBox!.max.y).toBeCloseTo(spec.visualTopMm!, 0);

    const spinner = buildThermoSpinnerGeometry(spec);
    spinner.computeBoundingBox();
    expect(spinner.boundingBox!.min.y).toBeLessThan(spec.lidTopMm);
    expect(spinner.boundingBox!.max.y).toBeGreaterThan(spec.lidTopMm);
  });

  it('el grabado es un cilindro recto sobre el cuerpo superior', () => {
    const surface = thermoSurface(spec);
    const engrave = buildThermoEngravingGeometry(spec);
    engrave.computeBoundingBox();
    expect(engrave.boundingBox!.max.x).toBeCloseTo(spec.engraveRadiusMm, 2);
    expect(engrave.boundingBox!.max.y).toBeCloseTo(surface.heightMm / 2, 2);
    expect(engrave.boundingBox!.min.y).toBeCloseTo(-surface.heightMm / 2, 2);
    expect(surface.centerYMm + engrave.boundingBox!.max.y).toBeCloseTo(
      spec.engraveMaxYMm,
      2,
    );
    expect(surface.centerYMm + engrave.boundingBox!.min.y).toBeCloseTo(
      spec.engraveMinYMm,
      2,
    );
  });

  it('no reusa piezas de otros productos', () => {
    for (const build of [
      buildThermoBaseGeometry,
      buildThermoRimGeometry,
      buildThermoGrooveGeometry,
      buildThermoSeamGeometry,
    ]) {
      expect(positionCount(build(spec))).toBe(0);
    }
    // La tapa y el interior del mate no existen acá: la tapa es acrílica.
    expect(positionCount(buildThermoLidGeometry(spec))).toBeGreaterThan(0);
    expect(positionCount(buildThermoInnerGeometry(spec))).toBeGreaterThan(0);
  });
});

describe('Quencher — persistencia y estado del editor', () => {
  it('sin escala persistida arranca en 45 %', () => {
    expect(normalizeState({ mateModel: QUENCHER_MODEL_ID }).design.scale).toBe(45);
    expect(
      normalizeState({ mateModel: QUENCHER_MODEL_ID, design: { rotation: 30 } }).design.scale,
    ).toBe(45);
  });

  it('clampea al rango del vaso y conserva el paso 0.5 %', () => {
    expect(normalizeState({ mateModel: QUENCHER_MODEL_ID, design: { scale: 5 } }).design.scale).toBe(
      10,
    );
    expect(
      normalizeState({ mateModel: QUENCHER_MODEL_ID, design: { scale: 150 } }).design.scale,
    ).toBe(100);
    expect(
      normalizeState({ mateModel: QUENCHER_MODEL_ID, design: { scale: 45.3 } }).design.scale,
    ).toBe(45.5);
  });

  it('cambiar termo ⇄ vaso parte del default de cada producto', () => {
    const before = useEditorStore.getState();
    try {
      useEditorStore.getState().setMateModel(THERMO_MODEL_ID);
      expect(useEditorStore.getState().design.scale).toBe(45);
      useEditorStore.getState().setDesignScale(70);
      expect(useEditorStore.getState().design.scale).toBe(70);

      useEditorStore.getState().setMateModel(QUENCHER_MODEL_ID);
      expect(useEditorStore.getState().design.scale).toBe(45);
      useEditorStore.getState().setDesignScale(5);
      expect(useEditorStore.getState().design.scale).toBe(10);

      useEditorStore.getState().setMateModel(THERMO_MODEL_ID);
      expect(useEditorStore.getState().design.scale).toBe(45);
    } finally {
      useEditorStore.getState().restoreState(before, before.projectId);
    }
  });

  it('resolveProduct conoce el id y el fallback sigue siendo el mate', () => {
    expect(resolveProduct(QUENCHER_MODEL_ID).id).toBe(QUENCHER_MODEL_ID);
    expect(resolveProduct('vaso-quencher-2').family).toBe('mate');
  });
});

describe('Quencher — ficha y enlace', () => {
  it('la ficha imprime capacidad, alto, diámetro y la posición clampeada', () => {
    const snap = captureFichaSnapshot({
      state: {
        mateModel: QUENCHER_MODEL_ID,
        extDiameter: null,
        intDiameter: null,
        bodyPreset: null,
        metalPreset: null,
        bodyColor: '#18191C',
        virolaColor: null,
        design: { rotation: 90, scale: 45, mirror: false },
        thermo: { offsetYPct: 0, invert: false, finish: 'matte' },
      },
      designAssetPresent: true,
      designAspect: 1,
      hasProject: false,
      overflow: null,
      brand: testBrand(),
      nowMs: Date.UTC(2026, 10, 5, 18, 0, 0),
    });
    expect(snap.family).toBe('thermo');
    expect(snap.modeloEtiqueta).toBe('Vaso Térmico Quencher 40 oz');
    expect(snap.thermo?.capacidadTitulo).toBe('Capacidad');
    expect(snap.thermo?.capacidadEtiqueta).toBe('1.2 L');
    expect(snap.thermo?.altoEtiqueta).toBe('241.0 mm');
    expect(snap.thermo?.diametroEtiqueta).toBe('104.0 mm');
    expect(snap.escalaEtiqueta).toBe('45%');
    const angle = Number.parseFloat((snap.thermo?.posicionEtiqueta ?? '').split(' · ')[0] ?? '');
    expect(Number.isFinite(angle)).toBe(true);
    expect(angle).toBeGreaterThanOrEqual(136);
    expect(angle).toBeLessThanOrEqual(403.5);
  });

  it('el payload del link conserva el modelo y su escala 45 %', () => {
    const mateConfig: LinkMateConfigBlock = {
      model: QUENCHER_MODEL_ID,
      extDiameter: spec.radiusMm * 2,
      intDiameter: spec.radiusMm * 2,
      metal: 'alpaca',
      virolaColor: null,
      topFaceColor: null,
      cupMaterial: 'algarrobo',
      cupColor: '#18191C',
      family: 'thermo',
      thermo: { offsetYPct: 0, invert: false, finish: 'matte' },
    };
    const payload = buildLinkPayload({
      linkId: 'quencher1',
      nowMs: Date.UTC(2026, 0, 1),
      expiresMs: Date.UTC(2026, 0, 31),
      workshop: {
        name: 'Taller Quencher',
        logoUrl: null,
        whatsapp: '5491100000000',
        instagram: null,
      },
      mateConfig,
      variants: [
        {
          id: 'A',
          label: 'Diseño actual',
          scalePct: 45,
          rotationDeg: 0,
          mirror: false,
        },
      ],
      assetUrl: 'https://cdn.example.com/link-assets/quencher1/design.png',
    });
    expect(payload.mateConfig.family).toBe('thermo');
    expect(payload.variants[0]!.scale).toBeCloseTo(0.45, 3);

    const view = buildPublicView(payload);
    expect(view.mate.modelId).toBe(QUENCHER_MODEL_ID);
    expect(view.mate.family).toBe('thermo');
    expect(view.variants[0]!.scalePct).toBe(45);
  });
});
