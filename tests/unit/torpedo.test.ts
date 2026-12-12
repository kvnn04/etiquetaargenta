import { describe, expect, it } from 'vitest';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import {
  TORPEDO_FIXED,
  TORPEDO_MM_PER_UNIT,
  getProduct,
  isTorpedoCrossBaseProduct,
  isTorpedoMetalBaseProduct,
  isTorpedoProduct,
} from '@/lib/catalog';
import {
  DEFAULT_TORPEDO_BAND_DESIGN,
  DEFAULT_TORPEDO_BODY_DESIGN,
  normalizeTorpedoBandDesign,
  normalizeTorpedoBodyDesign,
  TORPEDO_BODY_TEXTURE_H,
  TORPEDO_BODY_TEXTURE_W,
  torpedoLeatherInkColor,
  torpedoOverflowBannerText,
} from '@/lib/torpedo-design';
import {
  evaluateTorpedoBandOverflow,
  TORPEDO_BAND_AO_INTENSITY,
  TORPEDO_BAND_CANVAS_H,
  TORPEDO_BAND_CANVAS_W,
  TORPEDO_BAND_HEIGHT_BLUR_PX,
  TORPEDO_BAND_RELIEF_DEPTH_MM,
  TORPEDO_BAND_RELIEF_H,
  TORPEDO_BAND_RELIEF_W,
  TORPEDO_BAND_ROUGHNESS_SURFACE,
  torpedoBandHeightFromStrip,
  torpedoBandNormalFromHeight,
  torpedoBandReliefFromHeight,
} from '@/lib/torpedo-band-engraving';
import { currentOverflowCheck } from '@/lib/quote/snapshot';
import {
  TORPEDO_BAND_UNIT,
  TORPEDO_UNIT,
  torpedoBodyRadiusAtY,
  torpedoDimensions,
  torpedoMaxRadiusMm,
} from '@/lib/torpedo-geometry';
import {
  buildTorpedoBandEngravingGeometry,
  buildTorpedoBasePlateGeometry,
  buildTorpedoBaseRegatonsGeometry,
  buildTorpedoBaseTrimGeometry,
  buildTorpedoGeometries,
  torpedoBaseMetalMetrics,
  torpedoCrossBaseMetrics,
  torpedoDimensions as torpedoBuilderDimensions,
} from '@/three/torpedo-builder';
import { productFramingMm } from '@/three/framing';

/* =====================================================================
 * Mate Torpedo — cotas FIJAS del prototipo `Mate_torpedo.html`:
 * Ø90 exterior, Ø64 de boca, banda metálica cónica (brida 0.635 u →
 * boca 1.21 u) y 98.75 mm de alto. Los sliders globales no participan.
 * El grabado principal se proyecta sobre la pared exterior de la banda;
 * el cuero termina en el hombro, debajo de la brida.
 * ===================================================================== */

const torpedo = getProduct('torpedo')!;
const torpedoBase = getProduct('torpedo-base-metalica')!;
const torpedoCrossBase = getProduct('torpedo-base-metalica-sin-redonditos')!;

function expectFiniteGeometry(geometry: {
  getAttribute(name: string): { count: number } | undefined;
}) {
  const position = geometry.getAttribute('position');
  expect(position).toBeDefined();
  expect(position!.count).toBeGreaterThan(0);
}

/** El aro central da la vuelta completa y deja hueco el nudo de cuero. */
function expectHubBandCoverage(
  geometry: ReturnType<typeof buildTorpedoBaseTrimGeometry>,
  metrics: { trimTopY: number; trimThicknessMm: number },
  hubRadiusMm: number,
): void {
  const material = new MeshBasicMaterial({ side: 2 });
  const mesh = new Mesh(geometry, material);
  const covered = (x: number, z: number): boolean => {
    const ray = new Raycaster(
      new Vector3(x, metrics.trimTopY + 1, z),
      new Vector3(0, -1, 0),
    );
    return ray.intersectObject(mesh).length > 0;
  };

  const ringRadius = hubRadiusMm + metrics.trimThicknessMm * 0.5;
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    expect(
      covered(Math.cos(angle) * ringRadius, Math.sin(angle) * ringRadius),
    ).toBe(true);
  }
  expect(covered(0, 0)).toBe(false);
  material.dispose();
}

