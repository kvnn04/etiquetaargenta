import { describe, expect, it } from 'vitest';
import {
  LEATHER_BODY_BUMP_SCALE_FACTOR,
  LEATHER_BODY_GRAIN_AMPLITUDE,
} from '@/lib/leather-engraving';
import {
  LEATHER_GRAIN_BUMP_SCALE,
  LEATHER_GRAIN_REPEAT_X,
  LEATHER_GRAIN_REPEAT_Y,
} from '@/three/leather-body-material';

/* =====================================================================
 * Cuerpo de cuero compartido — Imperial y Torpedo.
 * El relieve del prototipo es fino: si se sube el grano o el bump, la
 * superficie negra se ve como una mancha borrosa en vez de cuero.
 * ===================================================================== */

describe('cuerpo de cuero compartido', () => {
  it('conserva el grano y el bump adimensional del prototipo', () => {
    expect(LEATHER_BODY_GRAIN_AMPLITUDE).toBe(0.45);
    expect(LEATHER_BODY_BUMP_SCALE_FACTOR).toBe(1.65);
  });

  it('repite el grano 6×4 y usa el bumpScale suave del HTML', () => {
    expect(LEATHER_GRAIN_REPEAT_X).toBe(6);
    expect(LEATHER_GRAIN_REPEAT_Y).toBe(4);
    expect(LEATHER_GRAIN_BUMP_SCALE).toBe(0.006);
  });
});
