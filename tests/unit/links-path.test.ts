/* ============================================================================
 * TESTS DEL SLUG PÚBLICO DEL TALLER
 * ----------------------------------------------------------------------------
 * La URL nueva es /v/{slug}/hecho-para-vos/{linkId}. Acá se fijan:
 *   · normalización de nombres comerciales (tildes, espacios, símbolos);
 *   · validación del slug guardado;
 *   · fallback `taller` cuando no hay nombre configurado;
 *   · armado del path y de la URL canónica sin tocar el dominio base.
 * ============================================================================ */

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WORKSHOP_SLUG,
  PUBLIC_LINK_SEGMENT,
  WORKSHOP_SLUG_MAX,
  normalizeWorkshopSlug,
  publicLinkPath,
  slugifyWorkshopName,
  workshopSlugOrFallback,
} from '@/lib/links/path';
import { canonicalLinkUrl } from '@/lib/links/states';

describe('slugifyWorkshopName', () => {
  it('pasa a minúsculas, quita tildes y separa palabras con guiones', () => {
    expect(slugifyWorkshopName('Taller Ñandú del Valle')).toBe('taller-nandu-del-valle');
    expect(slugifyWorkshopName('Etiqueta Árgenta')).toBe('etiqueta-argenta');
    expect(slugifyWorkshopName('  KHAN TANI  ')).toBe('khan-tani');
  });

  it('descarta símbolos, emojis y guiones repetidos', () => {
    expect(slugifyWorkshopName('¡Mates & Co.!')).toBe('mates-co');
    expect(slugifyWorkshopName('mate---artesanal')).toBe('mate-artesanal');
    expect(slugifyWorkshopName('🔥🔥')).toBe('');
  });

  it('respeta el tope de largo sin dejar un guion colgando', () => {
    const long = 'a'.repeat(WORKSHOP_SLUG_MAX + 20);
    const slug = slugifyWorkshopName(long);
    expect(slug).toHaveLength(WORKSHOP_SLUG_MAX);
    expect(slug.endsWith('-')).toBe(false);
  });

  it('valores no-string o vacíos ⇒ cadena vacía', () => {
    expect(slugifyWorkshopName(null)).toBe('');
    expect(slugifyWorkshopName(undefined)).toBe('');
    expect(slugifyWorkshopName('')).toBe('');
  });
});

describe('normalizeWorkshopSlug / fallback', () => {
  it('acepta la forma canónica y normaliza mayúsculas/espacios', () => {
    expect(normalizeWorkshopSlug('  Khan-Tani  ')).toBe('khan-tani');
    expect(normalizeWorkshopSlug('taller-2')).toBe('taller-2');
  });

  it('rechaza formas inválidas', () => {
    expect(normalizeWorkshopSlug('')).toBeNull();
    expect(normalizeWorkshopSlug('khan_tani')).toBeNull();
    expect(normalizeWorkshopSlug('-khan')).toBeNull();
    expect(normalizeWorkshopSlug('khan-')).toBeNull();
    expect(normalizeWorkshopSlug('a'.repeat(WORKSHOP_SLUG_MAX + 1))).toBeNull();
    expect(normalizeWorkshopSlug(null)).toBeNull();
  });

  it('sin nombre configurado usa `taller`', () => {
    expect(workshopSlugOrFallback(null)).toBe(DEFAULT_WORKSHOP_SLUG);
    expect(workshopSlugOrFallback('')).toBe('taller');
    expect(workshopSlugOrFallback('basura!!')).toBe('taller');
    expect(workshopSlugOrFallback('khantani')).toBe('khantani');
  });
});

describe('publicLinkPath / canonicalLinkUrl', () => {
  it('arma el path fijo con el slug y el linkId canónico', () => {
    expect(PUBLIC_LINK_SEGMENT).toBe('hecho-para-vos');
    expect(publicLinkPath('3A8F9B', 'khantani')).toBe('/v/khantani/hecho-para-vos/3a8f9b');
    expect(publicLinkPath('3a8f9b')).toBe('/v/taller/hecho-para-vos/3a8f9b');
    expect(publicLinkPath('3a8f9b', 'Nombre Inválido')).toBe(
      '/v/taller/hecho-para-vos/3a8f9b',
    );
  });

  it('la URL canónica conserva el origin base y aplica el slug', () => {
    expect(canonicalLinkUrl('3a8f9b', 'https://yunquedeideas.app/', 'khantani')).toBe(
      'https://yunquedeideas.app/v/khantani/hecho-para-vos/3a8f9b',
    );
    expect(canonicalLinkUrl('3a8f9b', 'http://localhost:3000', null)).toBe(
      'http://localhost:3000/v/taller/hecho-para-vos/3a8f9b',
    );
  });
});
