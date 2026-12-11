/* ============================================================================
 * CARGA DE LA PÁGINA PÚBLICA DEL ENLACE — server-only
 * ----------------------------------------------------------------------------
 * La ruta canónica `/v/[slug]/hecho-para-vos/[linkId]` y la ruta legacy
 * `/v/[slug]` comparten esta lectura:
 *   · fila `links` por linkId (service-role, público de verdad);
 *   · slug VIGENTE del taller (users.workshop_slug, fallback `taller`);
 *   · vista normalizada + respuesta inicial (posiciones 10A/14).
 *
 * La ruta legacy sólo necesita fila + slug para redirigir; la canónica además
 * arma la vista. Por eso la carga está partida en dos pasos.
 * ============================================================================ */

import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { buildPublicView, type PublicLinkView } from '@/lib/links/view-shape';
import { toPublicLinkResponse, type PublicLinkResponse } from '@/lib/links/responses';
import { loadWorkshopSlug } from '@/lib/links/server';
import { planOf } from '@/lib/exports/ticket-server';
import type { PlanOrNull } from '@/lib/permissions';

export interface PublicLinkRow {
  payload: unknown;
  expires_at: string;
  user_id: string;
}

export type LoadPublicLinkRow =
  | { status: 'ok'; row: PublicLinkRow }
  | { status: 'not-found' }
  | { status: 'unavailable' };

export interface LegacyApproval {
  variantId: string;
  approvedAt: string;
}

export type PublicLinkPageData =
  | {
      status: 'expired';
      view: PublicLinkView;
      workshopSlug: string;
      /** Plan VIGENTE del taller dueño: FREE ⇒ branding neutral (sin logo). */
      ownerPlan: PlanOrNull;
    }
  | {
      status: 'ready';
      view: PublicLinkView;
      expiresAt: string;
      initialResponse: PublicLinkResponse | null;
      legacyApproval: LegacyApproval | null;
      workshopSlug: string;
      /** Plan VIGENTE del taller dueño: FREE ⇒ watermark y sin logo. */
      ownerPlan: PlanOrNull;
    };

/** Lee la fila por linkId (sin decisiones/respuestas). */
export async function loadPublicLinkRow(linkId: string): Promise<LoadPublicLinkRow> {
  const service = createSupabaseServiceClient();
  const row = await service
    .from('links')
    .select('payload, expires_at, user_id')
    .eq('link_id', linkId)
    .maybeSingle<PublicLinkRow>();

  if (row.error) {
    console.error('[link view read]:', row.error.message);
    return { status: 'unavailable' };
  }
  if (!row.data) return { status: 'not-found' };
  return { status: 'ok', row: row.data };
}

/**
 * Vista pública + estado inicial de la respuesta. Ambas lecturas de respuesta
 * son fail-soft: si la migración 0010 todavía no se aplicó, el visor sigue
 * funcionando como posición 10A (sin decisión nueva).
 */
export async function loadPublicLinkPage(
  row: PublicLinkRow,
  linkId: string,
  workshopSlug: string,
): Promise<PublicLinkPageData> {
  const view = buildPublicView(row.payload);
  if (!view.linkId) view.linkId = linkId; // jsonb dañado sin id: el PATH es la verdad

  /* Plan autoritativo por request (service-role): upgrade/downgrade cambia
   * watermark y logo SIN republicar el enlace. Fila ausente ⇒ null ⇒ free. */
  const ownerPlan = await planOf(row.user_id);

  const expiresMs = Date.parse(row.expires_at);
  if (Number.isNaN(expiresMs) || Date.now() >= expiresMs) {
    return { status: 'expired', view, workshopSlug, ownerPlan };
  }

  const service = createSupabaseServiceClient();
  const [responseRes, legacyRes] = await Promise.all([
    service
      .from('link_responses')
      .select(
        'link_id, decision, decision_variant_id, decided_at, decision_channel, decision_email_sent_at, decision_email_error, observation, observed_at, observation_channel, observation_email_sent_at, observation_email_error',
      )
      .eq('link_id', linkId)
      .maybeSingle(),
    service
      .from('link_approvals')
      .select('variant_id, approved_at')
      .eq('link_id', linkId)
      .order('approved_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (responseRes.error) {
    console.error('[link response read]:', responseRes.error.message);
  }
  if (legacyRes.error) {
    console.error('[link legacy approval read]:', legacyRes.error.message);
  }

  const initialResponse: PublicLinkResponse | null = responseRes.error
    ? null
    : toPublicLinkResponse(responseRes.data);
  const legacyRow = legacyRes.data as { variant_id?: unknown; approved_at?: unknown } | null;
  const legacyApproval: LegacyApproval | null =
    !legacyRes.error &&
    typeof legacyRow?.variant_id === 'string' &&
    typeof legacyRow?.approved_at === 'string'
      ? { variantId: legacyRow.variant_id, approvedAt: legacyRow.approved_at }
      : null;

  return {
    status: 'ready',
    view,
    expiresAt: row.expires_at,
    initialResponse,
    legacyApproval,
    workshopSlug,
    ownerPlan,
  };
}

/** Slug vigente del taller dueño de la fila (fallback `taller`). */
export async function resolvePublicLinkWorkshopSlug(row: PublicLinkRow): Promise<string> {
  return loadWorkshopSlug(createSupabaseServiceClient(), row.user_id);
}
