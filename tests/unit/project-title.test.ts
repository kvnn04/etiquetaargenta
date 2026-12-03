import { describe, expect, it } from 'vitest';
import {
  PROJECT_TITLE_MAX,
  defaultProjectTitle,
  normalizeProjectTitle,
} from '@/lib/projects/title';

/* =====================================================================
 * Título editable del proyecto: default «Producto · DD/MM», normalizado
 * compartido por el editor, «Mis enlaces» y la API.
 * ===================================================================== */

describe('normalizeProjectTitle', () => {
  it('colapsa espacios, recorta bordes y respeta el tope de 80', () => {
    expect(normalizeProjectTitle('  Mate   camionero  ')).toBe('Mate camionero');
    expect(normalizeProjectTitle('a'.repeat(120))).toHaveLength(PROJECT_TITLE_MAX);
    expect(PROJECT_TITLE_MAX).toBe(80);
  });

  it('vacío, solo espacios o no-string ⇒ null', () => {
    expect(normalizeProjectTitle('   ')).toBeNull();
    expect(normalizeProjectTitle('')).toBeNull();
    expect(normalizeProjectTitle(null)).toBeNull();
    expect(normalizeProjectTitle(42)).toBeNull();
  });
});

describe('defaultProjectTitle', () => {
  it('usa «Producto · DD/MM» con la fecha argentina', () => {
    const now = Date.UTC(2026, 11, 3, 15, 0, 0); // 03-dic 12:00 ART
    expect(defaultProjectTitle('camionero', now)).toBe('Camionero · 03/12');
    expect(defaultProjectTitle('imperial', now)).toBe('Imperial · 03/12');
  });

  it('cruza el día en America/Argentina/Buenos_Aires (UTC-3)', () => {
    // 04-dic 02:30 UTC = 03-dic 23:30 ART
    expect(defaultProjectTitle('camionero', Date.UTC(2026, 11, 4, 2, 30))).toBe(
      'Camionero · 03/12',
    );
    // 04-dic 04:00 UTC = 04-dic 01:00 ART
    expect(defaultProjectTitle('camionero', Date.UTC(2026, 11, 4, 4, 0))).toBe(
      'Camionero · 04/12',
    );
  });

  it('producto desconocido cae al mate por defecto (nunca rompe)', () => {
    const now = Date.UTC(2026, 11, 3, 15, 0, 0);
    expect(defaultProjectTitle('no-existe', now)).toBe('Camionero · 03/12');
  });
});
