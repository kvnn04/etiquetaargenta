/* ============================================================================
 * RETENCIÓN DEL RESPALDO EDITABLE + TOPE DE LINKS ACTIVOS
 * ----------------------------------------------------------------------------
 * Reglas PRO (decisión del titular, dic-2026):
 *   · El link público vive 48 h; el cliente decide u observa dentro de esa
 *     ventana. Una observación NO renueva las 48 h. Los links publicados
 *     antes de esta regla conservan su `expires_at` (hasta 30 días).
 *   · Reapertura en el editor: Vigentes y Con observación hasta el vencimiento
 *     + 7 días; Aprobados 15 días desde la aprobación; Rechazados y Vencidos
 *     7 días desde el rechazo o el vencimiento.
 *   · Tope global: el respaldo editable nunca supera los 15 días desde la
 *     creación del link. Un link viejo de 30 días se limpia a los 15 días,
 *     aunque su enlace público siga vigente hasta los 30.
 *   · Terminada la ventana de respaldo se limpia `projects.state` y el archivo
 *     original, pero quedan título, links, respuestas y ficha histórica.
 *   · Tope PRO: 15 links activos a la vez. Activo = link vigente que todavía
 *     espera respuesta del cliente (una observación sin decisión sigue activa).
 *   · Tope FREE: 2 links activos a la vez + 10 links generados por mes
 *     calendario (America/Argentina/Buenos_Aires). El contador mensual vive en
 *     `users` y solo incrementa con publicaciones hechas en plan FREE.
 *
 * Módulo PURO: la UI y el server comparten exactamente las mismas cuentas.
 * ============================================================================ */

import type { PlanOrNull } from '@/lib/permissions';

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/** Tope de links activos por usuario PRO (por link, no por proyecto). */
export const ACTIVE_LINKS_LIMIT = 15;
/** Tope de links activos del plan FREE (decisión del titular, dic-2026). */
export const FREE_ACTIVE_LINKS_LIMIT = 2;
/** Cupo mensual de links generados con plan FREE. */
export const FREE_MONTHLY_LINKS_LIMIT = 10;

/**
 * Tope de links activos según el plan VIGENTE. `pro_grace` conserva el tope
 * PRO (R7 de spec_auth: la ventana de gracia mantiene el acceso).
 */
export function activeLinksLimitFor(plan: PlanOrNull): number {
  return plan === 'free' ? FREE_ACTIVE_LINKS_LIMIT : ACTIVE_LINKS_LIMIT;
}

/**
 * Clave `YYYY-MM` del mes calendario en America/Argentina/Buenos_Aires.
 * Argentina no tiene horario de verano (UTC-3 todo el año), pero se usa la
 * zona IANA para que el corte de mes sea el mismo que ve el taller.
 */
export function monthKeyArgentina(date: Date = new Date()): string {
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Argentina/Buenos_Aires',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(safe);
    const year = parts.find((part) => part.type === 'year')?.value;
    const month = parts.find((part) => part.type === 'month')?.value;
    if (year && month) return `${year}-${month}`;
  } catch {
    // Intl caído: se usa el offset fijo argentino (UTC-3).
  }
  return new Date(safe.getTime() - 3 * HOUR_MS).toISOString().slice(0, 7);
}

/** Uso mensual FREE de una fila de `users` (contador persistente). */
export interface FreeLinkUsage {
  monthKey: string;
  monthlyUsed: number;
  monthlyLimit: number;
}

/**
 * Normaliza el contador de la cuenta. El cupo SOLO cuenta links creados con
 * plan FREE: si la clave guardada es de otro mes, el mes arranca en 0.
 */
export function freeLinkUsageFromRow(
  row: {
    free_links_month_key?: string | null;
    free_links_month_count?: number | string | null;
  },
  now: Date = new Date(),
): FreeLinkUsage {
  const monthKey = monthKeyArgentina(now);
  const raw =
    typeof row.free_links_month_count === 'number'
      ? row.free_links_month_count
      : Number(row.free_links_month_count ?? 0);
  const count = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
  return {
    monthKey,
    monthlyUsed: row.free_links_month_key === monthKey ? count : 0,
    monthlyLimit: FREE_MONTHLY_LINKS_LIMIT,
  };
}

/** Respaldo editable de un link aprobado: 15 días desde la aprobación. */
export const BACKUP_APPROVED_DAYS = 15;
/** Tope global: ningún respaldo supera los 15 días desde la creación. */
export const BACKUP_MAX_DAYS = 15;
/** Respaldo editable de un rechazo: 7 días desde el rechazo. */
export const BACKUP_REJECTED_DAYS = 7;
/** Respaldo editable de un link vencido: 7 días desde el vencimiento. */
export const BACKUP_EXPIRED_DAYS = 7;

export type LinkOutcome = 'aprobado' | 'rechazado' | 'pendiente';

export interface LinkRetentionInput {
  /** `created_at` del link en ms (null/0 si la fecha es inválida). */
  createdAtMs?: number | null;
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
 * ¿El link cuenta para el tope de activos? Solo los pendientes y todavía
 * vigentes: una observación sola NO lo saca de la cuenta; aprobar o rechazar
 * sí.
 */
export function linkIsActive(input: LinkRetentionInput, nowMs: number): boolean {
  return linkOutcome(input) === 'pendiente' && input.expiresAtMs > nowMs;
}

/** Deadline del respaldo visual de UN link según su estado y el tope global. */
export function linkBackupDeadlineMs(input: LinkRetentionInput): number {
  const expires = validMs(input.expiresAtMs) ?? 0;
  const stateDeadline = (() => {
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
  })();

  /* Tope global: 15 días desde la creación. Sin `created_at` válido no se
   * recorta (compatibilidad con llamadas viejas y datos dañados). */
  const created = validMs(input.createdAtMs);
  return created === null
    ? stateDeadline
    : Math.min(stateDeadline, created + BACKUP_MAX_DAYS * DAY_MS);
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