describe('Torpedo — contrato fijo del catálogo', () => {
  it('declara las medidas del prototipo y no depende de D_ext/D_int', () => {
    expect(isTorpedoProduct(torpedo)).toBe(true);
    expect(torpedo.fixed).toBeDefined();
    expect(TORPEDO_FIXED.extDiameterMm).toBe(90);
    expect(TORPEDO_FIXED.intDiameterMm).toBe(64);
    expect(TORPEDO_FIXED.totalHeightMm).toBeCloseTo(98.754, 2);
    expect(TORPEDO_FIXED.engravingInnerDiameterMm).toBeCloseTo(71.77, 1);
    expect(TORPEDO_FIXED.engravingOuterDiameterMm).toBeCloseTo(89.86, 1);
    expect(TORPEDO_MM_PER_UNIT).toBeCloseTo(36.1736, 3);
  });

  it('las dimensiones del builder salen del contrato fijo', () => {
    const dims = torpedoDimensions(torpedo);
    expect(dims).toEqual(torpedoBuilderDimensions(torpedo));
    expect(dims.topY).toBeCloseTo(TORPEDO_FIXED.totalHeightMm, 6);
    expect(dims.rOut).toBe(45);
    expect(dims.rIn).toBe(32);
    expect(dims.bandEngravingTopR).toBeCloseTo(
      TORPEDO_BAND_UNIT.engravingTopR * TORPEDO_MM_PER_UNIT,
      6,
    );
    expect(dims.bandEngravingBaseR).toBeCloseTo(
      TORPEDO_BAND_UNIT.engravingBaseR * TORPEDO_MM_PER_UNIT,
      6,
    );
    expect(dims.bandEngravingTopR).toBeCloseTo(35.88, 1);
    expect(dims.bandEngravingBaseR).toBeCloseTo(44.93, 1);
    expect(dims.bandBaseY).toBeCloseTo(
      (TORPEDO_BAND_UNIT.baseY - TORPEDO_UNIT.baseBottom) * TORPEDO_MM_PER_UNIT,
      6,
    );
    expect(dims.bandEngravingTopY).toBeCloseTo(
      (TORPEDO_BAND_UNIT.engravingTopY - TORPEDO_UNIT.baseBottom) * TORPEDO_MM_PER_UNIT,
      6,
    );
    expect(dims.bandEngravingSlantMm).toBeGreaterThan(dims.bandEngravingTopY - dims.bandEngravingBaseY);
    expect(dims.bandEngravingCircumferenceMm).toBeGreaterThan(250);
  });

  it('perfil de cuero: polo en el piso, panza máxima y hombro bajo la brida', () => {
    const dims = torpedoDimensions(torpedo);
    expect(torpedoBodyRadiusAtY(dims, dims.bodyBottomY)).toBe(0);
    expect(torpedoBodyRadiusAtY(dims, dims.bodyTopY)).toBeCloseTo(
      TORPEDO_UNIT.shoulderRadius * dims.scale,
      4,
    );
    /* El cuero termina en el hombro, apenas solapado bajo la brida metálica. */
    expect(dims.bodyTopY).toBeGreaterThan(dims.bandBaseY);
    expect(dims.bodyTopY).toBeLessThan(dims.bandFlangeTopY);
    expect(torpedoMaxRadiusMm(dims)).toBeCloseTo(
      TORPEDO_UNIT.bellyRadius * dims.scale,
      4,
    );
  });

  it('el encuadre usa el radio real y el alto fijo, no los sliders', () => {
    const chico = productFramingMm(torpedo, 50, 70);
    const grande = productFramingMm(torpedo, 150, 180);
    expect(chico).toEqual(grande);
    expect(chico.maxRadiusMm).toBeCloseTo(
      TORPEDO_UNIT.bellyRadius * TORPEDO_MM_PER_UNIT,
      3,
    );
    expect(chico.heightTopMm).toBeCloseTo(TORPEDO_FIXED.totalHeightMm, 6);
  });
});

