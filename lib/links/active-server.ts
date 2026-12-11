/* ============================================================================
 * TOPE DE LINKS ACTIVOS — conteo server-side (service-role)
 * ----------------------------------------------------------------------------
 * Activo = link vigente que todavía espera la respuesta del cliente. Una
 * observación sin decisión sigue contando; aprobar o rechazar libera el cupo.
 * El conteo es POR LINK (no por proyecto), como pidió el titular.
 *
 * Devuelve `null` cuando no se puede leer la verdad (tabla/consulta caída):
 * el caller decide fail-closed (no publicar) en vez de regalar cupos.
 * ============================================================================ */

import type { SupabaseClient } from '@supabase/supabase-js';
import type { PlanOrNull } from '@/lib/permissions';
import { activeLinksLimitFor, linkIsActive, type LinkRetentionInput } from './retention';

interface ActiveLinkRow {
  link_id: string;
  expires_at: string;
}

interface ResponseRow {
  link_id: string;
  decision: string | null;
  decided_at: string | null;
}

interface ApprovalRow {
  link_id: string;
  approved_at: string | null;
}

function ms(value: string | null | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Cuenta los links activos del usuario. `limit` solo acota la lectura: si hay
 * más filas que el tope, ya alcanza para bloquear la publicación. El tope se
 * resuelve con el plan vigente (FREE 2 / PRO 15).
 */
export async function countActiveLinks(
  service: SupabaseClient,
  userId: string,
  plan: PlanOrNull = 'pro',
  nowMs = Date.now(),
): Promise<{ count: number; limit: number } | null> {
  const limit = activeLinksLimitFor(plan);
  const links = await service
    .from('links')
    .select('link_id, expires_at')
    .eq('user_id', userId)
    .gt('expires_at', new Date(nowMs).toISOString())
    .order('expires_at', { ascending: true })
    .limit(500);

  if (links.error) {
    console.error('[links active count]:', links.error.message);
    return null;
  }

  const rows = (links.data ?? []) as ActiveLinkRow[];
  if (rows.length === 0) return { count: 0, limit };

  const linkIds = rows.map((row) => row.link_id);
  const [responses, approvals] = await Promise.all([
    service
      .from('link_responses')
      .select('link_id, decision, decided_at')
      .in('link_id', linkIds),
    service
      .from('link_approvals')
      .select('link_id, approved_at')
      .in('link_id', linkIds)
      .order('approved_at', { ascending: false }),
  ]);

  if (responses.error || approvals.error) {
    console.error(
      '[links active count decisions]:',
      responses.error?.message ?? approvals.error?.message,
    );
    return null; // fail-closed: sin verdad de decisiones no se regalan cupos
  }

  const responseByLink = new Map<string, ResponseRow>();
  for (const row of (responses.data ?? []) as ResponseRow[]) {
    responseByLink.set(row.link_id, row);
  }
  const lastApprovalByLink = new Map<string, number>();
  for (const row of (approvals.data ?? []) as ApprovalRow[]) {
    if (!lastApprovalByLink.has(row.link_id)) {
      const approved = ms(row.approved_at);
      if (approved !== null) lastApprovalByLink.set(row.link_id, approved);
    }
  }

  let count = 0;
  for (const row of rows) {
    const response = responseByLink.get(row.link_id);
    const input: LinkRetentionInput = {
      expiresAtMs: ms(row.expires_at) ?? 0,
      decision:
        response?.decision === 'approved' || response?.decision === 'rejected'
          ? response.decision
          : null,
      decidedAtMs: ms(response?.decided_at),
      lastApprovedAtMs: lastApprovalByLink.get(row.link_id) ?? null,
      approvalsCount: lastApprovalByLink.has(row.link_id) ? 1 : 0,
    };
    if (linkIsActive(input, nowMs)) count += 1;
  }

  return { count, limit };
}
