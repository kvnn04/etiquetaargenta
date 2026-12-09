/* ============================================================================
 * RUTA PÚBLICA DEL ENLACE — slug del taller + segmento fijo
 * ----------------------------------------------------------------------------
 * Formato canónico:
 *   /v/{workshopSlug}/hecho-para-vos/{linkId}
 *
 * `workshopSlug` es el nombre comercial del taller en formato URL. La DB lo
 * mantiene único (migración 0015) y asigna `taller`, `taller-2`… cuando no hay
 * nombre comercial; este módulo cae a `taller` si el dato falta (migración
 * pendiente o fila sin slug).
 *
 * Módulo PURO: lo usan server y cliente. No toca el dominio base.
 * ============================================================================ */

import { PUBLIC_LINK_PATH, canonicalizeLinkId } from '@/lib/links/identity';

/** Segmento fijo previo al linkId (requisito de producto). */
export const PUBLIC_LINK_SEGMENT = 'hecho-para-vos';

/** Slug por defecto cuando el taller no tiene nombre comercial configurado. */
export const DEFAULT_WORKSHOP_SLUG = 'taller';

/** Largo máximo del slug (el mismo tope que aplica la DB). */
export const WORKSHOP_SLUG_MAX = 60;

/** Forma canónica: minúsculas, números y guiones simples entre tokens. */
export const WORKSHOP_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Adapta un nombre comercial libre a slug URL: minúsculas, sin tildes,
 * sin espacios ni caracteres especiales. Devuelve '' si no queda nada usable
 * (el llamador decide el fallback; la DB guarda NULL en ese caso).
 */
export function slugifyWorkshopName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // tildes/diéresis descompuestas
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, WORKSHOP_SLUG_MAX)
    .replace(/-+$/g, '');
}

/** Valida/normaliza un slug ya emitido; null si no tiene la forma canónica. */
export function normalizeWorkshopSlug(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim().toLowerCase();
  if (value.length === 0 || value.length > WORKSHOP_SLUG_MAX) return null;
  return WORKSHOP_SLUG_PATTERN.test(value) ? value : null;
}

/** Slug efectivo de la URL: el guardado o `taller` cuando falta. */
export function workshopSlugOrFallback(raw: unknown): string {
  return normalizeWorkshopSlug(raw) ?? DEFAULT_WORKSHOP_SLUG;
}

/** Path público (sin origin) de una versión. */
export function publicLinkPath(linkId: string, workshopSlug?: unknown): string {
  const id = canonicalizeLinkId(linkId) ?? '';
  const slug = workshopSlugOrFallback(workshopSlug);
  return `${PUBLIC_LINK_PATH}/${slug}/${PUBLIC_LINK_SEGMENT}/${id}`;
}
