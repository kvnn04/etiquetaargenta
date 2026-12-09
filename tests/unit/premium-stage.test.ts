import { describe, expect, it } from 'vitest';
import {
  PREMIUM_STAGE_MIN_PEDESTAL_RADIUS_MM,
  premiumStageMetrics,
} from '@/three/premium-stage-metrics';

describe('premiumStageMetrics', () => {
  it('mantiene el pedestal mínimo para un mate chico', () => {
    const metrics = premiumStageMetrics(42, 132);
    expect(metrics.pedestalRadiusMm).toBe(PREMIUM_STAGE_MIN_PEDESTAL_RADIUS_MM);
    expect(metrics.tableRadiusMm).toBeCloseTo(
      PREMIUM_STAGE_MIN_PEDESTAL_RADIUS_MM * 2.05,
      5,
    );
    expect(metrics.pedestalHeightMm).toBeGreaterThan(0);
    expect(metrics.tableThicknessMm).toBeGreaterThan(0);
  });

  it('crece con la tabla de asado sin perder las proporciones del prototipo', () => {
    const mate = premiumStageMetrics(42, 132);
    const board = premiumStageMetrics(Math.hypot(290, 180), 35);

    expect(board.pedestalRadiusMm).toBeGreaterThan(mate.pedestalRadiusMm);
    expect(board.tableRadiusMm).toBeCloseTo(board.pedestalRadiusMm * 2.05, 5);
    expect(board.tableThicknessMm).toBeGreaterThan(mate.tableThicknessMm);
    expect(board.lampXZRadiusMm).toBeGreaterThan(board.tableRadiusMm * 1.17);
  });

  it('considera la altura del termo para que los focos no queden a ras de la tapa', () => {
    const thermos = premiumStageMetrics(45, 300);
    if (thermos.lampHeightMm <= thermos.lampTargetY) {
      throw new Error('la cabeza del foco debe quedar por encima del blanco');
    }
    expect(thermos.lampHeightMm).toBeGreaterThan(thermos.lampTargetY);
    expect(thermos.pedestalRadiusMm).toBeGreaterThan(86);
  });

  it('deja la mesa entre el asiento y el piso, y el foco por encima de la mesa', () => {
    for (const [radius, height] of [
      [42, 132],
      [340, 35],
      [45, 300],
    ]) {
      const metrics = premiumStageMetrics(radius, height);
      expect(metrics.tableTopY).toBeLessThan(0);
      expect(metrics.floorY).toBeLessThan(metrics.tableTopY);
      expect(metrics.lampHeightMm).toBeGreaterThan(metrics.tableTopY);
      expect(metrics.lampXZRadiusMm).toBeGreaterThan(metrics.tableRadiusMm);
      expect(metrics.fogDensity).toBeGreaterThan(0);
    }
  });

  it('sanea entradas inválidas y no produce valores cero o negativos', () => {
    const metrics = premiumStageMetrics(Number.NaN, -120);
    expect(metrics.pedestalRadiusMm).toBeGreaterThan(0);
    expect(metrics.tableRadiusMm).toBeGreaterThan(0);
    expect(metrics.tableThicknessMm).toBeGreaterThan(0);
    expect(metrics.lampHeadRadiusMm).toBeGreaterThan(0);
    expect(metrics.fogDensity).toBeGreaterThan(0);
  });
});
