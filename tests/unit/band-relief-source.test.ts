/* ============================================================================
 * TESTS — NORMALIZACIÓN AUTOMÁTICA DE LA IMAGEN DE RELIEVE
 * ----------------------------------------------------------------------------
 * El compositor exige SIEMPRE trazo claro sobre negro opaco. Estos tests
 * cubren las dos ramas (con alfa / sin alfa) y el diagnóstico de bajo
 * contraste que consume la UI, más la polaridad del mapa de altura.
 * ============================================================================ */

import { describe, expect, it } from 'vitest';
import {
  BAND_LOW_CONTRAST_MIN_RATIO,
  bandHeightFromLuminance,
  normalizeBandSourcePixels,
  type BandSourceStats,
} from '@/lib/band-relief';

const W = 8;
const H = 4;

function emptyPixels(): Uint8ClampedArray {
  return new Uint8ClampedArray(W * H * 4);
}

function fill(
  px: Uint8ClampedArray,
  color: [number, number, number, number],
): void {
  for (let i = 0; i < px.length; i += 4) {
    px[i] = color[0];
    px[i + 1] = color[1];
    px[i + 2] = color[2];
    px[i + 3] = color[3];
  }
}

function pixel(
  px: Uint8ClampedArray,
  x: number,
  y: number,
): [number, number, number, number] {
  const i = (y * W + x) * 4;
  return [px[i]!, px[i + 1]!, px[i + 2]!, px[i + 3]!];
}

function setPixel(
  px: Uint8ClampedArray,
  x: number,
  y: number,
  color: [number, number, number, number],
): void {
  const i = (y * W + x) * 4;
  px[i] = color[0];
  px[i + 1] = color[1];
  px[i + 2] = color[2];
  px[i + 3] = color[3];
}

function paintStroke(px: Uint8ClampedArray, color: [number, number, number, number]): void {
  for (let y = 1; y <= 2; y++) {
    for (let x = 3; x <= 4; x++) setPixel(px, x, y, color);
  }
}

function expectLightStrokeOnBlack(
  px: Uint8ClampedArray,
  data: Uint8ClampedArray,
  stats: BandSourceStats,
): void {
  expect(stats.lowContrast).toBe(false);
  /* Fondo (metal liso) ⇒ negro opaco; trazo ⇒ claro. */
  expect(pixel(data, 0, 0)).toEqual([0, 0, 0, 255]);
  expect(pixel(data, 3, 1)[0]).toBeGreaterThan(200);
  expect(pixel(data, 3, 1)[3]).toBe(255);
  /* La salida es gris (solo importa la luminancia). */
  const [r, g, b] = pixel(data, 3, 1);
  expect(r).toBe(g);
  expect(g).toBe(b);
  /* Sin transparencia residual en ninguna rama. */
  expect(px.length).toBe(data.length);
  for (let i = 3; i < data.length; i += 4) expect(data[i]).toBe(255);
}

describe('normalización de la imagen fuente', () => {
  it('imagen OPACA con fondo claro y trazo oscuro ⇒ se invierte (trazo claro)', () => {
    const px = emptyPixels();
    fill(px, [255, 255, 255, 255]);
    paintStroke(px, [0, 0, 0, 255]);

    const { data, stats } = normalizeBandSourcePixels(px, W, H);
    expect(stats.hasAlpha).toBe(false);
    expect(stats.inverted).toBe(true);
    expect(stats.backgroundLuminance).toBeGreaterThan(128);
    expect(stats.opaqueRatio).toBe(1);
    expectLightStrokeOnBlack(px, data, stats);
  });

  it('imagen OPACA con fondo oscuro y trazo claro ⇒ se deja tal cual', () => {
    const px = emptyPixels();
    fill(px, [0, 0, 0, 255]);
    paintStroke(px, [255, 255, 255, 255]);

    const { data, stats } = normalizeBandSourcePixels(px, W, H);
    expect(stats.hasAlpha).toBe(false);
    expect(stats.inverted).toBe(false);
    expect(stats.backgroundLuminance).toBeLessThan(128);
    expectLightStrokeOnBlack(px, data, stats);
  });

  it('PNG con ALFA y trazo oscuro ⇒ compone sobre blanco e invierte', () => {
    const px = emptyPixels(); // transparente
    paintStroke(px, [0, 0, 0, 255]);

    const { data, stats } = normalizeBandSourcePixels(px, W, H);
    expect(stats.hasAlpha).toBe(true);
    expect(stats.inverted).toBe(true);
    expect(stats.averageLuminance).toBeLessThan(128);
    expectLightStrokeOnBlack(px, data, stats);
  });

  it('PNG con ALFA y trazo claro ⇒ compone directo sobre negro', () => {
    const px = emptyPixels(); // transparente
    paintStroke(px, [255, 255, 255, 255]);

    const { data, stats } = normalizeBandSourcePixels(px, W, H);
    expect(stats.hasAlpha).toBe(true);
    expect(stats.inverted).toBe(false);
    expect(stats.averageLuminance).toBeGreaterThanOrEqual(128);
    expectLightStrokeOnBlack(px, data, stats);
  });

  it('imagen casi plana ⇒ lowContrast (la UI avisa que no se va a notar)', () => {
    const px = emptyPixels();
    fill(px, [100, 100, 100, 255]);

    const { stats } = normalizeBandSourcePixels(px, W, H);
    expect(stats.contrastRatio).toBe(0);
    expect(stats.lowContrast).toBe(true);
  });

  it('el umbral de bajo contraste es el 1 % declarado', () => {
    expect(BAND_LOW_CONTRAST_MIN_RATIO).toBe(0.01);

    /* Un único píxel distinto sobre 32 (3.1 %) alcanza para no avisar. */
    const px = emptyPixels();
    fill(px, [0, 0, 0, 255]);
    setPixel(px, 0, 0, [255, 255, 255, 255]);
    expect(normalizeBandSourcePixels(px, W, H).stats.lowContrast).toBe(false);
  });

  it('sin píxeles ⇒ diagnóstico vacío y bajo contraste (nunca lanza)', () => {
    const { data, stats } = normalizeBandSourcePixels(new Uint8ClampedArray(0), 0, 0);
    expect(data.length).toBe(0);
    expect(stats.opaqueRatio).toBe(0);
    expect(stats.lowContrast).toBe(true);
  });
});

describe('polaridad del mapa de altura', () => {
  it('por defecto el blanco se hunde (bajo relieve)', () => {
    const white = new Uint8ClampedArray([255, 255, 255, 255]);
    const black = new Uint8ClampedArray([0, 0, 0, 255]);
    expect(bandHeightFromLuminance(white)[0]).toBe(0);
    expect(bandHeightFromLuminance(black)[0]).toBe(255);
  });

  it('invert = true sube el trazo (alto relieve)', () => {
    const white = new Uint8ClampedArray([255, 255, 255, 255]);
    const black = new Uint8ClampedArray([0, 0, 0, 255]);
    expect(bandHeightFromLuminance(white, true)[0]).toBe(255);
    expect(bandHeightFromLuminance(black, true)[0]).toBe(0);
  });
});
