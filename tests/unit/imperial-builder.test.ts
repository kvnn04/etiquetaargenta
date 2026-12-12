import { describe, expect, it } from 'vitest';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { getProduct } from '@/lib/catalog';
import {
  buildImperialBaseGeometry,
  buildImperialBasePlateGeometry,
  buildImperialBaseRegatonsGeometry,
  buildImperialBaseTrimGeometry,
  buildImperialBodyGeometry,
  buildImperialCrossBaseTrimGeometry,
  buildImperialGeometries,
  buildImperialGourdGeometry,
  buildImperialStitchesGeometry,
  buildImperialVirolaGeometry,
  imperialBaseMetalMetrics,
  imperialBodyRadiusAtY,
  imperialCrossBaseMetrics,
  imperialDimensions,
  imperialMaxRadiusMm,
} from '@/three/imperial-builder';

/* =====================================================================
 * Mate Imperial — diseño del prototipo `mate_imperial.html` adaptado a
 * D_ext/D_int sin perder la corona plana de grabado ni la altura de ficha.
 * ===================================================================== */

const imperial = getProduct('imperial')!;
const imperialBase = getProduct('imperial-base-metalica')!;
const imperialCrossBase = getProduct('imperial-base-metalica-sin-redonditos')!;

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
    expect(Object.keys(set).sort()).toEqual([
      'band',
      'base',
      'body',
      'dims',
      'gourd',
      'hub',
      'stitches',
      'virola',
    ]);
  });
});

describe('Imperial base metálica — cotas del prototipo', () => {
  const dims = imperialDimensions(imperialBase, 95, 123);
  const metrics = imperialBaseMetalMetrics(dims);
  const s = dims.scaleR;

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
    expect(metrics.ballCenterY).toBeCloseTo(
      (-0.004 - 0.068 - 0.092 * 0.62) * s,
      6,
    );
    expect(metrics.ballBottomY).toBeCloseTo(
      (-0.004 - 0.068 - 0.092 * 1.62) * s,
      6,
    );
    expect(metrics.productLiftMm).toBeCloseTo(-metrics.ballBottomY, 6);
  });

  it('el fleje mide 0.105 u de alto y deja abiertos los huecos entre patas', () => {
    const geometry = buildImperialBaseTrimGeometry(dims);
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
    /* La U deja libre el hueco central (el disco de cuero lo tapa) y su cara
     * exterior queda por fuera de las patas. */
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

    /* El fleje abraza cada pata a 45°: hay metal en las puntas... */
    for (let i = 0; i < 4; i++) {
      const angle = Math.PI / 4 + i * (Math.PI / 2);
      const r = metrics.legRadiusMm + metrics.trimThicknessMm * 0.5;
      expect(covered(Math.cos(angle) * r, Math.sin(angle) * r)).toBe(true);
    }

    /* ...y los huecos entre los cuatro brazos quedan completamente abiertos:
     * ninguna superficie metálica los cruza. */
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      for (const r of [20, 30, 40, 50]) {
        expect(covered(Math.cos(angle) * r, Math.sin(angle) * r)).toBe(false);
      }
    }

    geometry.dispose();
    material.dispose();
  });

  it('la tapa inferior cierra la cruz por debajo del cuero', () => {
    const geometry = buildImperialBasePlateGeometry(dims);
    expectFiniteGeometry(geometry);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    expect(box.min.y).toBeCloseTo(metrics.plateBottomY, 2);
    expect(box.max.y).toBeCloseTo(metrics.plateTopY, 2);

    /* Las cuatro patas se solapan: un rayo vertical por el centro encuentra
     * la cara superior de la tapa (no hay hueco). */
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
    const geometry = buildImperialBaseRegatonsGeometry(dims);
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
    const original = buildImperialGeometries(imperial, 95, 123);
    const variant = buildImperialGeometries(imperialBase, 95, 123);
    expect(Object.keys(variant).sort()).toEqual(Object.keys(original).sort());
    expect(imperialBaseMetalMetrics(variant.dims).productLiftMm).toBeGreaterThan(0);
    /* Las métricas del Imperial original no cambian: la variante es otro ID. */
    expect(original.dims.scaleR).toBe(variant.dims.scaleR);
    expect(original.dims.topY).toBe(variant.dims.topY);
  });
});

