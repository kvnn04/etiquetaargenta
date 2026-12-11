import { describe, expect, it } from 'vitest';
import {
  LEATHER_BODY_AO_BLUR_PX,
  LEATHER_BODY_BEVEL_BLUR_PX,
  LEATHER_BODY_BUMP_SCALE_FACTOR,
  LEATHER_BODY_GRAIN_AMPLITUDE,
  LEATHER_BODY_NORMAL_STRENGTH_PER_DEPTH,
  leatherNormalFromHeight,
} from '@/lib/leather-engraving';
import {
  LEATHER_BODY_ENV_MAP_INTENSITY,
  LEATHER_BODY_NORMAL_SCALE,
  LEATHER_GRAIN_BUMP_SCALE,
  LEATHER_GRAIN_REPEAT_X,
  LEATHER_GRAIN_REPEAT_Y,
} from '@/three/leather-body-material';

/* =====================================================================
 * Cuerpo de cuero compartido — Imperial y Torpedo.
 * El relieve del prototipo es fino: el grano sube al doble y el bisel se
 * afina para que la superficie negra se lea nítida y texturada, nunca como
 * una mancha borrosa.
 * ===================================================================== */

describe('cuerpo de cuero compartido', () => {
  it('duplica el grano y afina el bisel sin abandonar el bump del prototipo', () => {
    expect(LEATHER_BODY_GRAIN_AMPLITUDE).toBe(0.9);
    expect(LEATHER_BODY_BUMP_SCALE_FACTOR).toBe(1.65);
    expect(LEATHER_BODY_BEVEL_BLUR_PX).toBe(0.6);
    expect(LEATHER_BODY_AO_BLUR_PX).toBe(2);
  });

  it('aísla el cuero del IBL y conserva el normal map a escala 1', () => {
    expect(LEATHER_BODY_ENV_MAP_INTENSITY).toBe(0.08);
    expect(LEATHER_BODY_NORMAL_SCALE).toBe(1);
    expect(LEATHER_BODY_NORMAL_STRENGTH_PER_DEPTH).toBeGreaterThan(0);
  });

  it('repite el grano 6×4 y usa el bumpScale suave del HTML', () => {
    expect(LEATHER_GRAIN_REPEAT_X).toBe(6);
    expect(LEATHER_GRAIN_REPEAT_Y).toBe(4);
    expect(LEATHER_GRAIN_BUMP_SCALE).toBe(0.006);
  });

  it('genera un normal map neutro para una altura plana', () => {
    const width = 4;
    const heightPx = 4;
    const flat = new Uint8ClampedArray(width * heightPx * 4);
    for (let i = 0; i < flat.length; i += 4) {
      flat[i] = 255;
      flat[i + 1] = 255;
      flat[i + 2] = 255;
      flat[i + 3] = 255;
    }

    const normal = leatherNormalFromHeight(flat, width, heightPx, 2.3);
    for (let i = 0; i < normal.length; i += 4) {
      expect([normal[i], normal[i + 1], normal[i + 2], normal[i + 3]]).toEqual([
        128, 128, 255, 255,
      ]);
    }
  });
});