describe('Torpedo — mallas del prototipo', () => {
  it('cuerpo: cierra en el polo y termina en el hombro, bajo la brida', () => {
    const dims = torpedoDimensions(torpedo);
    const geometry = buildTorpedoGeometries(torpedo).body;
    expectFiniteGeometry(geometry);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    expect(box.min.y).toBeCloseTo(dims.bodyBottomY, 3);
    expect(box.max.y).toBeCloseTo(dims.bodyTopY, 3);
    expect(box.max.x).toBeCloseTo(TORPEDO_UNIT.bellyRadius * dims.scale, 2);
  });

  it('banda: perfil metálico de la brida a la boca, con la boca Ø64', () => {
    const dims = torpedoDimensions(torpedo);
    const geometry = buildTorpedoGeometries(torpedo).band;
    expectFiniteGeometry(geometry);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    expect(box.min.y).toBeCloseTo(dims.bandBaseY, 3);
    expect(box.max.y).toBeCloseTo(dims.topY, 3);
    expect(box.max.x).toBeCloseTo(1.248 * dims.scale, 3);
    /* El perfil del torno baja hasta la boca interior de Ø64. */
    const points = geometry.parameters.points as Array<{ x: number }>;
    expect(Math.min(...points.map((p) => p.x))).toBeCloseTo(
      TORPEDO_BAND_UNIT.innerMouthR * dims.scale,
      6,
    );
  });

  it('cono de grabado: pared exterior abierta entre la brida y el labio', () => {
    const dims = torpedoDimensions(torpedo);
    const geometry = buildTorpedoBandEngravingGeometry(dims);
    expectFiniteGeometry(geometry);
    expect(geometry.parameters.openEnded).toBe(true);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    expect(box.min.y).toBeCloseTo(dims.bandEngravingBaseY, 3);
    expect(box.max.y).toBeCloseTo(dims.bandEngravingTopY, 3);
    expect(box.max.x).toBeCloseTo(dims.bandEngravingBaseR, 3);
    expect(geometry.parameters.radiusTop).toBeCloseTo(dims.bandEngravingTopR, 6);
  });

  it('base en cruz apoyada en el piso, con disco y costuras', () => {
    const dims = torpedoDimensions(torpedo);
    const set = buildTorpedoGeometries(torpedo);
    expectFiniteGeometry(set.base);
    expectFiniteGeometry(set.hub);
    expectFiniteGeometry(set.stitches);

    set.base.computeBoundingBox();
    expect(set.base.boundingBox!.min.y).toBeGreaterThanOrEqual(-1e-9);
    /* El bisel de la extrusión sobresale <1 mm sobre el contacto teórico. */
    expect(set.base.boundingBox!.max.y).toBeGreaterThanOrEqual(dims.baseTopContactY);
    expect(set.base.boundingBox!.max.y).toBeLessThan(dims.baseTopContactY + 1);
  });
});

