/* ============================================================================
 * TESTS POSICIÓN 10A — MODO CLIENTE (ÚNICA FUENTE:
 * spec_ficha_comercial_interactiva_shareable_link.md §4/§6 + spec_usuario R5):
 * · código de aprobación EXACTO `APROBADA-{VARIANTE}-{LINKID}` (fallback sin
 *   WhatsApp, evento registrado igual, R6);
 * · texto wa.me de aprobación nombrando la opción EXACTA (R6);
 * · buildPublicView: re-arbitra los contratos del payload (fracción→%,
 *   módulo 360, labels ≤40, model fallback camionero QA, diámetros saneados),
 *   gating por asset ausente (variante deshabilitada, §6) y compat legacy 1:1.
 * Módulos PUROS: sin DB, sin envs, sin canvas.
 * ============================================================================ */

import { describe, expect, it } from 'vitest';
import { BRAND_NAME } from '@/lib/brand';
import { buildPublicView } from '@/lib/links/view-shape';
import { approvalCode, whatsappApprovalHref, whatsappApprovalText } from '@/lib/links/states';
import { LINK_LABEL_MAX, LINK_SCHEMA_VERSION, type LinkPayload } from '@/lib/links/payload';
import {
  DEFAULT_IMPERIAL_BAND_DESIGN,
  DEFAULT_IMPERIAL_BODY_DESIGN,
} from '@/lib/imperial-design';
import { DEFAULT_TORPEDO_BODY_DESIGN } from '@/lib/torpedo-design';

/* ── Specs ejemplo freezer del payload v2 (idéntica a la que congela el POST) ── */
function payloadFixture(overrides?: Partial<LinkPayload>): LinkPayload {
  return {
    schemaVersion: LINK_SCHEMA_VERSION,
    linkId: '3a8f9b',
    createdAt: '2026-01-01T00:00:00.000Z',
    expiresAt: '2026-01-31T00:00:00.000Z',
    workshop: { name: 'Taller Karina', logoUrl: null, whatsapp: '5491100000000' },
    mateConfig: {
      model: 'imperial',
      extDiameter: 135,
      intDiameter: 108,
      metal: 'bronce',
      virolaColor: null,
      topFaceColor: null,
      cupMaterial: 'algarrobo',
      cupColor: null,
    },
    variants: [
      {
        id: 'A',
        label: 'Bandera Titular',
        assetUrl: 'https://cdn.example.com/link-assets/3a8f9b/design.png',
        scale: 0.925,
        rotation: 10,
        mirror: false,
        risk: null,
      },
      {
        id: 'B',
        label: 'Bandera Suplente',
        assetUrl: '', // sin asset ⇒ variante deshabilitada (§6), A/C siguen
        scale: 1.05,
        rotation: 370, // módulo 360 ⇒ 10°
        mirror: true,
        risk: null,
      },
    ],
    ...overrides,
  };
}

describe('R5 (spec usuario) — código de aprobación sin WhatsApp', () => {
  it('formato EXACTO APROBADA-{VARIANTE}-{LINKID} en mayúsculas (ej. APROBADA-B-3A8F9B)', () => {
    expect(approvalCode('3a8f9b', 'B')).toBe('APROBADA-B-3A8F9B');
    expect(approvalCode('a1b2c3', 'C')).toBe('APROBADA-C-A1B2C3');
  });
});

describe('R6 — cierre por WhatsApp nombrando la opción EXACTA', () => {
  it('el texto incluye el label congelado, jamás una etiqueta genérica', () => {
    const text = whatsappApprovalText('https://yunquedeideas.app/v/3a8f9b', 'Bandera Titular');
    expect(text).toContain('Bandera Titular');
    expect(text).toContain('https://yunquedeideas.app/v/3a8f9b');
  });

  it('wa.me con SOLO dígitos y texto URL-encodeado (E.164 con + se pelan símbolos)', () => {
    const href = whatsappApprovalHref('+54 9 11 5555-0000', 'https://yunquedeideas.app/v/3a8f9b', 'Opción X');
    expect(href).toContain('https://wa.me/5491155550000?text=');
    expect(href).toContain(encodeURIComponent('"Opción X"'));
  });

  it('aprobación sin número válido ⇒ null (nunca wa.me inválido; el share ya no depende del Perfil)', () => {
    expect(whatsappApprovalHref(null, 'https://yunquedeideas.app/v/3a8f9b', 'Opción A')).toBeNull();
    expect(whatsappApprovalHref('+123', 'https://yunquedeideas.app/v/3a8f9b', 'Opción A')).toBeNull();
  });
});

