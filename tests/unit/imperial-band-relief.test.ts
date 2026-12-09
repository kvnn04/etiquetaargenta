/* ============================================================================
 * TESTS — RELIEVE DE LA BANDA IMPERIAL
 * ----------------------------------------------------------------------------
 * Cubren lo contractual del pipeline: altura invertida (trazo claro hundido),
 * empaquetado AO/rugosidad, normal neutra, profundidad física del slider y
 * medidas reales de la cara exterior para que el bisel no dependa del tamaño
 * de la textura.
 * ============================================================================ */

import { describe, expect, it } from 'vitest';
import {
  BAND_RELIEF_HEIGHT_BLUR_PX,
  bandHeightFromLuminance,
  bandNormalFromHeight,
  bandReliefFromHeight,
} from '@/lib/band-relief';
import {
  IMPERIAL_BAND_AO_INTENSITY,
  IMPERIAL_BAND_HEIGHT_BLUR_PX,
  IMPERIAL_BAND_RELIEF_H,
  IMPERIAL_BAND_RELIEF_MM_PER_DEPTH,
  IMPERIAL_BAND_RELIEF_W,
  IMPERIAL_BAND_ROUGHNESS_SURFACE,
  IMPERIAL_BAND_STRIP_BOTTOM,
  IMPERIAL_BAND_STRIP_TOP,
  imperialBandReliefDepthMm,
} from '@/lib/imperial-band-engraving';
import { getProduct } from '@/lib/catalog';
import {
  imperialBandMetrics,
  imperialDimensions,
} from '@/three/imperial-builder';

const imperial = getProduct('imperial')!;

describe('Imperial — relieve de la banda', () => {
  it('compone la franja exterior a 2048×512 y la ubica en v=0.25…0.5', () => {
    expect([IMPERIAL_BAND_RELIEF_W, IMPERIAL_BAND_RELIEF_H]).toEqual([2048, 512]);
    expect([IMPERIAL_BAND_STRIP_TOP, IMPERIAL_BAND_STRIP_BOTTOM]).toEqual([0.5, 0.75]);
    expect(IMPERIAL_BAND_HEIGHT_BLUR_PX).toBeCloseTo(1.5, 6);
    expect(IMPERIAL_BAND_HEIGHT_BLUR_PX).toBe(BAND_RELIEF_HEIGHT_BLUR_PX);
  });

  it('invierte la luminancia: el trazo blanco se hunde y el negro es metal', () => {
    const rgba = new Uint8ClampedArray([
      255, 255, 255, 255,
      0, 0, 0, 255,
      255, 0, 0, 255,
    ]);
    const height = bandHeightFromLuminance(rgba);
    expect(height[0]).toBe(0);
    expect(height[4]).toBe(255);
    expect(height[8]).toBe(179); // 255 − 0.299 × 255
    expect(height[11]).toBe(255);
  });

  it('empaqueta AO en R y rugosidad en G con el valor del acabado', () => {
    const height = new Uint8ClampedArray([
      255, 255, 255, 255,
      0, 0, 0, 255,
    ]);
    const surface = IMPERIAL_BAND_ROUGHNESS_SURFACE.cincelado;
    const relief = bandReliefFromHeight(height, surface);
    expect(relief[0]).toBe(255); // superficie: AO sin oclusión
    expect(relief[1]).toBe(Math.round(surface * 255));
    expect(relief[2]).toBe(255); // B conserva la altura
    expect(relief[4]).toBe(0); // fondo hundido: AO oscuro
    expect(relief[5]).toBe(255); // fondo hundido: rugosidad máxima
    expect(relief[6]).toBe(0);
    expect(relief[3]).toBe(255);
    expect(relief[7]).toBe(255);
  });

  it('el acabado solo cambia contraste y opacidad, nunca el color', () => {
    expect(IMPERIAL_BAND_AO_INTENSITY.cincelado).toBeGreaterThan(
      IMPERIAL_BAND_AO_INTENSITY.relieve,
    );
    expect(IMPERIAL_BAND_ROUGHNESS_SURFACE.cincelado).toBeLessThan(
      IMPERIAL_BAND_ROUGHNESS_SURFACE.relieve,
    );
    for (const value of [
      ...Object.values(IMPERIAL_BAND_AO_INTENSITY),
      ...Object.values(IMPERIAL_BAND_ROUGHNESS_SURFACE),
    ]) {
      expect(value).toBeGreaterThan(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('genera un Normal Map neutro en una superficie lisa', () => {
    const flat = new Uint8ClampedArray(4 * 4 * 4).fill(255);
    const normal = bandNormalFromHeight(flat, 4, 4, 254, 16, 0.5);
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
    const normal = bandNormalFromHeight(px, 4, 3, 254, 16, 0);
    for (let i = 0; i < normal.length; i += 4) {
      expect(normal[i]).toBe(128);
      expect(normal[i + 1]).toBe(128);
      expect(normal[i + 2]).toBe(255);
    }
  });

  it('el slider de profundidad se traduce a mm visuales de referencia', () => {
    expect(IMPERIAL_BAND_RELIEF_MM_PER_DEPTH).toBe(25);
    expect(imperialBandReliefDepthMm(0.02)).toBeCloseTo(0.5, 6);
    expect(imperialBandReliefDepthMm(0.005)).toBeCloseTo(0.125, 6);
    expect(imperialBandReliefDepthMm(0.045)).toBeCloseTo(1.125, 6);
    expect(imperialBandReliefDepthMm(0.03)).toBeGreaterThan(
      imperialBandReliefDepthMm(0.02),
    );
    expect(imperialBandReliefDepthMm(Number.NaN)).toBeCloseTo(0.5, 6);
  });

  it('mide la cara exterior real de la banda para el Normal Map', () => {
    const dims = imperialDimensions(imperial, 95, 123);
    const metrics = imperialBandMetrics(dims);
    expect(metrics.circumferenceMm).toBeGreaterThan(300);
    expect(metrics.slantMm).toBeGreaterThan(10);
    expect(metrics.slantMm).toBeGreaterThanOrEqual(
      dims.bandTopY - dims.bandBottomY,
    );

    const bigger = imperialBandMetrics(imperialDimensions(imperial, 150, 180));
    expect(bigger.circumferenceMm).toBeGreaterThan(metrics.circumferenceMm);
    expect(bigger.slantMm).toBeGreaterThan(metrics.slantMm);
  });
});
