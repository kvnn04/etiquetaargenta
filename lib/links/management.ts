/* ============================================================================
 * GESTIÓN DE ENLACES — vista global del taller (búsqueda + filtros)
 * ----------------------------------------------------------------------------
 * Módulo PURO: recibe las filas ya resueltas por el server y decide qué se
 * muestra. No toca DB, red ni envs. La página `/enlaces` es la que consulta
 * `links` + `projects` + respuestas con la sesión del dueño.
 *
 * Reglas:
 *   · El estado visible reutiliza `linkEditionState` (R5/R14.10): aprobado >
 *     por vencer > vigente. Los vencidos sin aprobación se borran (o se
 *     ocultan como fallback) y no tienen filtro propio.
 *   · La búsqueda es tolerante a mayúsculas/espacios y cubre linkId, proyecto,
 *     modelo, variante, decisión, observación y fechas.
 *   · El orden por defecto es el más reciente primero.
 * ============================================================================ */

import type { LinkVariantId } from '@/lib/links/payload';
import { formatLinkDate, type LinkDecision } from '@/lib/links/responses';
import { linkEditionState, type LinkEditionState } from '@/lib/links/states';

/** Fila que consume la página de gestión (camelCase, lista para la UI). */
export interface LinkManagementRow {
  linkId: string;
  projectId: string;
  projectTitle: string;
  /** Nombre propio de ESTA versión (independiente del proyecto). */
  linkTitle: string;
  version: number;
  createdAt: string;
  expiresAt: string;
  approvalsCount: number;
  lastApprovedVariant: string | null;
  decision: LinkDecision | null;
  decisionVariantId: LinkVariantId | null;
  decidedAt: string | null;
  observation: string | null;
  observedAt: string | null;
  /** Label legible del modelo de mate congelado en el payload. */
  mateModel: string | null;
  /** Label de la variante publicada (los links nuevos traen una sola). */
  variantLabel: string | null;
  /**
   * Fin del respaldo editable del PROYECTO (máximo entre sus links), en ISO.
   * `null` si no hay respaldo (proyecto archivado o sin links).
   */
  backupUntil?: string | null;
  /** El respaldo editable ya se limpió; el registro histórico se conserva. */
  editableArchived?: boolean;
}

export type LinkManagementFilter =
  | 'todos'
  | 'vigente'
  | 'por_vencer'
  | 'aprobado'
  | 'observacion';

export type LinkManagementSort = 'recientes' | 'vence_pronto' | 'proyecto';

export interface LinkManagementOptions {
  query: string;
  filter: LinkManagementFilter;
  sort: LinkManagementSort;
  nowMs: number;
}

/** Estado del badge de una fila (misma prioridad que el panel del editor). */
export function linkManagementState(
  row: Pick<
    LinkManagementRow,
    'expiresAt' | 'decision' | 'approvalsCount'
  >,
  nowMs: number,
): LinkEditionState {
  const expiresMs = Date.parse(row.expiresAt);
  const approved = row.decision === 'approved' || (!row.decision && row.approvalsCount > 0);
  return linkEditionState(
    {
      expiresAtMs: Number.isFinite(expiresMs) ? expiresMs : 0,
      approved,
      rejected: row.decision === 'rejected',
    },
    nowMs,
  );
}

/**
 * ¿El link cuenta para el tope de activos del plan (FREE 2 · PRO 15)?
 * Activo = vigente (o por vencer) y todavía sin decisión del cliente. Una
 * observación sola NO lo libera; aprobar o rechazar sí. Misma regla que
 * `lib/links/retention.ts`.
 */
export function linkManagementActive(
  row: Pick<LinkManagementRow, 'expiresAt' | 'decision' | 'approvalsCount'>,
  nowMs: number,
): boolean {
  const state = linkManagementState(row, nowMs);
  return state === 'vigente' || state === 'por_vencer';
}

/**
 * ¿El enlace ya venció para el cliente? Copiar/compartir solo tiene sentido
 * mientras está vigente. Una fecha inválida se trata como vencida (fail-closed).
 */
export function linkExpired(
  row: Pick<LinkManagementRow, 'expiresAt'>,
  nowMs: number,
): boolean {
  const expiresMs = Date.parse(row.expiresAt);
  return !Number.isFinite(expiresMs) || nowMs >= expiresMs;
}

/**
 * ¿Se puede copiar/compartir el enlace? Solo mientras está vigente y el
 * proyecto todavía tiene respaldo editable. Un proyecto archivado puede
 * conservar un link viejo visible, pero ya no se comparte.
 */
export function linkShareable(
  row: Pick<LinkManagementRow, 'expiresAt' | 'editableArchived'>,
  nowMs: number,
): boolean {
  return !row.editableArchived && !linkExpired(row, nowMs);
}

/**
 * ¿El link debe borrarse? Solo los vencidos SIN aprobación. Los aprobados
 * (incluida la aprobación legacy) quedan como historial en «Mis enlaces».
 */
export function linkShouldBeDeleted(
  row: Pick<LinkManagementRow, 'expiresAt' | 'decision' | 'approvalsCount'>,
  nowMs: number,
): boolean {
  const approved =
    row.decision === 'approved' || (row.decision == null && row.approvalsCount > 0);
  return !approved && linkExpired(row, nowMs);
}

/** ¿La fila entra con la búsqueda y el filtro actuales? */
export function linkManagementMatches(
  row: LinkManagementRow,
  options: Pick<LinkManagementOptions, 'query' | 'filter' | 'nowMs'>,
): boolean {
  const state = linkManagementState(row, options.nowMs);

  if (options.filter === 'observacion') {
    if (!row.observation) return false;
  } else if (options.filter !== 'todos' && state !== options.filter) {
    return false;
  }

  const query = options.query.trim().toLowerCase();
  if (!query) return true;

  const decisionText =
    row.decision === 'approved'
      ? 'aprobado aprobada'
      : row.decision === 'rejected'
        ? 'rechazado rechazada'
        : 'pendiente sin respuesta';

  const haystack = [
    row.linkId,
    row.projectId,
    row.projectTitle,
    row.linkTitle,
    row.mateModel,
    row.variantLabel,
    decisionText,
    row.observation,
    `v${row.version}`,
    `version ${row.version}`,
    formatLinkDate(row.createdAt),
    formatLinkDate(row.expiresAt),
  ]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .join(' ')
    .toLowerCase();

  return haystack.includes(query);
}

/** Filtra + ordena sin mutar la lista original (la usa la página cliente). */
export function filterAndSortLinks(
  rows: readonly LinkManagementRow[],
  options: LinkManagementOptions,
): LinkManagementRow[] {
  const result = rows.filter((row) => linkManagementMatches(row, options));

  switch (options.sort) {
    case 'vence_pronto':
      result.sort(
        (a, b) =>
          (Date.parse(a.expiresAt) || 0) - (Date.parse(b.expiresAt) || 0) ||
          a.linkId.localeCompare(b.linkId),
      );
      break;
    case 'proyecto':
      result.sort(
        (a, b) =>
          a.projectTitle.localeCompare(b.projectTitle, 'es') ||
          (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0) ||
          a.linkId.localeCompare(b.linkId),
      );
      break;
    default:
      result.sort(
        (a, b) =>
          (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0) ||
          a.linkId.localeCompare(b.linkId),
      );
  }

  return result;
}