describe('Torpedo base metálica — cotas del prototipo', () => {
  const dims = torpedoDimensions(torpedoBase);
  const metrics = torpedoBaseMetalMetrics(dims);
  const s = dims.scale;

  it('respeta las alturas relativas a yBottom pedidas', () => {
    expect(metrics.yBottomMm).toBe(0);
    expect(metrics.footGroupY).toBeCloseTo(-0.004 * s, 6);
    expect(metrics.trimHeightMm).toBeCloseTo(0.105 * s, 6);
    expect(metrics.trimBottomY).toBeCloseTo(-0.004 * s, 6);
    expect(metrics.trimCenterY).toBeCloseTo((0.105 / 2 - 0.004) * s, 6);
    expect(metrics.trimTopY).toBeCloseTo((0.105 - 0.004) * s, 6);
    expect(metrics.collarHeightMm).toBeCloseTo(0.068 * s, 6);
    expect(metrics.collarRadiusMm).toBeCloseTo(0.072 * s, 6);
    expect(metrics.collarBottomY).toBeCloseTo((-0.004 - 0.068) * s, 6);
    expect(metrics.ringYs[0]).toBeCloseTo((-0.004 - 0.016) * s, 6);
    expect(metrics.ringYs[1]).toBeCloseTo((-0.004 - 0.048) * s, 6);
    expect(metrics.ballRadiusMm).toBeCloseTo(0.092 * s, 6);
    expect(metrics.ballBottomY).toBeCloseTo(
      (-0.004 - 0.068 - 0.092 * 1.62) * s,
      6,
    );
    expect(metrics.productLiftMm).toBeCloseTo(-metrics.ballBottomY, 6);
  });

  it('el fleje mide 0.105 u de alto y deja abiertos los huecos entre patas', () => {
    const geometry = buildTorpedoBaseTrimGeometry(dims);
    expectFiniteGeometry(geometry);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    expect(box.min.y).toBeCloseTo(metrics.trimBottomY, 2);
    expect(box.max.y).toBeCloseTo(metrics.trimTopY, 2);

    const position = geometry.getAttribute('position') as unknown as {
      count: number;
      getX(index: number): number;
      getZ(index: number): number;
    };
    let minRadial = Infinity;
    let maxRadial = 0;
    for (let i = 0; i < position.count; i++) {
      const r = Math.hypot(position.getX(i), position.getZ(i));
      if (r < minRadial) minRadial = r;
      if (r > maxRadial) maxRadial = r;
    }
    /* La U abraza cada pata y deja libre el hueco central; el canto exterior
     * sobresale apenas por fuera de la pata de cuero. */
    expect(minRadial).toBeGreaterThan(metrics.legHalfThicknessMm);
    expect(maxRadial).toBeGreaterThan(metrics.legRadiusMm + metrics.trimThicknessMm);
    expect(maxRadial).toBeLessThan(
      metrics.legRadiusMm + metrics.trimThicknessMm + 1,
    );

    const material = new MeshBasicMaterial({ side: 2 });
    const mesh = new Mesh(geometry, material);
    const covered = (x: number, z: number): boolean => {
      const ray = new Raycaster(
        new Vector3(x, metrics.trimTopY + 1, z),
        new Vector3(0, -1, 0),
      );
      return ray.intersectObject(mesh).length > 0;
    };

    for (let i = 0; i < 4; i++) {
      const angle = Math.PI / 4 + i * (Math.PI / 2);
      const r = metrics.legRadiusMm + metrics.trimThicknessMm * 0.5;
      expect(covered(Math.cos(angle) * r, Math.sin(angle) * r)).toBe(true);
    }

    /* Los huecos entre los cuatro brazos quedan completamente abiertos. */
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      for (const factor of [0.35, 0.6, 0.85]) {
        const r = factor * metrics.legRadiusMm;
        expect(covered(Math.cos(angle) * r, Math.sin(angle) * r)).toBe(false);
      }
    }

    geometry.dispose();
    material.dispose();
  });

  it('el fleje envuelve el nudo central en ambas variantes metálicas', () => {
    for (const product of [torpedoBase, torpedoCrossBase]) {
      const d = torpedoDimensions(product);
      const m = torpedoBaseMetalMetrics(d);
      const trim = buildTorpedoBaseTrimGeometry(d);
      expectFiniteGeometry(trim);
      expectHubBandCoverage(trim, m, d.hubRadius);
      trim.dispose();
    }
  });

  it('la tapa inferior cierra la cruz por debajo del cuero', () => {
    const geometry = buildTorpedoBasePlateGeometry(dims);
    expectFiniteGeometry(geometry);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    expect(box.min.y).toBeCloseTo(metrics.plateBottomY, 2);
    expect(box.max.y).toBeCloseTo(metrics.plateTopY, 2);

    const material = new MeshBasicMaterial({ side: 2 });
    const mesh = new Mesh(geometry, material);
    const ray = new Raycaster(
      new Vector3(0, metrics.plateTopY + 1, 0),
      new Vector3(0, -1, 0),
    );
    expect(ray.intersectObject(mesh).length).toBeGreaterThan(0);
    geometry.dispose();
    material.dispose();
  });

  it('los regatones cuelgan de la base y la bolita más baja apoya en Y=0 al elevar', () => {
    const geometry = buildTorpedoBaseRegatonsGeometry(dims);
    expectFiniteGeometry(geometry);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    expect(box.min.y).toBeCloseTo(metrics.ballBottomY, 2);
    expect(box.max.y).toBeCloseTo(metrics.footGroupY, 2);

    const position = geometry.getAttribute('position') as unknown as {
      count: number;
      getX(index: number): number;
      getZ(index: number): number;
    };
    let maxRadial = 0;
    for (let i = 0; i < position.count; i++) {
      maxRadial = Math.max(maxRadial, Math.hypot(position.getX(i), position.getZ(i)));
    }
    expect(maxRadial).toBeCloseTo(metrics.footOuterRadiusMm, 1);

    geometry.translate(0, metrics.productLiftMm, 0);
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.min.y).toBeCloseTo(0, 3);
  });

  it('la variante conserva las 7 mallas originales y suma sólo la base metálica', () => {
    const original = buildTorpedoGeometries(torpedo);
    const variant = buildTorpedoGeometries(torpedoBase);
    expect(Object.keys(variant).sort()).toEqual(Object.keys(original).sort());
    expect(torpedoBaseMetalMetrics(variant.dims).productLiftMm).toBeGreaterThan(0);
    expect(original.dims.topY).toBe(variant.dims.topY);
    expect(original.dims.scale).toBe(variant.dims.scale);
    /* El original no lleva base metálica; el predicado no lo confunde. */
    expect(isTorpedoMetalBaseProduct(torpedo)).toBe(false);
    expect(isTorpedoMetalBaseProduct(torpedoBase)).toBe(true);
  });
});

