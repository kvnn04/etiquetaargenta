/* ============================================================================
 * LIMPIEZA PEREZOSA DE LINKS VENCIDOS
 * ----------------------------------------------------------------------------
 * Regla del titular (dic-2026): un link que cumple su vigencia SIN aprobación
 * se borra de la base y de Storage. No queda aviso de vencimiento ni fila en
 * «Mis enlaces». Los aprobados se conservan como historial con badge APROBADO.
 *
 * No hay cron: la limpieza corre al abrir «Mis enlaces» o el editor (server-side,
 * service-role, filtrada por dueño). Es fail-soft e idempotente.
 *
 * Antes de borrar, el deadline del respaldo editable se persiste en
 * `projects.backup_until` (0017): si el último link de un proyecto desaparece,
 * la limpieza de respaldos todavía sabe cuándo archivarlo. Los links que no se
 * pueden anclar a un proyecto seguro NO se borran.
 * ============================================================================ */

import type { SupabaseClient } from '@supabase/supabase-js';
import { removeStoragePrefix } from '@/lib/supabase/service';
import {
  projectBackupDeadlineMs,
  type LinkRetentionInput,
} from '@/lib/links/retention';

const CLEANUP_LIMIT = 500;
const LINK_ASSETS_BUCKET = 'link-assets';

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

interface ProjectRow {
  id: string;
  backup_until: string | null;
}