describe('buildPublicView — re-arbitra los contratos del payload (§6/QA1)', () => {
  it('versión 2: fracción→%, módulo 360, espejo y gating por asset ausente', () => {
    const view = buildPublicView(payloadFixture());
    expect(view.linkId).toBe('3a8f9b');
    expect(view.mate.modelId).toBe('imperial');
    expect(view.mate.extDiameter).toBe(135);
    expect(view.mate.intDiameter).toBe(108);

    const [a, b] = view.variants;
    expect(a.scalePct).toBe(92.5); // fracción 0.925 ⇒ 92.5% canónico
    expect(a.rotationDeg).toBe(10);
    expect(a.mirror).toBe(false);
    expect(a.healthy).toBe(true);

    expect(b.healthy).toBe(false); // sin assetUrl ⇒ "no disponible"
    expect(b.scalePct).toBe(105); // 1.05 ⇒ 105%
    expect(b.rotationDeg).toBe(10); // 370 ⇒ módulo 360
    expect(b.mirror).toBe(true);
  });

  it('model desconocido ⇒ camionero (QA/R4); diámetros basura ⇒ defaults geométricos', () => {
    const view = buildPublicView(
      payloadFixture({
        mateConfig: {
          model: 'imperial-x-desconocido',
          extDiameter: -5,
          intDiameter: 99999, // hueco ≥ corona: imposible
          metal: '',
          virolaColor: 'no-es-hex',
          topFaceColor: null,
          cupMaterial: '',
          cupColor: null,
        },
      }),
    );
    expect(view.mate.modelId).toBe('camionero');
    expect(view.mate.extDiameter).toBe(123);
    expect(view.mate.intDiameter).toBe(95);
    expect(view.mate.metal).toBe('alpaca'); // preset vacío ⇒ default
    expect(view.mate.cupMaterial).toBe('algarrobo');
    expect(view.mate.virolaColor).toBeNull();
  });

  it('labels >40 llegan truncados ▬mismos del payload (normalizeVariantLabel)', () => {
    const longLabel = 'B'.repeat(80);
    const view = buildPublicView(
      payloadFixture({
        variants: [
          {
            id: 'A',
            label: longLabel,
            assetUrl: 'https://cdn.example.com/x.png',
            scale: 1,
            rotation: 0,
            mirror: false,
            risk: null,
          },
        ],
      }),
    );
    expect(view.variants[0].label.length).toBeLessThanOrEqual(LINK_LABEL_MAX);
  });

  it('quirk legacy 1:1 (schemaVersion ≤1 + textureDataUrl) ⇒ UNA variante A', () => {
    const view = buildPublicView({
      schemaVersion: 1,
      linkId: 'zz9w8x',
      mateModel: 'imperial',
      extDiameter: 99,
      intDiameter: 76,
      metalPreset: 'bronce',
      virolaColor: null,
      bodyPreset: 'algarrobo',
      bodyColor: null,
      textureDataUrl: 'data:image/png;base64,QUJD',
    });
    expect(view.mate.modelId).toBe('imperial');
    expect(view.workshop.whatsapp).toBeNull(); // legacy no congelaba branding
    expect(view.variants.length).toBe(1);
    expect(view.variants[0].id).toBe('A');
    expect(view.variants[0].healthy).toBe(true);
    expect(view.variants[0].assetUrl.startsWith('data:image/')).toBe(true);
    expect(view.variants[0].scalePct).toBe(100); // legacy: sin config por variante
  });

  it('jsonb basura ⇒ vista vacía polite (sin variantes útiles, nunca lanza)', () => {
    const view = buildPublicView(null);
    // ruta legacy tolerante: UNA variante 'A' sin asset ⇒ deshabilitada (healthy false)
    expect(view.variants.length).toBe(1);
    expect(view.variants[0].healthy).toBe(false);
    expect(view.workshop.whatsapp).toBeNull();

    const broken = buildPublicView({ variants: [{ id: 'Z' }], workshop: undefined } as unknown);
    expect(broken.workshop.name).toBe(BRAND_NAME); // fallback de plataforma, nunca vacío
    expect(broken.variants.filter((v) => v.healthy).length).toBe(0);
  });

  it('variantes inválidas (id inexistente/duplicado) se caen del visor', () => {
    const view = buildPublicView(
      payloadFixture({
        variants: [
          { id: 'A', label: 'X', assetUrl: 'https://cdn.example.com/a.png', scale: 1, rotation: 0, mirror: false, risk: null },
          { id: 'A', label: 'dup', assetUrl: 'https://cdn.example.com/b.png', scale: 1, rotation: 0, mirror: false, risk: null },
          { id: 'Z', label: 'rota', assetUrl: 'https://cdn.example.com/z.png', scale: 1, rotation: 0, mirror: false, risk: null },
        ],
      } as unknown as Partial<LinkPayload>),
    );
    expect(view.variants.map((v) => v.id)).toEqual(['A']);
  });
});