describe('Imperial base metálica en cruz — sin redonditos', () => {
  const dims = imperialDimensions(imperialCrossBase, 95, 123);
  const metrics = imperialCrossBaseMetrics(dims);
  const withFeet = imperialBaseMetalMetrics(dims);

  it('apoya la cara inferior de la tapa metálica en Y=0, no la bolita', () => {
    expect(metrics.productLiftMm).toBeCloseTo(-metrics.plateBottomY, 6);
    expect(metrics.productLiftMm).toBeGreaterThan(0);
    /* Sin regatones la elevación es menor que la de la variante con bolitas. */
    expect(metrics.productLiftMm).toBeLessThan(withFeet.productLiftMm);

    const plate = buildImperialBasePlateGeometry(dims);
    plate.translate(0, metrics.productLiftMm, 0);
    plate.computeBoundingBox();
    expect(plate.boundingBox!.min.y).toBeCloseTo(0, 3);
    plate.dispose();
  });

  it('escala la elevación con D_ext (el Imperial no tiene cotas fijas)', () => {
    const chico = imperialCrossBaseMetrics(imperialDimensions(imperialCrossBase, 50, 70));
    const grande = imperialCrossBaseMetrics(imperialDimensions(imperialCrossBase, 150, 180));
    expect(grande.productLiftMm).toBeGreaterThan(chico.productLiftMm);
  });

  it('mantiene el fleje en U y la tapa en cruz como únicas piezas extra', () => {
    const trim = buildImperialBaseTrimGeometry(dims);
    const plate = buildImperialBasePlateGeometry(dims);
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

    const original = buildImperialGeometries(imperial, 95, 123);
    const variant = buildImperialGeometries(imperialCrossBase, 95, 123);
    expect(Object.keys(variant).sort()).toEqual(Object.keys(original).sort());
    expect(variant.dims).toEqual(original.dims);
  });

  it('envuelve el nudo central con el mismo fleje y cierra la intersección', () => {
    const trim = buildImperialCrossBaseTrimGeometry(dims);
    const withFeetTrim = buildImperialBaseTrimGeometry(dims);
    expectFiniteGeometry(trim);
    trim.computeBoundingBox();
    expect(trim.boundingBox!.min.y).toBeCloseTo(metrics.trimBottomY, 2);
    expect(trim.boundingBox!.max.y).toBeCloseTo(metrics.trimTopY, 2);

    const material = new MeshBasicMaterial({ side: 2 });
    const mesh = new Mesh(trim, material);
    const covered = (x: number, z: number): boolean => {
      const ray = new Raycaster(
        new Vector3(x, metrics.trimTopY + 1, z),
        new Vector3(0, -1, 0),
      );
      return ray.intersectObject(mesh).length > 0;
    };

    /* El aro central rodea todo el nudo: hay metal en cualquier dirección,
     * no sólo frente a las cuatro patas. El centro sigue hueco para que el
     * cuero del nudo quede dentro del aro, no tapado por una chapa maciza. */
    const ringRadius = dims.hubRadius + metrics.trimThicknessMm * 0.5;
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      expect(
        covered(Math.cos(angle) * ringRadius, Math.sin(angle) * ringRadius),
      ).toBe(true);
    }
    expect(covered(0, 0)).toBe(false);

    /* La variante con redonditos conserva la abertura central original. */
    const oldMesh = new Mesh(withFeetTrim, material);
    const oldRay = new Raycaster(
      new Vector3(ringRadius, metrics.trimTopY + 1, 0),
      new Vector3(0, -1, 0),
    );
    expect(oldRay.intersectObject(oldMesh).length).toBe(0);

    trim.dispose();
    withFeetTrim.dispose();
    material.dispose();
  });
});
