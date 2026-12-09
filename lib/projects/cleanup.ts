/* ============================================================================
 * LIMPIEZA PEREZOSA DEL RESPALDO EDITABLE
 * ----------------------------------------------------------------------------
 * No hay pg_cron/dominio garantizado: la limpieza corre al abrir el editor o
 * «Mis enlaces» (server-side, service-role, filtrada por dueño). Es idempotente
 * y fail-soft: cualquier error de lectura/escritura deja el proyecto intacto.
 *
 * La ventana sale de `lib/links/retention.ts`: tope global de 15 días desde la
 * creación de cada link (aprobado 15 desde la aprobación; rechazado/vencido 7
 * desde el evento). Un link viejo de 30 días puede seguir público aunque su
 * respaldo editable ya se haya limpiado.
 *
 * Qué se limpia al vencer la ventana: `projects.state` (jsonb editable) y el
 * original privado `designs/{userId}/{projectId}.{ext}`. Qué se conserva:
 * título, fila del proyecto, links, respuestas, aprobaciones y assets públicos
 * de las versiones (registro histórico).
 * ============================================================================ */

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  projectBackupDeadlineMs,
  type LinkRetentionInput,
} from '@/lib/links/retention';

interface ProjectRow {
  id: string;
  backup_until: string | null;
}

interface LinkRow {
  link_id: string;
  project_id: string;
  created_at: string;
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
 * Borra el original privado del proyecto. El path plano es
 * `designs/{userId}/{projectId}.{ext}` (un archivo por proyecto).
 */
async function removeProjectOriginal(
  service: SupabaseClient,
  userId: string,
  projectId: string,
): Promise<void> {
  try {
    const listed = await service.storage
      .from('designs')
      .list(userId, { search: projectId, limit: 100 });
    if (listed.error) {
      console.error('[projects cleanup storage list]:', listed.error.message);
      return;
    }
    const paths = (listed.data ?? [])
      .filter((entry) => entry.id !== null && entry.name.startsWith(`${projectId}.`))
      .map((entry) => `${userId}/${entry.name}`);
    if (paths.length === 0) return;
    const removed = await service.storage.from('designs').remove(paths);
    if (removed.error) {
      console.error('[projects cleanup storage remove]:', removed.error.message);
    }
  } catch (err) {
    console.error(
      '[projects cleanup storage]:',
      err instanceof Error ? err.message : err,
    );
  }
}

/**
 * Limpia los respaldos editables vencidos del usuario. Devuelve cuántos
 * proyectos se limpiaron en esta pasada.
 */
export async function cleanupExpiredProjectBackups(
  service: SupabaseClient,
  userId: string,
  nowMs = Date.now(),
): Promise<number> {
  const projects = await service
    .from('projects')
    .select('id, backup_until')
    .eq('user_id', userId)
    .is('editable_cleared_at', null)
    .not('state', 'is', null)
    .limit(200);

  let projectRows: ProjectRow[];
  if (projects.error) {
    /* Compatibilidad pre-0017: sin `backup_until`, la ventana se calcula solo
     * desde los links (comportamiento anterior a la limpieza de vencidos). */
    const legacy = await service
      .from('projects')
      .select('id')
      .eq('user_id', userId)
      .is('editable_cleared_at', null)
      .not('state', 'is', null)
      .limit(200);
    if (legacy.error) {
      console.error('[projects cleanup read]:', legacy.error.message);
      return 0;
    }
    projectRows = ((legacy.data ?? []) as Array<{ id: string }>).map((row) => ({
      id: row.id,
      backup_until: null,
    }));
  } else {
    projectRows = (projects.data ?? []) as ProjectRow[];
  }
  if (projectRows.length === 0) return 0;

  const projectIds = projectRows.map((row) => row.id);
  const links = await service
    .from('links')
    .select('link_id, project_id, created_at, expires_at')
    .eq('user_id', userId)
    .in('project_id', projectIds);

  if (links.error) {
    console.error('[projects cleanup links]:', links.error.message);
    return 0; // fail-soft: sin links no se puede calcular la ventana
  }
  const linkRows = (links.data ?? []) as LinkRow[];
  const linkIds = linkRows.map((row) => row.link_id);

  const responses = linkIds.length
    ? await service
        .from('link_responses')
        .select('link_id, decision, decided_at')
        .in('link_id', linkIds)
    : { data: [] as ResponseRow[], error: null };
  const approvals = linkIds.length
    ? await service
        .from('link_approvals')
        .select('link_id, approved_at')
        .in('link_id', linkIds)
        .order('approved_at', { ascending: false })
    : { data: [] as ApprovalRow[], error: null };

  if (responses.error || approvals.error) {
    console.error(
      '[projects cleanup decisions]:',
      responses.error?.message ?? approvals.error?.message,
    );
    return 0; // fail-soft: jamás borrar un respaldo sin conocer las decisiones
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

  const linksByProject = new Map<string, LinkRetentionInput[]>();
  for (const row of linkRows) {
    const response = responseByLink.get(row.link_id);
    const input: LinkRetentionInput = {
      createdAtMs: ms(row.created_at),
      expiresAtMs: ms(row.expires_at) ?? 0,
      decision:
        response?.decision === 'approved' || response?.decision === 'rejected'
          ? response.decision
          : null,
      decidedAtMs: ms(response?.decided_at),
      lastApprovedAtMs: lastApprovalByLink.get(row.link_id) ?? null,
      approvalsCount: lastApprovalByLink.has(row.link_id) ? 1 : 0,
    };
    const list = linksByProject.get(row.project_id) ?? [];
    list.push(input);
    linksByProject.set(row.project_id, list);
  }

  let cleared = 0;
  for (const project of projectRows) {
    const computed = projectBackupDeadlineMs(linksByProject.get(project.id) ?? []);
    const stored = ms(project.backup_until);
    const deadline = Math.max(computed ?? 0, stored ?? 0);
    if (deadline === 0 || nowMs < deadline) continue;

    /* Update condicionado: si otra pestaña ya limpió, no se pisa nada. */
    const updated = await service
      .from('projects')
      .update({
        state: null,
        editable_cleared_at: new Date(nowMs).toISOString(),
      })
      .eq('id', project.id)
      .eq('user_id', userId)
      .is('editable_cleared_at', null)
      .select('id')
      .maybeSingle<{ id: string }>();

    if (updated.error) {
      console.error('[projects cleanup update]:', updated.error.message);
      continue;
    }
    if (!updated.data) continue;

    cleared += 1;
    await removeProjectOriginal(service, userId, project.id);
    console.log(
      '[projects cleanup]',
      JSON.stringify({ user: userId, projectId: project.id, at: new Date(nowMs).toISOString() }),
    );
  }

  return cleared;
}