describe('Imperial en el link — cuerpo y banda congelados (retrocompatible)', () => {
  function imperialPayload(overrides?: {
    body?: unknown;
    band?: unknown;
    model?: string;
  }): LinkPayload {
    const base = payloadFixture();
    return {
      ...base,
      mateConfig: {
        ...base.mateConfig,
        model: overrides?.model ?? 'imperial',
        imperialBody:
          overrides?.body === undefined
            ? {
                assetUrl: 'https://cdn.example.com/link-assets/3a8f9b/body-design.png',
                config: { ...DEFAULT_IMPERIAL_BODY_DESIGN },
              }
            : (overrides.body as LinkPayload['mateConfig']['imperialBody']),
        imperialBand:
          overrides?.band === undefined
            ? {
                assetUrl: 'https://cdn.example.com/link-assets/3a8f9b/band-design.png',
                config: { ...DEFAULT_IMPERIAL_BAND_DESIGN },
              }
            : (overrides.band as LinkPayload['mateConfig']['imperialBand']),
      },
    };
  }

  it('v2: URL + ajustes normalizados viajan a la vista del cliente', () => {
    const view = buildPublicView(
      imperialPayload({
        body: {
          assetUrl: 'https://cdn.example.com/body.png',
          config: {
            mode: 'mosaico',
            blendPct: 99, // clamp 35
            offsetXDeg: -999, // clamp −180
            offsetYPct: 999, // clamp 60
            scalePct: 175, // paso 5 ⇒ 175
            rotationDeg: 45.7, // paso 1 ⇒ 46
            mirror: true,
            finish: 'claro',
          },
        },
        band: {
          assetUrl: 'https://cdn.example.com/band.png',
          config: { mirror: true, repeat: 99, depth: 0.049, finish: 'relieve' },
        },
      }),
    );

    expect(view.mate.imperialBody).toEqual({
      assetUrl: 'https://cdn.example.com/body.png',
      config: {
        mode: 'mosaico',
        blendPct: 35,
        offsetXDeg: -180,
        offsetYPct: 60,
        scalePct: 175,
        rotationDeg: 46,
        mirror: true,
        depth: 0.026,
        finish: 'claro',
      },
    });
    expect(view.mate.imperialBand).toEqual({
      assetUrl: 'https://cdn.example.com/band.png',
      config: { mirror: true, repeat: 8, depth: 0.045, finish: 'relieve', invert: false },
    });
  });

  it('acepta la variante sin redonditos y conserva cuerpo y banda congelados', () => {
    const view = buildPublicView(
      imperialPayload({ model: 'imperial-base-metalica-sin-redonditos' }),
    );
    expect(view.mate.modelId).toBe('imperial-base-metalica-sin-redonditos');
    expect(view.mate.extDiameter).toBe(135);
    expect(view.mate.intDiameter).toBe(108);
    expect(view.mate.imperialBody).not.toBeNull();
    expect(view.mate.imperialBand).not.toBeNull();
  });

  it('sin URL válida o con config basura ⇒ null / defaults (nunca lanza)', () => {
    const sinUrl = buildPublicView(
      imperialPayload({ body: { assetUrl: 'data:image/png;base64,AAAA' }, band: null }),
    );
    expect(sinUrl.mate.imperialBody).toBeNull();
    expect(sinUrl.mate.imperialBand).toBeNull();

    const basura = buildPublicView(
      imperialPayload({
        body: { assetUrl: 'https://cdn.example.com/body.png', config: 'roto' },
        band: { assetUrl: 'https://cdn.example.com/band.png', config: null },
      }),
    );
    expect(basura.mate.imperialBody?.config).toEqual(DEFAULT_IMPERIAL_BODY_DESIGN);
    expect(basura.mate.imperialBand?.config).toEqual(DEFAULT_IMPERIAL_BAND_DESIGN);
  });

  it('payload previo (sin bloques) y modelo no Imperial ⇒ null (compat 1:1)', () => {
    const anterior = buildPublicView(payloadFixture()); // sin imperialBody/Band
    expect(anterior.mate.imperialBody).toBeNull();
    expect(anterior.mate.imperialBand).toBeNull();

    const camionero = buildPublicView(imperialPayload({ model: 'camionero' }));
    expect(camionero.mate.imperialBody).toBeNull();
    expect(camionero.mate.imperialBand).toBeNull();

    const legacy = buildPublicView({
      schemaVersion: 1,
      mateModel: 'imperial',
      textureDataUrl: 'data:image/png;base64,QUJD',
    });
    expect(legacy.mate.imperialBody).toBeNull();
    expect(legacy.mate.imperialBand).toBeNull();
  });
});

