/* ============================================================================
 * TESTS — DISEÑOS IMPERIAL (cuerpo de cuero + banda metálica)
 * ----------------------------------------------------------------------------
 * Cubren lo contractual: defaults/normalización tolerante del jsonb, setters
 * que marcan dirty, assets de SESIÓN que nunca viajan al snapshot y restore
 * que limpia las imágenes conservando los ajustes.
 * ============================================================================ */

import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_IMPERIAL_BAND_DESIGN,
  DEFAULT_IMPERIAL_BODY_DESIGN,
  normalizeImperialBandDesign,
  normalizeImperialBodyDesign,
  type ImperialDesignAsset,
} from '@/lib/imperial-design';
import { useEditorStore, snapshotOf } from '@/lib/store/editor';
import { defaultSnapshot, normalizeState } from '@/lib/projects/persistence';

function fakeBodyAsset(): ImperialDesignAsset {
  return { canvas: {} as HTMLCanvasElement, name: 'cuerpo.svg', kind: 'svg' };
}

function fakeBandAsset(): ImperialDesignAsset {
  return { canvas: {} as HTMLCanvasElement, name: 'banda.png', kind: 'png' };
}

beforeEach(() => {
  useEditorStore.getState().restoreState(defaultSnapshot(), null);
});

describe('defaults y normalización', () => {
  it('el snapshot por defecto incluye ambos diseños con sus valores canónicos', () => {
    const snap = defaultSnapshot();
    expect(snap.imperialBody).toEqual(DEFAULT_IMPERIAL_BODY_DESIGN);
    expect(snap.imperialBand).toEqual(DEFAULT_IMPERIAL_BAND_DESIGN);
  });

  it('cuerpo: basura ⇒ defaults; valores fuera de rango ⇒ clamp + paso', () => {
    expect(normalizeImperialBodyDesign(null)).toEqual(DEFAULT_IMPERIAL_BODY_DESIGN);
    expect(normalizeImperialBodyDesign('roto')).toEqual(DEFAULT_IMPERIAL_BODY_DESIGN);

    const normalized = normalizeImperialBodyDesign({
      mode: 'inventado',
      blendPct: 99,
      offsetXDeg: -999,
      offsetYPct: 999,
      scalePct: 181,
      rotationDeg: 45.7,
      mirror: 'sí',
      depth: 0.049,
      finish: 'otro',
    });
    expect(normalized).toEqual({
      mode: 'wrap360',
      blendPct: 35,
      offsetXDeg: -180,
      offsetYPct: 60,
      scalePct: 180,
      rotationDeg: 46,
      mirror: false,
      depth: 0.045,
      finish: 'bajorrelieve',
    });
  });

  it('banda: repeat [1,8], depth paso 0.005 y acabados válidos', () => {
    expect(normalizeImperialBandDesign(undefined)).toEqual(DEFAULT_IMPERIAL_BAND_DESIGN);

    expect(
      normalizeImperialBandDesign({
        mirror: true,
        repeat: 99,
        depth: 0.049,
        finish: 'relieve',
      }),
    ).toEqual({ mirror: true, repeat: 8, depth: 0.045, finish: 'relieve', invert: false });

    expect(normalizeImperialBandDesign({ repeat: 0, depth: 0.012, finish: 'x' })).toEqual({
      mirror: false,
      repeat: 1,
      depth: 0.01,
      finish: 'cincelado',
      invert: false,
    });
  });

  it('normalizeState conserva y sanea los ajustes del jsonb', () => {
    const state = normalizeState({
      mateModel: 'imperial',
      imperialBody: { mode: 'mosaico', scalePct: 150, blendPct: 12 },
      imperialBand: { repeat: 4, depth: 0.03 },
    });
    expect(state.imperialBody.mode).toBe('mosaico');
    expect(state.imperialBody.scalePct).toBe(150);
    expect(state.imperialBody.blendPct).toBe(12);
    expect(state.imperialBand.repeat).toBe(4);
    expect(state.imperialBand.depth).toBe(0.03);
  });
});

describe('store: ajustes persisten, imágenes son de sesión', () => {
  it('setImperialBodyDesign/setImperialBandDesign marcan dirty', () => {
    useEditorStore.getState().setImperialBodyDesign({ mode: 'logo', scalePct: 160 });
    expect(useEditorStore.getState().imperialBody.mode).toBe('logo');
    expect(useEditorStore.getState().imperialBody.scalePct).toBe(160);
    expect(useEditorStore.getState().dirty).toBe(true);

    useEditorStore.getState().markSaved('2026-01-01T00:00:00.000Z', 'p1');
    useEditorStore.getState().setImperialBandDesign({ repeat: 6 });
    expect(useEditorStore.getState().imperialBand.repeat).toBe(6);
    expect(useEditorStore.getState().dirty).toBe(true);
  });

  it('snapshotOf incluye los ajustes y JAMÁS los assets de sesión', () => {
    useEditorStore.getState().setImperialBodyDesign({ finish: 'claro' });
    useEditorStore.getState().setImperialBandDesign({ mirror: true });
    useEditorStore.getState().loadImperialBodyAsset(fakeBodyAsset());
    useEditorStore.getState().loadImperialBandAsset(fakeBandAsset());

    const snap = snapshotOf(useEditorStore.getState());
    expect(snap.imperialBody.finish).toBe('claro');
    expect(snap.imperialBand.mirror).toBe(true);
    expect('imperialBodyAsset' in snap).toBe(false);
    expect('imperialBandAsset' in snap).toBe(false);
  });

  it('cargar imágenes no marca dirty; restore las limpia y conserva ajustes', () => {
    const dirtyBefore = useEditorStore.getState().dirty;
    useEditorStore.getState().loadImperialBodyAsset(fakeBodyAsset());
    useEditorStore.getState().loadImperialBandAsset(fakeBandAsset());
    expect(useEditorStore.getState().dirty).toBe(dirtyBefore);

    useEditorStore.getState().setImperialBodyDesign({ mode: 'mosaico' });
    useEditorStore.getState().restoreState(
      { ...defaultSnapshot(), imperialBody: { ...DEFAULT_IMPERIAL_BODY_DESIGN, mode: 'mosaico' } },
      null,
    );
    expect(useEditorStore.getState().imperialBodyAsset).toBeNull();
    expect(useEditorStore.getState().imperialBandAsset).toBeNull();
    expect(useEditorStore.getState().imperialBody.mode).toBe('mosaico');
  });
});
