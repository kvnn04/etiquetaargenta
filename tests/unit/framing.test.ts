import { describe, expect, it } from 'vitest';
import { resolveMateModel } from '@/lib/catalog';
import {
  CAMERA_FOV_DEG,
  ENGRAVING_VIEW_FIT_MARGIN,
  TOP_VIEW_OFFSET_MM,
  engravingViewPoseMm,
  fitCameraDistanceMm,
  productBaseLiftMm,
  productFramingMm,
} from '@/three/framing';
import {
  imperialBaseMetalMetrics,
  imperialCrossBaseMetrics,
  imperialDimensions,
  imperialMaxRadiusMm,
} from '@/three/imperial-builder';
import {
  torpedoBaseMetalMetrics,
  torpedoCrossBaseMetrics,
  torpedoDimensions,
  torpedoMaxRadiusMm,
} from '@/three/torpedo-builder';

describe('engravingViewPoseMm — vista de grabado del editor', () => {
  const product = resolveMateModel('camionero');
  const aspect = 0.84; // panel 3D del editor (alto > ancho)
  const pose = engravingViewPoseMm(product, 123, aspect);
  const crownY = product.shape.totalHeightMm + product.shape.sealOverlapMm;

  it('apunta a la corona (borde superior de la virola)', () => {
    expect(pose.target).toEqual([0, crownY, 0]);
    expect(pose.position[1]).toBeGreaterThan(crownY);
  });

  it('usa la dirección cenital de la ficha y encuadra el anillo externo', () => {
    const [ox, oy, oz] = TOP_VIEW_OFFSET_MM;
    const len = Math.hypot(ox, oy, oz);
    expect(pose.position[0]).toBeCloseTo(0, 10);
    expect(pose.position[1] - crownY).toBeCloseTo((oy / len) * pose.distance, 6);
    expect(pose.position[2]).toBeCloseTo((oz / len) * pose.distance, 6);
    expect(pose.distance).toBeCloseTo(
      fitCameraDistanceMm(123 / 2, aspect, CAMERA_FOV_DEG, ENGRAVING_VIEW_FIT_MARGIN),
      6,
    );
  });

  it('el anillo entra completo en el campo horizontal (con aire)', () => {
    const vFov = (CAMERA_FOV_DEG * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const halfWidthMm = pose.distance * Math.sin(hFov / 2);
    expect(halfWidthMm).toBeGreaterThanOrEqual(123 / 2);
  });
});

describe('productBaseLiftMm — variantes de base metálica', () => {
  it('el Imperial original no se eleva ni cambia su encuadre', () => {
    const original = resolveMateModel('imperial');
    expect(productBaseLiftMm(original, 95, 123)).toBe(0);
    const framing = productFramingMm(original, 95, 123);
    expect(framing.heightTopMm).toBe(
      original.shape.totalHeightMm + original.shape.sealOverlapMm,
    );
  });

  it('la variante se eleva lo justo para que la bolita más baja apoye en Y=0', () => {
    const variant = resolveMateModel('imperial-base-metalica');
    const dims = imperialDimensions(variant, 95, 123);
    const expected = imperialBaseMetalMetrics(dims).productLiftMm;
    expect(expected).toBeGreaterThan(0);
    expect(productBaseLiftMm(variant, 95, 123)).toBeCloseTo(expected, 6);
    /* El alto de encuadre suma la elevación completa. */
    expect(productFramingMm(variant, 95, 123).heightTopMm).toBeCloseTo(
      variant.shape.totalHeightMm + variant.shape.sealOverlapMm + expected,
      6,
    );
  });

  it('la vista de grabado apunta a la corona elevada', () => {
    const variant = resolveMateModel('imperial-base-metalica');
    const lift = productBaseLiftMm(variant, 95, 123);
    const pose = engravingViewPoseMm(variant, 123, 0.84);
    expect(pose.target[1]).toBeCloseTo(
      variant.shape.totalHeightMm + variant.shape.sealOverlapMm + lift,
      6,
    );
  });

  it('el Imperial sin redonditos apoya la tapa metálica y conserva D_ext/D_int', () => {
    const variant = resolveMateModel('imperial-base-metalica-sin-redonditos');
    const dims = imperialDimensions(variant, 95, 123);
    const expected = imperialCrossBaseMetrics(dims).productLiftMm;
    expect(expected).toBeGreaterThan(0);
    expect(productBaseLiftMm(variant, 95, 123)).toBeCloseTo(expected, 6);
    /* El Imperial sí escala: otro D_ext ⇒ otra elevación. */
    expect(productBaseLiftMm(variant, 50, 70)).not.toBeCloseTo(expected, 6);
    expect(productFramingMm(variant, 95, 123).heightTopMm).toBeCloseTo(
      variant.shape.totalHeightMm + variant.shape.sealOverlapMm + expected,
      6,
    );
    /* Sin regatones el encuadre usa el cuerpo/virola, no el radio de las bolitas. */
    expect(productFramingMm(variant, 95, 123).maxRadiusMm).toBeCloseTo(
      imperialMaxRadiusMm(dims),
      6,
    );
  });

  it('la vista de grabado del Imperial sin redonditos sube con la tapa', () => {
    const variant = resolveMateModel('imperial-base-metalica-sin-redonditos');
    const lift = productBaseLiftMm(variant, 95, 123);
    const pose = engravingViewPoseMm(variant, 123, 0.84);
    expect(pose.target[1]).toBeCloseTo(
      variant.shape.totalHeightMm + variant.shape.sealOverlapMm + lift,
      6,
    );
  });

  it('el Torpedo original conserva su altura fija y no se eleva', () => {
    const original = resolveMateModel('torpedo');
    expect(productBaseLiftMm(original, 95, 123)).toBe(0);
    expect(productFramingMm(original, 95, 123).heightTopMm).toBeCloseTo(
      original.fixed!.totalHeightMm,
      6,
    );
  });

  it('el Torpedo metálico se eleva con sus cotas fijas y conserva el encuadre', () => {
    const variant = resolveMateModel('torpedo-base-metalica');
    const dims = torpedoDimensions(variant);
    const expected = torpedoBaseMetalMetrics(dims).productLiftMm;
    expect(expected).toBeGreaterThan(0);
    expect(productBaseLiftMm(variant, 95, 123)).toBeCloseTo(expected, 6);
    /* Los sliders no participan: el lift no cambia con D_ext/D_int. */
    expect(productBaseLiftMm(variant, 50, 70)).toBeCloseTo(expected, 6);
    expect(productFramingMm(variant, 95, 123).heightTopMm).toBeCloseTo(
      variant.fixed!.totalHeightMm + expected,
      6,
    );
    expect(productFramingMm(variant, 95, 123).maxRadiusMm).toBeCloseTo(
      Math.max(
        torpedoMaxRadiusMm(dims),
        torpedoBaseMetalMetrics(dims).footOuterRadiusMm,
      ),
      6,
    );
  });

  it('la vista de grabado del Torpedo metálico apunta al cono elevado', () => {
    const variant = resolveMateModel('torpedo-base-metalica');
    const dims = torpedoDimensions(variant);
    const lift = productBaseLiftMm(variant, 95, 123);
    const pose = engravingViewPoseMm(variant, 90, 0.84);
    expect(pose.target[1]).toBeCloseTo(
      (dims.bandEngravingBaseY + dims.bandEngravingTopY) / 2 + lift,
      6,
    );
  });

  it('el Torpedo sin redonditos apoya la tapa metálica y conserva las cotas fijas', () => {
    const variant = resolveMateModel('torpedo-base-metalica-sin-redonditos');
    const dims = torpedoDimensions(variant);
    const expected = torpedoCrossBaseMetrics(dims).productLiftMm;
    expect(expected).toBeGreaterThan(0);
    expect(productBaseLiftMm(variant, 95, 123)).toBeCloseTo(expected, 6);
    /* Los sliders no participan: el lift no cambia con D_ext/D_int. */
    expect(productBaseLiftMm(variant, 50, 70)).toBeCloseTo(expected, 6);
    expect(productFramingMm(variant, 95, 123).heightTopMm).toBeCloseTo(
      variant.fixed!.totalHeightMm + expected,
      6,
    );
    /* Sin regatones el encuadre usa el cuerpo/banda, no el radio de las bolitas. */
    expect(productFramingMm(variant, 95, 123).maxRadiusMm).toBeCloseTo(
      torpedoMaxRadiusMm(dims),
      6,
    );
  });

  it('la vista de grabado del Torpedo sin redonditos sube con la tapa', () => {
    const variant = resolveMateModel('torpedo-base-metalica-sin-redonditos');
    const dims = torpedoDimensions(variant);
    const lift = productBaseLiftMm(variant, 95, 123);
    const pose = engravingViewPoseMm(variant, 90, 0.84);
    expect(pose.target[1]).toBeCloseTo(
      (dims.bandEngravingBaseY + dims.bandEngravingTopY) / 2 + lift,
      6,
    );
  });
});