function ms(value: string | null | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function decisionOf(response: ResponseRow | undefined): 'approved' | 'rejected' | null {
  if (response?.decision === 'approved' || response?.decision === 'rejected') {
    return response.decision;
  }
  return null;
}

/**
 * Borra los links vencidos sin aprobación del usuario. Devuelve cuántos links
 * se eliminaron en esta pasada.
 */
export async function cleanupExpiredLinks(
  service: SupabaseClient,
  userId: string,
  nowMs = Date.now(),
): Promise<number> {
  const nowIso = new Date(nowMs).toISOString();

  /* 1) Links vencidos del dueño. El filtro `lte` excluye fechas inválidas. */
  const expired = await service
    .from('links')
    .select('link_id, project_id, created_at, expires_at')
    .eq('user_id', userId)
    .lte('expires_at', nowIso)
    .order('expires_at', { ascending: true })
    .limit(CLEANUP_LIMIT);

  if (expired.error) {
    console.error('[links cleanup read]:', expired.error.message);
    return 0;
  }
  const expiredRows = (expired.data ?? []) as LinkRow[];
  if (expiredRows.length === 0) return 0;

  /* 2) Decisiones de esos links: una aprobación (nueva o legacy) los conserva. */
  const expiredIds = expiredRows.map((row) => row.link_id);
  const [responses, approvals] = await Promise.all([
    service
      .from('link_responses')
      .select('link_id, decision, decided_at')
      .in('link_id', expiredIds),
    service
      .from('link_approvals')
      .select('link_id, approved_at')
      .in('link_id', expiredIds)
      .order('approved_at', { ascending: false }),
  ]);

  if (responses.error || approvals.error) {
    console.error(
      '[links cleanup decisions]:',
      responses.error?.message ?? approvals.error?.message,
    );
    return 0; // fail-soft: sin decisiones no se borra nada
  }

  const approved = new Set<string>();
  for (const row of (responses.data ?? []) as ResponseRow[]) {
    if (row.decision === 'approved') approved.add(row.link_id);
  }
  for (const row of (approvals.data ?? []) as ApprovalRow[]) {
    approved.add(row.link_id); // `link_approvals` solo registra aprobaciones
  }

  const toDelete = expiredRows.filter((row) => !approved.has(row.link_id));
  if (toDelete.length === 0) return 0;

  /* 3) Ancla de retención: deadline máximo de TODOS los links del proyecto
   * (incluidos los que se van a borrar), antes de perder las filas. */
  const projectIds = Array.from(new Set(toDelete.map((row) => row.project_id)));
  const projectLinks = await service
    .from('links')
    .select('link_id, project_id, created_at, expires_at')
    .eq('user_id', userId)
    .in('project_id', projectIds);

  if (projectLinks.error) {
    console.error('[links cleanup project links]:', projectLinks.error.message);
    return 0;
  }
  const allRows = (projectLinks.data ?? []) as LinkRow[];
  if (allRows.length === 0) return 0; // carrera: ya no queda nada que anclar
  const allIds = allRows.map((row) => row.link_id);

  const [allResponses, allApprovals] = await Promise.all([
    service
      .from('link_responses')
      .select('link_id, decision, decided_at')
      .in('link_id', allIds),
    service
      .from('link_approvals')
      .select('link_id, approved_at')
      .in('link_id', allIds)
      .order('approved_at', { ascending: false }),
  ]);

  if (allResponses.error || allApprovals.error) {
    console.error(
      '[links cleanup retention]:',
      allResponses.error?.message ?? allApprovals.error?.message,
    );
    return 0;
  }

  const responseByLink = new Map<string, ResponseRow>();
  for (const row of (allResponses.data ?? []) as ResponseRow[]) {
    responseByLink.set(row.link_id, row);
  }
  const lastApprovalByLink = new Map<string, number>();
  for (const row of (allApprovals.data ?? []) as ApprovalRow[]) {
    if (lastApprovalByLink.has(row.link_id)) continue;
    const at = ms(row.approved_at);
    if (at !== null) lastApprovalByLink.set(row.link_id, at);
  }

  const linksByProject = new Map<string, LinkRetentionInput[]>();
  for (const row of allRows) {
    const response = responseByLink.get(row.link_id);
    const input: LinkRetentionInput = {
      createdAtMs: ms(row.created_at),
      expiresAtMs: ms(row.expires_at) ?? 0,
      decision: decisionOf(response),
      decidedAtMs: ms(response?.decided_at),
      lastApprovedAtMs: lastApprovalByLink.get(row.link_id) ?? null,
      approvalsCount: lastApprovalByLink.has(row.link_id) ? 1 : 0,
    };
    const list = linksByProject.get(row.project_id) ?? [];
    list.push(input);
    linksByProject.set(row.project_id, list);
  }

  /* 3.1) Re-chequear la decisión con la lectura más fresca: si el cliente
   * aprobó entre las dos consultas, el link ya no se borra. */
  const approvedNow = new Set<string>();
  for (const row of (allResponses.data ?? []) as ResponseRow[]) {
    if (row.decision === 'approved') approvedNow.add(row.link_id);
  }
  for (const row of (allApprovals.data ?? []) as ApprovalRow[]) {
    approvedNow.add(row.link_id);
  }
  const deletable = toDelete.filter((row) => !approvedNow.has(row.link_id));
  if (deletable.length === 0) return 0;

  /* 4) Persistir `backup_until` ANTES de borrar. Si el update falla, esos
   * links no se borran para no dejar un proyecto editable sin deadline. */
  const deletableProjectIds = Array.from(new Set(deletable.map((row) => row.project_id)));
  const projects = await service
    .from('projects')
    .select('id, backup_until')
    .eq('user_id', userId)
    .in('id', deletableProjectIds);

  if (projects.error) {
    console.error('[links cleanup projects]:', projects.error.message);
    return 0;
  }

  const safeProjects = new Set<string>();
  for (const project of (projects.data ?? []) as ProjectRow[]) {
    const computed = projectBackupDeadlineMs(linksByProject.get(project.id) ?? []);
    const stored = ms(project.backup_until);
    const target = Math.max(computed ?? 0, stored ?? 0);
    if (target <= 0) continue;
    if (stored !== null && stored >= target) {
      safeProjects.add(project.id);
      continue;
    }

    const updated = await service
      .from('projects')
      .update({ backup_until: new Date(target).toISOString() })
      .eq('id', project.id)
      .eq('user_id', userId);
    if (updated.error) {
      console.error('[links cleanup project update]:', updated.error.message);
      continue;
    }
    safeProjects.add(project.id);
  }

  /* 5) Borrado (cascade limpia respuestas y aprobaciones) + Storage. */
  let deleted = 0;
  for (const row of deletable) {
    if (!safeProjects.has(row.project_id)) continue;

    const removed = await service
      .from('links')
      .delete()
      .eq('link_id', row.link_id)
      .eq('user_id', userId)
      .select('link_id');
    if (removed.error) {
      console.error('[links cleanup delete]:', removed.error.message);
      continue;
    }
    if (!removed.data || removed.data.length === 0) continue; // ya no existía

    deleted += 1;
    await removeStoragePrefix(LINK_ASSETS_BUCKET, row.link_id);
    console.log(
      '[links cleanup]',
      JSON.stringify({
        user: userId,
        linkId: row.link_id,
        projectId: row.project_id,
        at: new Date(nowMs).toISOString(),
      }),
    );
  }

  return deleted;
}