describe('Torpedo en el link — cuerpo congelado (retrocompatible)', () => {
  function torpedoPayload(overrides?: {
    body?: unknown;
    model?: string;
    band?: unknown;
  }): LinkPayload {
    const base = payloadFixture();
    return {
      ...base,
      mateConfig: {
        ...base.mateConfig,
        model: overrides?.model ?? 'torpedo',
        extDiameter: 135, // ignorado: el Torpedo usa su cota fija
        intDiameter: 108,
        torpedoBody:
          overrides?.body === undefined
            ? {
                assetUrl: 'https://cdn.example.com/link-assets/3a8f9b/torpedo-body.png',
                config: { ...DEFAULT_TORPEDO_BODY_DESIGN },
              }
            : (overrides.body as LinkPayload['mateConfig']['torpedoBody']),
        torpedoBand:
          overrides?.band === undefined
            ? { config: { invert: false } }
            : (overrides.band as LinkPayload['mateConfig']['torpedoBand']),
      },
    };
  }

  it('v2: URL + ajustes normalizados viajan a la vista y mandan las cotas fijas', () => {
    const view = buildPublicView(
      torpedoPayload({
        body: {
          assetUrl: 'https://cdn.example.com/torpedo-body.png',
          config: {
            mode: 'mosaico',
            blendPct: 99, // clamp 35
            offsetXDeg: -999, // clamp −180
            offsetYPct: 999, // clamp 60
            scalePct: 175,
            rotationDeg: 45.7, // paso 1 ⇒ 46
            mirror: true,
            finish: 'claro',
          },
        },
      }),
    );

    expect(view.mate.modelId).toBe('torpedo');
    expect(view.mate.extDiameter).toBe(90);
    expect(view.mate.intDiameter).toBe(64);
    expect(view.mate.torpedoBody).toEqual({
      assetUrl: 'https://cdn.example.com/torpedo-body.png',
      config: {
        mode: 'mosaico',
        blendPct: 35,
        offsetXDeg: -180,
        offsetYPct: 60,
        scalePct: 175,
        rotationDeg: 46,
        mirror: true,
        depth: 0.026,
        finish: 'claro',
      },
    });
  });

  it('acepta la variante sin redonditos y conserva las cotas fijas', () => {
    const view = buildPublicView(
      torpedoPayload({ model: 'torpedo-base-metalica-sin-redonditos' }),
    );
    expect(view.mate.modelId).toBe('torpedo-base-metalica-sin-redonditos');
    expect(view.mate.extDiameter).toBe(90);
    expect(view.mate.intDiameter).toBe(64);
    expect(view.mate.torpedoBody).not.toBeNull();
  });

  it('sin URL válida o con config basura ⇒ null / defaults (nunca lanza)', () => {
    const sinUrl = buildPublicView(
      torpedoPayload({ body: { assetUrl: 'data:image/png;base64,AAAA' } }),
    );
    expect(sinUrl.mate.torpedoBody).toBeNull();

    const basura = buildPublicView(
      torpedoPayload({
        body: { assetUrl: 'https://cdn.example.com/body.png', config: 'roto' },
      }),
    );
    expect(basura.mate.torpedoBody?.config).toEqual(DEFAULT_TORPEDO_BODY_DESIGN);
  });

  it('payload previo o modelo ajeno ⇒ null (compat 1:1)', () => {
    const anterior = buildPublicView(payloadFixture());
    expect(anterior.mate.torpedoBody).toBeNull();
    expect(anterior.mate.torpedoBand).toBeNull();

    const imperial = buildPublicView(torpedoPayload({ model: 'imperial' }));
    expect(imperial.mate.torpedoBody).toBeNull();
    expect(imperial.mate.torpedoBand).toBeNull();

    const legacy = buildPublicView({
      schemaVersion: 1,
      mateModel: 'torpedo',
      textureDataUrl: 'data:image/png;base64,QUJD',
    });
    expect(legacy.mate.torpedoBody).toBeNull();
    expect(legacy.mate.torpedoBand).toBeNull();
  });

  it('la polaridad de la banda viaja; el assetUrl viejo se ignora', () => {
    const view = buildPublicView(
      torpedoPayload({
        band: {
          assetUrl: 'https://cdn.example.com/torpedo-band.png',
          config: { invert: true },
        },
      }),
    );
    expect(view.mate.torpedoBand).toEqual({ invert: true });

    const sinBand = buildPublicView(torpedoPayload({ band: null }));
    expect(sinBand.mate.torpedoBand).toBeNull();

    const basura = buildPublicView(torpedoPayload({ band: { config: 'roto' } }));
    expect(basura.mate.torpedoBand).toEqual({ invert: false });
  });
});