describe('Torpedo base metálica en cruz — sin redonditos', () => {
  const dims = torpedoDimensions(torpedoCrossBase);
  const metrics = torpedoCrossBaseMetrics(dims);

  it('es independiente y conserva las medidas fijas del Torpedo', () => {
    expect(isTorpedoProduct(torpedoCrossBase)).toBe(true);
    expect(isTorpedoMetalBaseProduct(torpedoCrossBase)).toBe(false);
    expect(isTorpedoCrossBaseProduct(torpedoCrossBase)).toBe(true);
    expect(isTorpedoCrossBaseProduct(torpedoBase)).toBe(false);
    expect(torpedoCrossBase.fixed).toEqual(torpedo.fixed);
    expect(dims).toEqual(torpedoDimensions(torpedo));
  });

  it('apoya la cara inferior de la tapa metálica en Y=0, no la bolita', () => {
    const withFeet = torpedoBaseMetalMetrics(dims);
    expect(metrics.productLiftMm).toBeCloseTo(-metrics.plateBottomY, 6);
    expect(metrics.productLiftMm).toBeGreaterThan(0);
    /* Sin regatones la elevación es menor que la de la variante con bolitas. */
    expect(metrics.productLiftMm).toBeLessThan(withFeet.productLiftMm);

    const plate = buildTorpedoBasePlateGeometry(dims);
    plate.translate(0, metrics.productLiftMm, 0);
    plate.computeBoundingBox();
    expect(plate.boundingBox!.min.y).toBeCloseTo(0, 3);
    plate.dispose();
  });

  it('mantiene el fleje en U y la tapa en cruz como únicas piezas extra', () => {
    const trim = buildTorpedoBaseTrimGeometry(dims);
    const plate = buildTorpedoBasePlateGeometry(dims);
    expectFiniteGeometry(trim);
    expectFiniteGeometry(plate);
    trim.computeBoundingBox();
    plate.computeBoundingBox();
    expect(trim.boundingBox!.min.y).toBeCloseTo(metrics.trimBottomY, 2);
    expect(trim.boundingBox!.max.y).toBeCloseTo(metrics.trimTopY, 2);
    expect(plate.boundingBox!.min.y).toBeCloseTo(metrics.plateBottomY, 2);
    expect(plate.boundingBox!.max.y).toBeCloseTo(metrics.plateTopY, 2);
    trim.dispose();
    plate.dispose();
  });
});

