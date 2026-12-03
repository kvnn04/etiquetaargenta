/* ============================================================================
 * RETENCIÓN DEL RESPALDO EDITABLE + TOPE DE LINKS ACTIVOS
 * ----------------------------------------------------------------------------
 * Reglas PRO (decisión del titular, dic-2026):
 *   · El link público vive 48 h; el cliente decide u observa dentro de esa
 *     ventana. Una observación NO renueva las 48 h.
 *   · Reapertura en el editor: Vigentes y Con observación 48 h; Aprobados
 *     15 días desde la aprobación; Rechazados y Vencidos 7 días desde el
 *     rechazo o el vencimiento.
 *   · Terminada la ventana de respaldo se limpia `projects.state` y el archivo
 *     original, pero quedan título, links, respuestas y ficha histórica.
 *   · Tope PRO: 15 links activos a la vez. Activo = link vigente que todavía
 *     espera respuesta del cliente (una observación sin decisión sigue activa).
 *
 * Módulo PURO: la UI y el server comparten exactamente las mismas cuentas.
 * ============================================================================ */

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/** Tope de links activos por usuario PRO (por link, no por proyecto). */
export const ACTIVE_LINKS_LIMIT = 15;

/** Respaldo editable de un link aprobado: 15 días desde la aprobación. */
export const BACKUP_APPROVED_DAYS = 15;
/** Respaldo editable de un rechazo: 7 días desde el rechazo. */
export const BACKUP_REJECTED_DAYS = 7;
/** Respaldo editable de un link vencido: 7 días desde el vencimiento. */
export const BACKUP_EXPIRED_DAYS = 7;

export type LinkOutcome = 'aprobado' | 'rechazado' | 'pendiente';

export interface LinkRetentionInput {
  /** `expires_at` del link en ms (0 si la fecha es inválida). */
  expiresAtMs: number;
  decision?: 'approved' | 'rejected' | null;
  /** `link_responses.decided_at` en ms (null si no hay respuesta nueva). */
  decidedAtMs?: number | null;
  /** Última aprobación legacy (`link_approvals.approved_at`) en ms. */
  lastApprovedAtMs?: number | null;
  /** Aprobaciones legacy incluso si no se trajo la fecha. */
  approvalsCount?: number;
}

function validMs(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/** Resultado de la decisión del cliente (legacy incluido). */
export function linkOutcome(input: LinkRetentionInput): LinkOutcome {
  if (input.decision === 'rejected') return 'rechazado';
  if (
    input.decision === 'approved' ||
    (input.decision == null && (input.approvalsCount ?? 0) > 0)
  ) {
    return 'aprobado';
  }
  return 'pendiente';
}

/**
 * ¿El link cuenta para el tope de 15? Solo los pendientes y todavía vigentes:
 * una observación sola NO lo saca de la cuenta; aprobar o rechazar sí.
 */
export function linkIsActive(input: LinkRetentionInput, nowMs: number): boolean {
  return linkOutcome(input) === 'pendiente' && input.expiresAtMs > nowMs;
}

/** Deadline del respaldo visual de UN link según su estado. */
export function linkBackupDeadlineMs(input: LinkRetentionInput): number {
  const expires = validMs(input.expiresAtMs) ?? 0;
  switch (linkOutcome(input)) {
    case 'aprobado': {
      /* La RPC legacy escribe `link_approvals` y `link_responses`: la marca
       * más reciente es la aprobación real. */
      const approved =
        Math.max(
          validMs(input.lastApprovedAtMs) ?? 0,
          validMs(input.decidedAtMs) ?? 0,
        ) || expires;
      return approved + BACKUP_APPROVED_DAYS * DAY_MS;
    }
    case 'rechazado':
      return (
        (validMs(input.decidedAtMs) ?? validMs(input.lastApprovedAtMs) ?? expires) +
        BACKUP_REJECTED_DAYS * DAY_MS
      );
    default:
      /* Vigente/observation: la reapertura dura lo que dura el link (48 h);
       * al vencer arranca la ventana de Vencido (7 días). */
      return expires + BACKUP_EXPIRED_DAYS * DAY_MS;
  }
}

/**
 * Deadline del respaldo de un PROYECTO = el máximo de sus links. Un proyecto
 * sin links es un borrador y no se limpia por esta regla.
 */
export function projectBackupDeadlineMs(
  links: readonly LinkRetentionInput[],
): number | null {
  if (links.length === 0) return null;
  let max = 0;
  for (const link of links) {
    const deadline = linkBackupDeadlineMs(link);
    if (deadline > max) max = deadline;
  }
  return max > 0 ? max : null;
}

/** Horas/días restantes del respaldo visual. `null` ⇒ ya venció. */
export function backupRemainingLabel(deadlineMs: number, nowMs: number): string | null {
  const deadline = validMs(deadlineMs);
  if (deadline === null || nowMs >= deadline) return null;
  const remaining = deadline - nowMs;
  if (remaining < 48 * HOUR_MS) {
    return `${Math.max(1, Math.ceil(remaining / HOUR_MS))} h`;
  }
  return `${Math.ceil(remaining / DAY_MS)} días`;
}

/**
 * Texto de la ventana de reapertura editable según el estado visible del link.
 * Vigente/Por vencer = 48 h; Aprobado = 15 días; Rechazado/Vencido = 7 días.
 */
export function editableWindowLabel(
  state: 'vigente' | 'por_vencer' | 'vencido' | 'aprobado' | 'rechazado',
): string {
  switch (state) {
    case 'aprobado':
      return `${BACKUP_APPROVED_DAYS} días desde la aprobación`;
    case 'rechazado':
      return `${BACKUP_REJECTED_DAYS} días desde el rechazo`;
    case 'vencido':
      return `${BACKUP_EXPIRED_DAYS} días desde el vencimiento`;
    default:
      return '48 h de vigencia';
  }
}
