import { describe, expect, it } from 'vitest';
import { getProduct } from '@/lib/catalog';
import {
  buildImperialBaseGeometry,
  buildImperialBodyGeometry,
  buildImperialGeometries,
  buildImperialGourdGeometry,
  buildImperialStitchesGeometry,
  buildImperialVirolaGeometry,
  imperialBodyRadiusAtY,
  imperialDimensions,
  imperialMaxRadiusMm,
} from '@/three/imperial-builder';

/* =====================================================================
 * Mate Imperial — diseño del prototipo `mate_imperial.html` adaptado a
 * D_ext/D_int sin perder la corona plana de grabado ni la altura de ficha.
 * ===================================================================== */

const imperial = getProduct('imperial')!;

function expectFiniteGeometry(geometry: { getAttribute(name: string): { count: number } | undefined }) {
  const position = geometry.getAttribute('position');
  expect(position).toBeDefined();
  expect(position!.count).toBeGreaterThan(0);
}

describe('Imperial — dimensiones D_ext/D_int', () => {
  it('mantiene la altura de ficha y ancla la corona en topY', () => {
    const dims = imperialDimensions(imperial, 95, 123);
    expect(dims.topY).toBe(121);
    expect(imperial.shape.totalHeightMm).toBe(120);
  });

  it('D_ext manda el exterior y D_int la boca', () => {
    const dims = imperialDimensions(imperial, 95, 123);
    expect(dims.rOut).toBe(61.5);
    expect(dims.rIn).toBe(47.5);
    expect(dims.rBodyTop).toBeGreaterThan(dims.rIn);
    expect(dims.rBodyTop).toBeLessThan(dims.rOut);
    expect(dims.rBelly).toBeGreaterThan(dims.rOut);
  });

  it('las piezas se apilan sin invertir el orden vertical', () => {
    const dims = imperialDimensions(imperial, 95, 123);
    expect(dims.bodyBottomY).toBeGreaterThan(0);
    expect(dims.bodyBottomY).toBeLessThan(dims.baseTopContactY);
    expect(dims.baseTopContactY).toBeLessThan(dims.bodyTopY);
    expect(dims.bodyTopY).toBeLessThan(dims.bandBottomY + 10);
    expect(dims.bandBottomY).toBeLessThan(dims.virolaBottomY);
    expect(dims.virolaBottomY).toBeLessThan(dims.gourdTopY);
    expect(dims.gourdTopY).toBeLessThan(dims.topY);
    expect(dims.gourdBottomY).toBeGreaterThan(0);
  });

  it('la panza escala con D_ext y el radio del cuerpo sigue la curva', () => {
    const chico = imperialDimensions(imperial, 50, 70);
    const grande = imperialDimensions(imperial, 150, 180);
    expect(grande.rBelly / chico.rBelly).toBeCloseTo(180 / 70, 4);
    expect(imperialMaxRadiusMm(grande)).toBe(grande.rBelly);

    const dims = imperialDimensions(imperial, 95, 123);
    expect(imperialBodyRadiusAtY(dims, dims.baseTopContactY)).toBeLessThan(dims.rBelly);
    expect(imperialBodyRadiusAtY(dims, dims.bodyBottomY)).toBe(0);
    expect(imperialBodyRadiusAtY(dims, dims.bodyTopY)).toBeCloseTo(dims.rBodyTop, 4);
  });
});

describe('Imperial — mallas del prototipo', () => {
  it('cuerpo: cierra en el polo y llega al hombro bajo la banda', () => {
    const dims = imperialDimensions(imperial, 95, 123);
    const geometry = buildImperialBodyGeometry(dims);
    expectFiniteGeometry(geometry);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    expect(box.min.y).toBeCloseTo(dims.bodyBottomY, 3);
    expect(box.max.y).toBeCloseTo(dims.bodyTopY, 3);
    expect(box.max.x).toBeGreaterThan(dims.rOut * 0.98);
  });

  it('virola: corona plana en topY y radio exterior D_ext/2', () => {
    const dims = imperialDimensions(imperial, 95, 123);
    const geometry = buildImperialVirolaGeometry(dims);
    expectFiniteGeometry(geometry);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    expect(box.max.y).toBeCloseTo(dims.topY, 3);
    expect(box.min.y).toBeCloseTo(dims.virolaBottomY, 3);
    expect(box.max.x).toBeCloseTo(dims.rOut, 3);
  });

  it('calabaza: boca por dentro de la virola y fondo por encima del piso', () => {
    const dims = imperialDimensions(imperial, 95, 123);
    const geometry = buildImperialGourdGeometry(dims);
    expectFiniteGeometry(geometry);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    expect(box.max.y).toBeCloseTo(dims.gourdTopY, 3);
    expect(box.min.y).toBeCloseTo(dims.gourdBottomY, 3);
    /* El labio se solapa 0.4 mm con la pared de la virola para no dejar ranura. */
    expect(box.max.x).toBeGreaterThan(dims.rIn);
    expect(box.max.x).toBeLessThanOrEqual(dims.rIn + 0.5);
  });

  it('base en cruz: apoya en Y=0 y toca la panza sin flotar', () => {
    const dims = imperialDimensions(imperial, 95, 123);
    const geometry = buildImperialBaseGeometry(dims);
    expectFiniteGeometry(geometry);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    expect(box.min.y).toBeCloseTo(0, 2);
    expect(box.max.y).toBeGreaterThan(dims.baseTopContactY);
    expect(box.max.y).toBeLessThan(dims.baseTopContactY + 1.5);

    /* Las patas están a 45°: el alcance se mide en radio (XZ), no en X puro. */
    const position = geometry.getAttribute('position') as unknown as {
      count: number;
      getX(index: number): number;
      getZ(index: number): number;
    };
    let maxRadial = 0;
    for (let i = 0; i < position.count; i++) {
      maxRadial = Math.max(maxRadial, Math.hypot(position.getX(i), position.getZ(i)));
    }
    expect(maxRadial).toBeGreaterThan(dims.rOut * 0.9);
    expect(maxRadial).toBeLessThan(dims.rOut);
  });

  it('costuras: una sola malla, sin NaN y dentro del producto', () => {
    const dims = imperialDimensions(imperial, 95, 123);
    const geometry = buildImperialStitchesGeometry(dims);
    expectFiniteGeometry(geometry);
    const position = geometry.getAttribute('position') as unknown as {
      count: number;
      getY(index: number): number;
    };
    /* Un solo expect por condición: recorrer ~20k vértices con asserts
     * individuales vuelve el test dependiente de la carga de la máquina. */
    let bad = 0;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i);
      if (!Number.isFinite(y)) bad++;
      else {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    expect(bad).toBe(0);
    expect(minY).toBeGreaterThanOrEqual(0);
    expect(maxY).toBeLessThanOrEqual(dims.bandBottomY);
  });

  it('set completo: 7 mallas listas para editor, visor y ficha', () => {
    const set = buildImperialGeometries(imperial, 95, 123);
    for (const geometry of [
      set.body,
      set.gourd,
      set.virola,
      set.band,
      set.base,
      set.hub,
      set.stitches,
    ]) {
      expectFiniteGeometry(geometry);
    }
  });
});
