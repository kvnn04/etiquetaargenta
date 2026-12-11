import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient, signedBrandingUrl } from '@/lib/supabase/service';
import { formatModeloCard } from '@/lib/quote/snapshot';
import LinksManager from '@/components/links/links-manager';
import type { Plan } from '@/lib/permissions';
import type { LinkManagementRow } from '@/lib/links/management';
import { normalizeLinkTitle } from '@/lib/links/title';
import { workshopSlugOrFallback } from '@/lib/links/path';
import { projectBackupDeadlineMs, type LinkRetentionInput } from '@/lib/links/retention';
import { readFreeLinkUsage } from '@/lib/links/free-quota';
import { cleanupExpiredLinks } from '@/lib/links/cleanup';
import { linkShouldBeDeleted } from '@/lib/links/management';
import { cleanupExpiredProjectBackups } from '@/lib/projects/cleanup';
import {
  toPublicLinkResponse,
  type LinkResponseRow,
} from '@/lib/links/responses';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Mis enlaces · YunqueDeIdeas',
  description: 'Todos los enlaces comerciales del taller en un solo lugar.',
};

/** Tope defensivo: el taller promedio no llega ni cerca de 500 versiones. */
const LINKS_LIMIT = 500;

interface LinkRow {
  link_id: string;
  project_id: string;
  version: number;
  title: string | null;
  created_at: string;
  expires_at: string;
  payload: unknown;
}

interface ProjectRow {
  id: string;
  title: string;
  editable_cleared_at: string | null;
}

interface ProjectBackupRow {
  id: string;
  backup_until: string | null;
}

interface ApprovalRow {
  link_id: string;
  variant_id: string;
  approved_at: string;
}

/**
 * Gestión global de enlaces (sin entrar proyecto por proyecto).
 * El listado se resuelve SERVER-SIDE con service-role y filtro explícito por
 * `user_id`: `link_responses` no tiene policies para `authenticated`, y el
 * service client JAMÁS se usa sin el filtro del dueño.
 */