describe('Torpedo — diseño del cuerpo de cuero', () => {
  it('defaults del prototipo: cuerpo envolvente', () => {
    expect(DEFAULT_TORPEDO_BODY_DESIGN).toEqual({
      mode: 'wrap360',
      blendPct: 0,
      offsetXDeg: 0,
      offsetYPct: 0,
      scalePct: 100,
      rotationDeg: 0,
      mirror: false,
      depth: 0.026,
      finish: 'bajorrelieve',
    });
  });

  it('normaliza los límites del cuerpo sin lanzar', () => {
    const body = normalizeTorpedoBodyDesign({
      mode: 'mosaico',
      blendPct: 99,
      offsetXDeg: -999,
      offsetYPct: 999,
      scalePct: 175,
      rotationDeg: 45.7,
      mirror: true,
      depth: 0.031,
      finish: 'claro',
    });
    expect(body).toEqual({
      mode: 'mosaico',
      blendPct: 35,
      offsetXDeg: -180,
      offsetYPct: 60,
      scalePct: 175,
      rotationDeg: 46,
      mirror: true,
      depth: 0.032,
      finish: 'claro',
    });
    expect(normalizeTorpedoBodyDesign('roto')).toEqual(DEFAULT_TORPEDO_BODY_DESIGN);
  });

  it('banda: la polaridad por defecto es bajo relieve y solo acepta booleanos', () => {
    expect(DEFAULT_TORPEDO_BAND_DESIGN).toEqual({ invert: false });
    expect(normalizeTorpedoBandDesign(undefined)).toEqual({ invert: false });
    expect(normalizeTorpedoBandDesign('roto')).toEqual({ invert: false });
    expect(normalizeTorpedoBandDesign({ invert: 'sí' })).toEqual({ invert: false });
    expect(normalizeTorpedoBandDesign({ invert: true })).toEqual({ invert: true });
  });

  it('el mapa del cuerpo tiene el tamaño propio del prototipo', () => {
    expect([TORPEDO_BODY_TEXTURE_W, TORPEDO_BODY_TEXTURE_H]).toEqual([4096, 2048]);
  });

  it('el grabado principal va sobre la banda metálica, no sobre el cuero', () => {
    /* El contrato fijo expone los radios del cono grabable: Ø71.8 arriba
     * (boca) → Ø89.9 abajo (brida), para la tira envolvente de la banda. */
    const dims = torpedoDimensions(torpedo);
    expect(TORPEDO_FIXED.engravingInnerDiameterMm).toBeCloseTo(
      2 * dims.bandEngravingTopR,
      6,
    );
    expect(TORPEDO_FIXED.engravingOuterDiameterMm).toBeCloseTo(
      2 * dims.bandEngravingBaseR,
      6,
    );
    /* La tinta cálida sigue siendo del diseño del CUERPO de cuero. */
    expect(torpedoLeatherInkColor('#2A211B')).not.toBe('#2A211B');
  });

  it('la tinta del cuero aclara el color base', () => {
    expect(torpedoLeatherInkColor('#2A211B')).not.toBe('#2A211B');
    expect(torpedoLeatherInkColor('#2A211B')).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('el aviso de desborde habla de la tira de la banda metálica, nunca de una corona', () => {
    const text = torpedoOverflowBannerText({
      status: 'overflow',
      overflowOuter: true,
      overflowInner: false,
      overflowOuterMm: 1.2,
      overflowInnerMm: 0,
    });
    expect(text).toContain('banda metálica');
    expect(text).toContain('se recorta');
    expect(text).toContain('1.2 mm');
    expect(text).not.toContain('corona');
  });
});

describe('Torpedo — tira de la banda y relieve', () => {
  it('usa la tira panorámica y un relieve de alta resolución', () => {
    expect([TORPEDO_BAND_CANVAS_W, TORPEDO_BAND_CANVAS_H]).toEqual([2048, 256]);
    expect([TORPEDO_BAND_RELIEF_W, TORPEDO_BAND_RELIEF_H]).toEqual([2048, 512]);
    expect(TORPEDO_BAND_RELIEF_DEPTH_MM).toBeGreaterThan(0);
    expect(TORPEDO_BAND_HEIGHT_BLUR_PX).toBeCloseTo(1.5, 6);
    expect(TORPEDO_BAND_AO_INTENSITY).toBeGreaterThan(0);
    expect(TORPEDO_BAND_AO_INTENSITY).toBeLessThan(1);
    expect(TORPEDO_BAND_ROUGHNESS_SURFACE).toBeGreaterThan(0);
    expect(TORPEDO_BAND_ROUGHNESS_SURFACE).toBeLessThan(1);
  });

  it('invierte la luminancia: el trazo blanco se hunde y el negro es metal', () => {
    const rgba = new Uint8ClampedArray([
      255, 255, 255, 255,
      0, 0, 0, 255,
      255, 0, 0, 255,
    ]);
    const height = torpedoBandHeightFromStrip(rgba);
    expect(height[0]).toBe(0);
    expect(height[4]).toBe(255);
    expect(height[8]).toBe(179); // 255 − 0.299 × 255
    expect(height[11]).toBe(255);
  });

  it('empaqueta el AO en R y la rugosidad en G del mismo mapa', () => {
    const height = new Uint8ClampedArray([
      255, 255, 255, 255,
      0, 0, 0, 255,
    ]);
    const relief = torpedoBandReliefFromHeight(height);
    expect(relief[0]).toBe(255); // superficie: AO sin oclusión
    expect(relief[1]).toBe(Math.round(TORPEDO_BAND_ROUGHNESS_SURFACE * 255));
    expect(relief[2]).toBe(255); // B conserva la altura
    expect(relief[4]).toBe(0); // fondo hundido: AO oscuro
    expect(relief[5]).toBe(255); // fondo hundido: rugosidad máxima
    expect(relief[6]).toBe(0);
    expect(relief[3]).toBe(255);
    expect(relief[7]).toBe(255);
  });

  it('genera un Normal Map neutro en una superficie lisa', () => {
    const flat = new Uint8ClampedArray(4 * 4 * 4).fill(255);
    const normal = torpedoBandNormalFromHeight(flat, 4, 4, 254, 19.8);
    expect(normal[0]).toBe(128);
    expect(normal[1]).toBe(128);
    expect(normal[2]).toBe(255);
  });

  it('con profundidad 0 el mapa de altura no inclina ninguna normal', () => {
    const px = new Uint8ClampedArray(4 * 3 * 4);
    for (let i = 0; i < px.length; i += 4) {
      px[i] = i < px.length / 2 ? 0 : 255;
      px[i + 1] = px[i];
      px[i + 2] = px[i];
      px[i + 3] = 255;
    }
    const normal = torpedoBandNormalFromHeight(px, 4, 3, 254, 19.8, 0);
    for (let i = 0; i < normal.length; i += 4) {
      expect(normal[i]).toBe(128);
      expect(normal[i + 1]).toBe(128);
      expect(normal[i + 2]).toBe(255);
    }
  });

  it('inclina el Normal Map hacia el lado elevado del bisel', () => {
    /* 4×3 con borde vertical: a la izquierda negro, a la derecha blanco. */
    const px = new Uint8ClampedArray(4 * 3 * 4);
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 4; x++) {
        const i = (y * 4 + x) * 4;
        const v = x < 2 ? 0 : 255;
        px[i] = v;
        px[i + 1] = v;
        px[i + 2] = v;
        px[i + 3] = 255;
      }
    }
    const normal = torpedoBandNormalFromHeight(px, 4, 3, 254, 19.8);
    const idx = (1 * 4 + 1) * 4;
    expect(normal[idx]).toBeLessThan(128); // se inclina hacia -u
    expect(normal[idx + 1]).toBe(128); // sin pendiente vertical
    expect(normal[idx + 2]).toBe(255);
  });

  it('el gradiente del Normal Map se envuelve en la costura de la tira', () => {
    /* Rampa con un escalón que cruza x = 0: el muestreo debe usar la costura,
     * no un borde negro artificial. */
    const width = 8;
    const heightPx = 2;
    const px = new Uint8ClampedArray(width * heightPx * 4);
    for (let y = 0; y < heightPx; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const v = x === 0 ? 0 : 255;
        px[i] = v;
        px[i + 1] = v;
        px[i + 2] = v;
        px[i + 3] = 255;
      }
    }
    const normal = torpedoBandNormalFromHeight(px, width, heightPx, 254, 19.8);
    const seam = normal[0];
    /* En x = 0 los vecinos (x = 7 y x = 1) son ambos 255: no hay pendiente
     * artificial en la costura. */
    expect(seam).toBe(128);
  });

  it('la tira cubre la banda al 100 % y solo se recorta si la escala supera 100', () => {
    const full = evaluateTorpedoBandOverflow(18, 100);
    expect(full.status).toBe('safe');
    expect(full.overflowOuter).toBe(false);
    expect(full.overflowInner).toBe(false);

    const zoom = evaluateTorpedoBandOverflow(20, 110);
    expect(zoom.status).toBe('overflow');
    expect(zoom.overflowOuter).toBe(true);
    expect(zoom.overflowOuterMm).toBeCloseTo(1, 1);
    expect(zoom.overflowInner).toBe(false);
  });

  it('el chequeo vigente ignora la envolvente polar obsoleta del anillo', () => {
    const check = currentOverflowCheck({
      hasDesignAsset: true,
      /* Dato de una medición anular vieja: no debe disparar el aviso. */
      inkEnvelope: { inkMaxMm: 120, inkMinMm: 1 },
      inkScanDegraded: false,
      baseSideMm: 90,
      extDiameterMm: 90,
      intDiameterMm: 64,
      scalePct: 100,
      torpedo: { bandHeightMm: 18 },
    });
    expect(check?.status).toBe('safe');
  });
});
