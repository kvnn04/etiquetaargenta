/* ============================================================================
 * CUPO MENSUAL DEL PLAN FREE — server-only (service-role)
 * ----------------------------------------------------------------------------
 * Regla del titular (dic-2026): FREE puede publicar 10 links por mes
 * calendario (America/Argentina/Buenos_Aires). El contador es PERSISTENTE en
 * `public.users` (no se recalcula desde `links`) y solo incrementa cuando la
 * publicación se hace con plan FREE: los links creados en PRO jamás consumen
 * cupo, y al bajar de plan el contador queda donde estaba.
 *
 * La reserva es ATÓMICA vía RPC `consume_free_link_quota` (migración 0019):
 * mes nuevo ⇒ 1; mismo mes <10 ⇒ incrementa; en 10 ⇒ bloquea. Si la
 * publicación falla después de reservar, `refund_free_link_quota` devuelve el
 * cupo (best-effort).
 *
 * FAIL-CLOSED: si la migración no está aplicada o la RPC falla, el caller NO
 * publica (jamás regalar cupos por un error de base).
 * ============================================================================ */

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  FREE_MONTHLY_LINKS_LIMIT,
  freeLinkUsageFromRow,
  monthKeyArgentina,
  type FreeLinkUsage,
} from '@/lib/links/retention';

interface FreeQuotaRow {
  free_links_month_key?: string | null;
  free_links_month_count?: number | string | null;
}

export interface ConsumeFreeQuotaResult {
  allowed: boolean;
  monthKey: string;
  used: number;
}

/** Lee el contador persistente y lo normaliza al mes vigente. */
export async function readFreeLinkUsage(
  service: SupabaseClient,
  userId: string,
  now: Date = new Date(),
): Promise<FreeLinkUsage | null> {
  const { data, error } = await service
    .from('users')
    .select('free_links_month_key, free_links_month_count')
    .eq('id', userId)
    .maybeSingle<FreeQuotaRow>();
  if (error) {
    console.error('[free links quota read]:', error.message);
    return null;
  }
  return freeLinkUsageFromRow(data ?? {}, now);
}

/**
 * Reserva atómica de un link FREE. Devuelve `null` cuando no hay verdad
 * (RPC/migración caída): el caller responde 503 y no publica.
 */
export async function consumeFreeLinkQuota(
  service: SupabaseClient,
  userId: string,
  monthKey: string,
): Promise<ConsumeFreeQuotaResult | null> {
  const { data, error } = await service.rpc('consume_free_link_quota', {
    p_user_id: userId,
    p_month: monthKey,
    p_limit: FREE_MONTHLY_LINKS_LIMIT,
  });
  if (error) {
    console.error('[free links quota consume]:', error.message);
    return null;
  }

  /* PostgREST devuelve un array para funciones `returns table`. */
  const raw = (Array.isArray(data) ? data[0] : data) as
    | { allowed?: unknown; month_key?: unknown; used?: unknown }
    | null;
  if (!raw || typeof raw.allowed !== 'boolean') {
    console.error('[free links quota consume]: respuesta inválida');
    return null;
  }
  const used =
    typeof raw.used === 'number' && Number.isFinite(raw.used) && raw.used > 0
      ? Math.floor(raw.used)
      : 0;
  return {
    allowed: raw.allowed,
    monthKey: typeof raw.month_key === 'string' ? raw.month_key : monthKey,
    used,
  };
}

/** Devuelve el cupo reservado si el INSERT del link falla (best-effort). */
export async function releaseFreeLinkQuota(
  service: SupabaseClient,
  userId: string,
  monthKey: string,
): Promise<void> {
  const { error } = await service.rpc('refund_free_link_quota', {
    p_user_id: userId,
    p_month: monthKey,
  });
  if (error) console.error('[free links quota refund]:', error.message);
}

/** Helpers puros re-exportados para la UI y los tests (una sola fuente). */
export { FREE_MONTHLY_LINKS_LIMIT, monthKeyArgentina, freeLinkUsageFromRow };
export type { FreeLinkUsage };
