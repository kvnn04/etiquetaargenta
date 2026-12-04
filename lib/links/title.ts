/* ============================================================================
 * TÍTULO DEL ENLACE — nombre propio de cada versión publicada
 * ----------------------------------------------------------------------------
 * · Cada link tiene su propio título, independiente del proyecto y de las
 *   demás versiones. Se define al publicar y se puede editar después desde
 *   «Mis enlaces».
 * · Los links existentes heredan el título del proyecto (v1) o
 *   «título · vN» (versiones posteriores) en la migración 0014.
 * · El normalizador es compartido por la UI y la API: espacios colapsados,
 *   recorte de bordes y tope de 80 caracteres.
 * ============================================================================ */

import { PROJECT_TITLE_MAX, normalizeProjectTitle } from '@/lib/projects/title';

export const LINK_TITLE_MAX = PROJECT_TITLE_MAX;

/** Título de enlace normalizado; `null` si queda vacío o no es texto. */
export function normalizeLinkTitle(raw: unknown): string | null {
  return normalizeProjectTitle(raw);
}

/**
 * Nombre sugerido para una versión nueva:
 *   · v1 ⇒ el título del proyecto (o «Propuesta» si no hay);
 *   · v2+ ⇒ «título · vN», para que dos versiones no nazcan con el mismo
 *     nombre si el taller no escribe uno propio.
 */
export function defaultLinkTitle(projectTitle: string, version: number): string {
  const base = normalizeLinkTitle(projectTitle) ?? 'Propuesta';
  if (!Number.isFinite(version) || version <= 1) return base;
  const suffix = ` · v${Math.floor(version)}`;
  const room = LINK_TITLE_MAX - suffix.length;
  if (room <= 0) return suffix.trim().slice(0, LINK_TITLE_MAX);
  return `${base.slice(0, room).trim()}${suffix}`;
}
