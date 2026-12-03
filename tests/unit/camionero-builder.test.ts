import { describe, expect, it } from 'vitest';
import { getProduct } from '@/lib/catalog';
import {
  CAMIONERO_SHOULDER_START_MM,
  CAMIONERO_VIROLA_RIM_MM,
  buildCamioneroBodyGeometry,
  buildCamioneroVirolaRimGeometry,
  camioneroDimensions,
  camioneroMaxRadiusMm,
} from '@/three/camionero-builder';
import {
  DEFAULT_EXT_DIAMETER_MM,
  DEFAULT_INT_DIAMETER_MM,
} from '@/three/visual-skeleton';
import { productFramingMm } from '@/three/framing';

/* =====================================================================
 * Mate Camionero — cuerpo de madera escalado con D_ext y virola sin banda.
 * La madera reemplaza el faldón metálico y el metal queda como aro corto.
 * ===================================================================== */

const camionero = getProduct('camionero')!;

interface RadialGeometry {
  getAttribute(name: string): {
    count: number;
    getX(index: number): number;
    getY(index: number): number;
    getZ(index: number): number;
  };
}

/** Radio máximo de los vértices que caen en una altura de mundo. */
function radialMaxAtY(geometry: RadialGeometry, y: number, tolerance = 0.05): number {
  const position = geometry.getAttribute('position');
  let max = 0;
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(position.getY(i) - y) > tolerance) continue;
    max = Math.max(max, Math.hypot(position.getX(i), position.getZ(i)));
  }
  return max;
}

describe('Camionero — D_ext escala el cuerpo', () => {
  it('D_ext agranda todo el cuerpo; D_int solo cambia la boca', () => {
    const base = camioneroDimensions(camionero, 95, 123);
    const wider = camioneroDimensions(camionero, 95, 150);
    const widerMouth = camioneroDimensions(camionero, 110, 123);

    expect(wider.rBelly / base.rBelly).toBeCloseTo(150 / 123, 6);
    expect(wider.rShoulder / base.rShoulder).toBeCloseTo(150 / 123, 6);
    expect(widerMouth.rBelly).toBeCloseTo(base.rBelly, 6);
    expect(widerMouth.rShoulder).toBeCloseTo(base.rShoulder, 6);
    expect(widerMouth.rIn).toBe(55);
    expect(wider.rIn).toBe(47.5);
  });

  it('la altura de ficha no cambia y el piso sigue en Y=0', () => {
    for (const ext of [70, 123, 180]) {
      const dims = camioneroDimensions(camionero, 50, ext);
      expect(dims.topY).toBe(133);
      expect(dims.bodyTopY).toBe(128);
      expect(dims.virolaBottomY).toBe(128);
      expect(dims.rimHeight).toBe(5);

      const body = buildCamioneroBodyGeometry(camionero, dims);
      body.computeBoundingBox();
      expect(body.boundingBox!.min.y).toBeCloseTo(0, 5);
      expect(body.boundingBox!.max.y).toBeCloseTo(dims.bodyTopY, 5);
    }
  });
});

describe('Camionero — virola sin banda', () => {
  it('el aro metálico mide 5 mm y conserva la corona en topY', () => {
    expect(CAMIONERO_VIROLA_RIM_MM).toBe(5);
    const dims = camioneroDimensions(camionero, 95, 123);
    const rim = buildCamioneroVirolaRimGeometry(dims);
    rim.computeBoundingBox();
    const box = rim.boundingBox!;

    expect(box.max.y - box.min.y).toBeCloseTo(5, 5);
    expect(box.min.y).toBeCloseTo(dims.virolaBottomY, 5);
    expect(box.max.y).toBeCloseTo(dims.topY, 5);
    expect(box.max.x).toBeCloseTo(dims.rOut, 5);
    // Muy por debajo del faldón genérico de 16 mm: ya no es una banda.
    expect(box.max.y - box.min.y).toBeLessThan(16);
  });

  it('la madera termina enrasada con el borde inferior de la virola', () => {
    const dims = camioneroDimensions(camionero, 95, 123);
    const body = buildCamioneroBodyGeometry(camionero, dims);
    const rim = buildCamioneroVirolaRimGeometry(dims);

    expect(radialMaxAtY(body, dims.bodyTopY)).toBeCloseTo(dims.rTop, 3);
    expect(radialMaxAtY(rim, dims.virolaBottomY)).toBeCloseTo(dims.rTop, 3);
    expect(dims.rTop).toBeLessThan(dims.rOut);
    expect(camioneroMaxRadiusMm(dims)).toBeCloseTo(dims.rOut, 6);
  });

  it('el aro deja una solapa metálica mínima sobre la boca más grande', () => {
    const dims = camioneroDimensions(camionero, 115, 123);
    expect(dims.rTop).toBeGreaterThan(dims.rIn);
    expect(dims.rTop - dims.rIn).toBeGreaterThanOrEqual(0.79);
    expect(dims.rTop).toBeLessThan(dims.rOut);
  });
});

describe('Camionero — silueta de catálogo', () => {
  it('a los diámetros por defecto conserva panza, pie y cintura', () => {
    const dims = camioneroDimensions(
      camionero,
      DEFAULT_INT_DIAMETER_MM,
      DEFAULT_EXT_DIAMETER_MM,
    );
    const geometry = buildCamioneroBodyGeometry(camionero, dims);
    const halfMouth = DEFAULT_INT_DIAMETER_MM / 2;

    // Puntos del catálogo: panza en Y=64 (x=1.268), pie en Y=0 (x=0.97) y
    // hombro en Y=110 (x=1.18).
    expect(radialMaxAtY(geometry, 64)).toBeCloseTo(1.268 * halfMouth, 2);
    expect(radialMaxAtY(geometry, 0)).toBeCloseTo(0.97 * halfMouth, 2);
    expect(radialMaxAtY(geometry, CAMIONERO_SHOULDER_START_MM)).toBeCloseTo(
      1.18 * halfMouth,
      2,
    );
  });

  it('la madera no depende de D_int si D_ext queda fijo', () => {
    const narrow = camioneroDimensions(camionero, 50, 123);
    const wide = camioneroDimensions(camionero, 115, 123);
    expect(narrow.rBelly).toBeCloseTo(wide.rBelly, 6);
    expect(narrow.rShoulder).toBeCloseTo(wide.rShoulder, 6);
    expect(narrow.rTop).toBeCloseTo(wide.rTop, 6);

    const a = buildCamioneroBodyGeometry(camionero, narrow);
    const b = buildCamioneroBodyGeometry(camionero, wide);
    a.computeBoundingBox();
    b.computeBoundingBox();
    expect(a.boundingBox!.max.x).toBeCloseTo(b.boundingBox!.max.x, 6);
  });
});

describe('Camionero — encuadre', () => {
  it('D_ext manda el ancho real y D_int no mueve la cámara', () => {
    expect(productFramingMm(camionero, 95, 123).maxRadiusMm).toBeCloseTo(61.5, 6);
    expect(productFramingMm(camionero, 115, 123).maxRadiusMm).toBeCloseTo(61.5, 6);
    expect(productFramingMm(camionero, 95, 150).maxRadiusMm).toBeCloseTo(75, 6);
  });
});
