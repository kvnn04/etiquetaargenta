import { describe, expect, it } from 'vitest';
import {
  LINK_TITLE_MAX,
  defaultLinkTitle,
  normalizeLinkTitle,
} from '@/lib/links/title';

/* =====================================================================
 * Título propio de cada enlace: normalización compartida con la API y
 * nombre sugerido por versión (v1 = proyecto; v2+ = «proyecto · vN»).
 * ===================================================================== */

describe('normalizeLinkTitle', () => {
  it('colapsa espacios, recorta bordes y respeta el tope de 80', () => {
    expect(normalizeLinkTitle('  Regalo   para Ana  ')).toBe('Regalo para Ana');
    expect(normalizeLinkTitle('a'.repeat(120))).toHaveLength(LINK_TITLE_MAX);
    expect(LINK_TITLE_MAX).toBe(80);
  });

  it('vacío, solo espacios o no-string ⇒ null', () => {
    expect(normalizeLinkTitle('   ')).toBeNull();
    expect(normalizeLinkTitle('')).toBeNull();
    expect(normalizeLinkTitle(null)).toBeNull();
    expect(normalizeLinkTitle(42)).toBeNull();
  });
});

describe('defaultLinkTitle', () => {
  it('la primera versión usa el título del proyecto', () => {
    expect(defaultLinkTitle('Camionero · 03/12', 1)).toBe('Camionero · 03/12');
    expect(defaultLinkTitle('  Camionero  ', 0)).toBe('Camionero');
  });

  it('las versiones siguientes agregan el sufijo «· vN»', () => {
    expect(defaultLinkTitle('Camionero · 03/12', 2)).toBe('Camionero · 03/12 · v2');
    expect(defaultLinkTitle('Camionero · 03/12', 10)).toBe('Camionero · 03/12 · v10');
  });

  it('sin título de proyecto cae a «Propuesta»', () => {
    expect(defaultLinkTitle('   ', 1)).toBe('Propuesta');
    expect(defaultLinkTitle('', 3)).toBe('Propuesta · v3');
  });

  it('nunca supera el tope de 80 al agregar el sufijo', () => {
    const title = defaultLinkTitle('a'.repeat(120), 2);
    expect(title).toHaveLength(LINK_TITLE_MAX);
    expect(title.endsWith(' · v2')).toBe(true);
  });
});
