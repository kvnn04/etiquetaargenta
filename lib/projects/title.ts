/* ============================================================================
 * TÍTULO DEL PROYECTO — nombre editable del trabajo del taller
 * ----------------------------------------------------------------------------
 * · Al crear un proyecto sin título se usa «Producto · DD/MM» (ej.
 *   «Camionero · 03/12»), con la fecha del calendario argentino.
 * · El taller puede editarlo después desde el editor o desde «Mis enlaces».
 * · El normalizador es compartido por la UI y la API: espacios colapsados,
 *   recorte de bordes y tope de 80 caracteres.
 * ============================================================================ */

import { resolveProduct } from '@/lib/catalog';

export const PROJECT_TITLE_MAX = 80;

/** Título editable normalizado; `null` si queda vacío o no es texto. */
export function normalizeProjectTitle(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  return clean.slice(0, PROJECT_TITLE_MAX);
}

/** Fecha DD/MM en America/Argentina/Buenos_Aires (fallback: fecha local). */
function argentinaDayMonth(nowMs: number): string {
  try {
    const parts = new Intl.DateTimeFormat('es-AR', {
      day: '2-digit',
      month: '2-digit',
      timeZone: 'America/Argentina/Buenos_Aires',
    }).formatToParts(new Date(nowMs));
    const day = parts.find((part) => part.type === 'day')?.value;
    const month = parts.find((part) => part.type === 'month')?.value;
    /* es-AR puede devolver el día sin cero a la izquierda aun con 2-digit. */
    if (day && month) return `${day.padStart(2, '0')}/${month.padStart(2, '0')}`;
  } catch {
    /* Intl sin tzdata: sigue el fallback local. */
  }
  const date = new Date(nowMs);
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** Título por defecto de un proyecto nuevo: «Producto · DD/MM». */
export function defaultProjectTitle(productId: string, nowMs = Date.now()): string {
  return `${resolveProduct(productId).label} · ${argentinaDayMonth(nowMs)}`;
}
