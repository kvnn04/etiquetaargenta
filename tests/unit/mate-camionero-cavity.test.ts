import { describe, expect, it } from 'vitest';
import { getProduct, resolveMateModel } from '@/lib/catalog';
import {
  CAMIONERO_INNER_DEPTH_MM,
  buildMateInnerCavityGeometry,
  mateHasWoodInterior,
} from '@/three/lathe-builder';

/* =====================================================================
 * INTERIOR DE MADERA DEL CAMIONERO
 * ---------------------------------------------------------------------
 * El Camionero es el único mate con hueco de madera a la vista. La malla
 * comparte el material del cuerpo, arranca en el borde interno del anillo
 * y baja 90 mm hasta un fondo redondeado.
 * ===================================================================== */

describe('Mate Camionero — interior de madera', () => {
  const intDiameter = 95;
  const camionero = getProduct('camionero')!;
  const topY = camionero.shape.totalHeightMm + camionero.shape.sealOverlapMm;

  it('solo el Camionero declara interior de madera', () => {
    expect(mateHasWoodInterior(resolveMateModel('camionero'))).toBe(true);
    expect(mateHasWoodInterior(resolveMateModel('imperial'))).toBe(false);
  });

  it('el hueco arranca en la boca y baja 90 mm con fondo redondeado', () => {
    expect(CAMIONERO_INNER_DEPTH_MM).toBe(90);

    const cavity = buildMateInnerCavityGeometry(camionero.shape, intDiameter);
    cavity.computeBoundingBox();

    // Boca: mismo radio interno que el anillo de la virola.
    expect(cavity.boundingBox!.max.y).toBeCloseTo(topY, 5);
    expect(cavity.boundingBox!.max.x).toBeCloseTo(intDiameter / 2, 5);
    // Fondo: 90 mm bajo la boca, todavía 43 mm por encima de la base.
    expect(cavity.boundingBox!.min.y).toBeCloseTo(topY - 90, 5);
    expect(cavity.boundingBox!.min.y).toBeGreaterThan(0);
  });

  it('la pared mira hacia adentro para verse con el material del cuerpo', () => {
    const cavity = buildMateInnerCavityGeometry(camionero.shape, intDiameter);
    const pos = cavity.attributes.position!;
    const nor = cavity.attributes.normal!;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (Math.abs(r - intDiameter / 2) > 0.01) continue;
      // Normal radial negativa ⇒ cara interior visible (FrontSide).
      expect((nor.getX(i) * x + nor.getZ(i) * z) / r).toBeLessThan(-0.9);
      return;
    }

    throw new Error('no se encontró un vértice de la pared interior');
  });
});