export default async function LinksPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/auth');

  const service = createSupabaseServiceClient();
  let loadError = false;

  /* Identidad del header compartido (marca + plan). Fail-soft: si falla, se
   * muestran los valores por defecto y el listado sigue funcionando. */
  const { data: headerRow } = await service
    .from('users')
    .select('base_name, brand_name, logo_thumb_url, plan, workshop_slug')
    .eq('id', user.id)
    .maybeSingle();
  const headerBaseName =
    (headerRow?.brand_name as string | null)?.trim() ||
    (headerRow?.base_name as string | null)?.trim() ||
    'Mi taller';
  const headerPlan = ((headerRow?.plan as Plan | undefined) ?? 'free') as Plan;
  const headerWorkshopSlug = workshopSlugOrFallback(headerRow?.workshop_slug);
  const headerLogo = await signedBrandingUrl(
    (headerRow?.logo_thumb_url as string | null) ?? null,
  );

  /* Contador mensual FREE (persistente en `users`). Fail-soft: si la migración
   * 0019 todavía no está aplicada, se devuelve null y la página sigue. */
  const freeUsage =
    headerPlan === 'free' ? await readFreeLinkUsage(service, user.id) : null;

  /* Limpieza perezosa de links vencidos sin aprobación y de respaldos
   * editables cuya ventana terminó. Fail-soft: el listado sigue. */
  const nowMs = Date.now();
  try {
    await cleanupExpiredLinks(service, user.id, nowMs);
    await cleanupExpiredProjectBackups(service, user.id, nowMs);
  } catch (e) {
    console.error('[enlaces cleanup]:', e instanceof Error ? e.message : e);
  }

  const linksResult = await service
    .from('links')
    .select('link_id, project_id, version, title, created_at, expires_at, payload')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(LINKS_LIMIT);

  if (linksResult.error) {
    console.error('[enlaces links]:', linksResult.error.message);
    loadError = true;
  }

  const links = (linksResult.data ?? []) as LinkRow[];
  const linkIds = links.map((link) => link.link_id);
  const projectIds = Array.from(new Set(links.map((link) => link.project_id)));

  const [projectsResult, backupUntilResult, approvalsResult, responsesResult] =
    await Promise.all([
      projectIds.length
        ? service
            .from('projects')
            .select('id, title, editable_cleared_at')
            .eq('user_id', user.id)
            .in('id', projectIds)
        : Promise.resolve({ data: [] as ProjectRow[], error: null }),
      projectIds.length
        ? service
            .from('projects')
            .select('id, backup_until')
            .eq('user_id', user.id)
            .in('id', projectIds)
        : Promise.resolve({ data: [] as ProjectBackupRow[], error: null }),
      linkIds.length
        ? service
            .from('link_approvals')
            .select('link_id, variant_id, approved_at')
            .in('link_id', linkIds)
            .order('approved_at', { ascending: false })
            .limit(5000)
        : Promise.resolve({ data: [] as ApprovalRow[], error: null }),
      linkIds.length
        ? service
            .from('link_responses')
            .select(
              'link_id, decision, decision_variant_id, decided_at, decision_channel, decision_email_sent_at, decision_email_error, observation, observed_at, observation_channel, observation_email_sent_at, observation_email_error',
            )
            .in('link_id', linkIds)
        : Promise.resolve({ data: [] as LinkResponseRow[], error: null }),
    ]);

  if (projectsResult.error) {
    console.error('[enlaces projects]:', projectsResult.error.message);
    loadError = true;
  }
  /* `backup_until` llega con 0017; si aún no está aplicada, el respaldo se
   * calcula solo desde los links y el listado no se degrada. */
  if (backupUntilResult.error) {
    console.error('[enlaces backup_until]:', backupUntilResult.error.message);
  }
  if (approvalsResult.error) {
    // Fail-soft: el badge legacy cae a "sin aprobaciones", igual que el modal.
    console.error('[enlaces approvals]:', approvalsResult.error.message);
  }
  if (responsesResult.error) {
    console.error('[enlaces responses]:', responsesResult.error.message);
    loadError = true;
  }

  const projectRows = (projectsResult.data ?? []) as ProjectRow[];
  const projectTitle = new Map<string, string>(
    projectRows.map((project) => [project.id, project.title]),
  );
  const archivedProjects = new Set(
    projectRows
      .filter((project) => project.editable_cleared_at !== null)
      .map((project) => project.id),
  );
  const storedBackupByProject = new Map<string, string>();
  for (const project of (backupUntilResult.data ?? []) as ProjectBackupRow[]) {
    if (project.backup_until) {
      storedBackupByProject.set(project.id, project.backup_until);
    }
  }

  const approvalByLink = new Map<
    string,
    { count: number; lastVariant: string | null; lastApprovedAt: string | null }
  >();
  for (const approval of (approvalsResult.data ?? []) as ApprovalRow[]) {
    const acc = approvalByLink.get(approval.link_id) ?? {
      count: 0,
      lastVariant: null,
      lastApprovedAt: null,
    };
    acc.count += 1;
    if (!acc.lastVariant) {
      acc.lastVariant = approval.variant_id;
      acc.lastApprovedAt = approval.approved_at;
    }
    approvalByLink.set(approval.link_id, acc);
  }

  const responseByLink = new Map<string, LinkResponseRow>();
  for (const response of (responsesResult.data ?? []) as LinkResponseRow[]) {
    if (response.link_id) responseByLink.set(response.link_id, response);
  }

  /* Defensa extra: si la limpieza no pudo borrar un vencido sin aprobación,
   * jamás se lista ni se muestra su aviso de vencimiento. */
  const visibleLinks = links.filter((link) => {
    const response = responseByLink.get(link.link_id);
    const approvals = approvalByLink.get(link.link_id);
    return !linkShouldBeDeleted(
      {
        expiresAt: link.expires_at,
        decision:
          response?.decision === 'approved' || response?.decision === 'rejected'
            ? response.decision
            : null,
        approvalsCount: approvals?.count ?? 0,
      },
      nowMs,
    );
  });

  /* Respaldo editable del PROYECTO = máximo de sus links, cada uno con el tope
   * global de 15 días desde su creación (aprobado 15 desde la aprobación;
   * pendiente/vencido 7 desde el vencimiento). */
  const linksByProject = new Map<string, LinkRetentionInput[]>();
  for (const link of links) {
    const response = responseByLink.get(link.link_id);
    const approvals = approvalByLink.get(link.link_id);
    const decision =
      response?.decision === 'approved' || response?.decision === 'rejected'
        ? response.decision
        : null;
    const input: LinkRetentionInput = {
      createdAtMs: Date.parse(link.created_at) || 0,
      expiresAtMs: Date.parse(link.expires_at) || 0,
      decision,
      decidedAtMs: response?.decided_at ? Date.parse(response.decided_at) : null,
      lastApprovedAtMs: approvals?.lastApprovedAt ? Date.parse(approvals.lastApprovedAt) : null,
      approvalsCount: approvals?.count ?? 0,
    };
    const list = linksByProject.get(link.project_id) ?? [];
    list.push(input);
    linksByProject.set(link.project_id, list);
  }
  const backupUntilByProject = new Map<string, string>();
  for (const [projectId, projectLinks] of linksByProject) {
    const stored = storedBackupByProject.get(projectId);
    const storedBackup = stored ? Date.parse(stored) : 0;
    const computedBackup = projectBackupDeadlineMs(projectLinks) ?? 0;
    const deadline = Math.max(
      Number.isFinite(storedBackup) ? storedBackup : 0,
      computedBackup,
    );
    if (deadline > 0) {
      backupUntilByProject.set(projectId, new Date(deadline).toISOString());
    }
  }

  const rows: LinkManagementRow[] = visibleLinks.map((link) => {
    const payload =
      link.payload !== null && typeof link.payload === 'object'
        ? (link.payload as {
            mateConfig?: { model?: unknown };
            variants?: unknown;
          })
        : {};

    const modelId =
      typeof payload.mateConfig?.model === 'string' ? payload.mateConfig.model : null;
    const mateModel = modelId ? formatModeloCard(modelId).etiqueta : null;

    const firstVariant = Array.isArray(payload.variants)
      ? (payload.variants[0] as { label?: unknown } | undefined)
      : undefined;
    const variantLabel =
      typeof firstVariant?.label === 'string' && firstVariant.label.trim().length > 0
        ? firstVariant.label.trim()
        : null;

    const response = toPublicLinkResponse(responseByLink.get(link.link_id));
    const approvals = approvalByLink.get(link.link_id);
    const projectName = projectTitle.get(link.project_id) ?? 'Proyecto';
    const linkTitle = normalizeLinkTitle(link.title) ?? projectName;

    return {
      linkId: link.link_id,
      projectId: link.project_id,
      projectTitle: projectName,
      linkTitle,
      version: link.version,
      createdAt: link.created_at,
      expiresAt: link.expires_at,
      approvalsCount: approvals?.count ?? 0,
      lastApprovedVariant: approvals?.lastVariant ?? null,
      decision: response?.decision ?? null,
      decisionVariantId: response?.decisionVariantId ?? null,
      decidedAt: response?.decidedAt ?? null,
      observation: response?.observation ?? null,
      observedAt: response?.observedAt ?? null,
      mateModel,
      variantLabel,
      backupUntil: archivedProjects.has(link.project_id)
        ? null
        : (backupUntilByProject.get(link.project_id) ?? null),
      editableArchived: archivedProjects.has(link.project_id),
    };
  });

  /* Proyectos que siguen editables aunque su link temporal ya se borró. La
   * única acción que sobrevive es abrirlos en el editor. */
  const linkedProjectIds = new Set(rows.map((row) => row.projectId));
  const editableProjectsResult = await service
    .from('projects')
    .select('id, title, backup_until')
    .eq('user_id', user.id)
    .is('editable_cleared_at', null)
    .not('state', 'is', null)
    .not('backup_until', 'is', null)
    .gt('backup_until', new Date(nowMs).toISOString())
    .order('backup_until', { ascending: true })
    .limit(100);

  if (editableProjectsResult.error) {
    console.error('[enlaces editable projects]:', editableProjectsResult.error.message);
  }

  const editableProjects = (
    (editableProjectsResult.data ?? []) as Array<{
      id: string;
      title: string;
      backup_until: string | null;
    }>
  )
    .filter((project) => !linkedProjectIds.has(project.id) && project.backup_until)
    .map((project) => ({
      projectId: project.id,
      title: project.title,
      backupUntil: project.backup_until as string,
    }));

  return (
    <LinksManager
      rows={rows}
      nowMs={nowMs}
      loadError={loadError}
      baseName={headerBaseName}
      logoThumbUrl={headerLogo}
      plan={headerPlan}
      workshopSlug={headerWorkshopSlug}
      userId={user.id}
      freeUsage={freeUsage}
      editableProjects={editableProjects}
    />
  );
}
