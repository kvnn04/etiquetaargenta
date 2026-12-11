'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  ExternalLink,
  FolderOpen,
  Link2,
  MessageCircle,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import Notice from '@/components/ui/notice';
import AppHeader from '@/components/layout/app-header';
import PlanWatcher from '@/components/session/plan-watcher';
import type { Plan } from '@/lib/permissions';
import { cn } from '@/lib/cn';
import { canonicalSiteOrigin } from '@/lib/http/origin';
import {
  canonicalLinkUrl,
  editionBadgeText,
  linkTimeLeftLabel,
  whatsappShareHref,
} from '@/lib/links/states';
import { publicLinkPath } from '@/lib/links/path';
import { formatLinkDate } from '@/lib/links/responses';
import {
  FREE_MONTHLY_LINKS_LIMIT,
  activeLinksLimitFor,
  backupRemainingLabel,
  type FreeLinkUsage,
} from '@/lib/links/retention';
import { LINK_TITLE_MAX, normalizeLinkTitle } from '@/lib/links/title';
import {
  filterAndSortLinks,
  linkExpired,
  linkManagementActive,
  linkManagementState,
  linkShareable,
  type LinkManagementFilter,
  type LinkManagementRow,
  type LinkManagementSort,
} from '@/lib/links/management';

const FILTERS: ReadonlyArray<{ id: LinkManagementFilter; label: string }> = [
  { id: 'todos', label: 'Todos' },
  { id: 'vigente', label: 'Vigentes' },
  { id: 'por_vencer', label: 'Por vencer' },
  { id: 'aprobado', label: 'Aprobados' },
  { id: 'observacion', label: 'Con observación' },
];

function badgeClass(state: ReturnType<typeof linkManagementState>): string {
  switch (state) {
    case 'rechazado':
      return 'border-danger/40 text-danger';
    case 'aprobado':
      return 'border-accent/50 text-accent';
    case 'vigente':
      return 'border-success/40 text-success';
    case 'por_vencer':
      return 'border-warning/40 text-warning';
    default:
      return 'border-line text-muted-soft';
  }
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-line bg-panel px-3.5 py-3">
      <p className="text-sm font-semibold uppercase tracking-[.12em] text-muted-strong">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-foreground">{value}</p>
    </div>
  );
}

export default function LinksManager({
  rows: initialRows,
  nowMs,
  loadError = false,
  baseName,
  logoThumbUrl,
  plan,
  workshopSlug,
  userId,
  freeUsage = null,
  editableProjects = [],
}: {
  rows: LinkManagementRow[];
  /** Instante del render server: evita saltos de hidratación en los badges. */
  nowMs: number;
  loadError?: boolean;
  baseName: string;
  logoThumbUrl?: string | null;
  plan: Plan;
  /** Slug público vigente del taller (la ruta legacy redirige igual). */
  workshopSlug: string;
  /** Cuenta logueada: Realtime de `users` refresca el plan/cupo al instante. */
  userId: string;
  /** Uso mensual FREE (null en PRO): contador persistente de la cuenta. */
  freeUsage?: FreeLinkUsage | null;
  /** Proyectos editables cuyo link ya se borró (solo queda el editor). */
  editableProjects?: Array<{ projectId: string; title: string; backupUntil: string }>;
}) {
  const [rows, setRows] = useState(initialRows);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<LinkManagementFilter>('todos');
  const [sort, setSort] = useState<LinkManagementSort>('recientes');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /* Título editable inline: un solo ENLACE a la vez (cada versión es propia). */
  const [editingTitleFor, setEditingTitleFor] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState('');
  const [titleSaving, setTitleSaving] = useState(false);

  const activeTotal = useMemo(
    () => rows.filter((row) => linkManagementActive(row, nowMs)).length,
    [rows, nowMs],
  );
  const activeLimit = activeLinksLimitFor(plan);
  const monthlyLimitReached =
    freeUsage !== null && freeUsage.monthlyUsed >= freeUsage.monthlyLimit;

  const counts = useMemo(() => {
    const base: Record<LinkManagementFilter, number> = {
      todos: rows.length,
      vigente: 0,
      por_vencer: 0,
      aprobado: 0,
      observacion: 0,
    };
    for (const row of rows) {
      const state = linkManagementState(row, nowMs);
      if (state === 'vigente' || state === 'por_vencer' || state === 'aprobado') {
        base[state] += 1;
      }
      if (row.observation) base.observacion += 1;
    }
    return base;
  }, [rows, nowMs]);

  const visible = useMemo(
    () => filterAndSortLinks(rows, { query, filter, sort, nowMs }),
    [rows, query, filter, sort, nowMs],
  );

  async function copyLink(linkId: string): Promise<void> {
    try {
      const url = canonicalLinkUrl(
        linkId,
        canonicalSiteOrigin(window.location.origin),
        workshopSlug,
      );
      await navigator.clipboard.writeText(url);
      setCopiedId(linkId);
      window.setTimeout(() => {
        setCopiedId((current) => (current === linkId ? null : current));
      }, 1800);
    } catch {
      setError('El navegador bloqueó el portapapeles: copiá el enlace desde el navegador.');
    }
  }

  function shareWhatsApp(linkId: string, title: string): void {
    const url = canonicalLinkUrl(
      linkId,
      canonicalSiteOrigin(window.location.origin),
      workshopSlug,
    );
    window.open(whatsappShareHref(url, title), '_blank', 'noopener,noreferrer');
  }

  async function deleteLink(linkId: string): Promise<void> {
    if (deletingId) return;
    setDeletingId(linkId);
    setError(null);
    try {
      const response = await fetch(`/api/links/${linkId}`, { method: 'DELETE' });
      if (response.status === 401) {
        setError('Tu sesión venció: volvé a iniciar sesión.');
        return;
      }
      if (!response.ok) {
        setError('No se pudo eliminar el enlace. Intentá de nuevo.');
        return;
      }
      setRows((current) => current.filter((row) => row.linkId !== linkId));
      setConfirmDeleteId(null);
    } catch {
      setError('No se pudo eliminar el enlace: revisá la conexión.');
    } finally {
      setDeletingId(null);
    }
  }

  function clearFilters(): void {
    setQuery('');
    setFilter('todos');
  }

  function startTitleEdit(linkId: string, currentTitle: string): void {
    setEditingTitleFor(linkId);
    setTitleDraft(currentTitle);
    setError(null);
  }

  async function saveTitle(linkId: string): Promise<void> {
    if (titleSaving) return;
    const normalized = normalizeLinkTitle(titleDraft);
    if (!normalized) {
      setError('El nombre del enlace no puede quedar vacío.');
      return;
    }
    setTitleSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/links/${linkId}/title`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: normalized }),
      });
      if (response.status === 401) {
        setError('Tu sesión venció: volvé a iniciar sesión.');
        return;
      }
      const data = (await response.json().catch(() => null)) as { title?: unknown } | null;
      if (!response.ok) {
        setError('No se pudo guardar el nombre del enlace. Intentá de nuevo.');
        return;
      }
      const title =
        typeof data?.title === 'string' && data.title.trim().length > 0
          ? data.title
          : normalized;
      setRows((current) =>
        current.map((row) => (row.linkId === linkId ? { ...row, linkTitle: title } : row)),
      );
      setEditingTitleFor(null);
    } catch {
      setError('No se pudo guardar el nombre del enlace: revisá la conexión.');
    } finally {
      setTitleSaving(false);
    }
  }

  return (
    <>
      <PlanWatcher userId={userId} />
      <AppHeader baseName={baseName} logoThumbUrl={logoThumbUrl} plan={plan} />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-8 pb-28 lg:pb-12">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-3xl font-semibold tracking-tight text-foreground">
            <Link2 className="size-6 text-accent" aria-hidden /> Mis enlaces
          </h1>
          <p className="mt-2 max-w-2xl text-base leading-relaxed text-muted-strong">
            Todas las propuestas que compartiste, con la respuesta de cada cliente en un solo
            lugar.
          </p>
        </div>
        <Link
          href="/editor?nuevo=1"
          className={cn(buttonVariants({ variant: 'primary', size: 'md' }))}
        >
          Nuevo diseño
        </Link>
      </header>

      <div className="grid grid-cols-3 gap-2">
        <Stat label="Enlaces" value={rows.length} />
        <Stat label="Activos (esperando respuesta)" value={`${activeTotal}/${activeLimit}`} />
        <Stat label="Con observación" value={counts.observacion} />
      </div>

      {freeUsage && (
        <p className="rounded-xl border border-line bg-panel px-3.5 py-2.5 text-sm leading-relaxed text-muted-strong">
          <span className="font-semibold tabular-nums text-foreground/90">
            {activeTotal}/{activeLimit} activos
          </span>{' '}
          ·{' '}
          <span
            className={
              monthlyLimitReached
                ? 'font-semibold tabular-nums text-warning'
                : 'font-semibold tabular-nums text-foreground/90'
            }
          >
            {freeUsage.monthlyUsed}/{FREE_MONTHLY_LINKS_LIMIT} usados este mes
          </span>
          {monthlyLimitReached && (
            <span className="text-warning">
              {' '}
              · cupo FREE agotado: se renueva el 1° del mes siguiente.
            </span>
          )}
        </p>
      )}

      {editableProjects.length > 0 && (
        <section className="rounded-xl border border-line bg-panel p-4">
          <h2 className="text-base font-semibold text-foreground">
            Proyectos editables sin enlace activo
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-strong">
            El enlace temporal ya se eliminó, pero podés seguir editando el proyecto.
          </p>
          <ul className="mt-3 space-y-2">
            {editableProjects.map((project) => {
              const remaining = backupRemainingLabel(
                Date.parse(project.backupUntil) || 0,
                nowMs,
              );
              return (
                <li
                  key={project.projectId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground/90">
                      {project.title}
                    </p>
                    {remaining && (
                      <p className="text-sm text-muted">Quedan {remaining} para editarlo.</p>
                    )}
                  </div>
                  <Link
                    href={`/editor?project=${project.projectId}`}
                    className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
                  >
                    <FolderOpen className="size-4" /> Abrir proyecto en el editor
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {loadError && (
        <Notice
          tone="warning"
          title="No pudimos cargar todos tus enlaces"
          action={
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="font-semibold underline underline-offset-2 hover:text-foreground"
            >
              Recargar
            </button>
          }
        >
          Revisá tu conexión y volvé a intentar.
        </Notice>
      )}
      {error && (
        <Notice
          tone="danger"
          title="No se pudo completar la acción"
          className="sticky top-20 z-30 shadow-xl shadow-black/40"
          action={
            <button
              type="button"
              onClick={() => setError(null)}
              className="font-semibold underline underline-offset-2 hover:text-foreground"
            >
              Cerrar
            </button>
          }
        >
          {error}
        </Notice>
      )}

      <section className="rounded-xl border border-line bg-panel p-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-soft"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar por enlace, proyecto, modelo, observación…"
              aria-label="Buscar enlaces"
              className="h-11 w-full rounded-lg border border-line bg-surface pl-9 pr-9 text-base text-foreground outline-none placeholder:text-muted-soft focus:border-accent/60"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-soft hover:text-foreground/90"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as LinkManagementSort)}
            aria-label="Ordenar enlaces"
            className="h-11 rounded-lg border border-line bg-surface px-3 text-base text-foreground outline-none focus:border-accent/60"
          >
            <option value="recientes">Más recientes</option>
            <option value="vence_pronto">Vencen antes</option>
            <option value="proyecto">Por proyecto</option>
          </select>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {FILTERS.map((entry) => {
            const active = filter === entry.id;
            const count = counts[entry.id];
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => setFilter(entry.id)}
                aria-pressed={active}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-semibold transition',
                  active
                    ? 'border-accent/50 bg-accent/15 text-accent'
                    : 'border-line text-muted hover:border-line-strong hover:text-foreground/90',
                )}
              >
                {entry.label}
                {count > 0 && (
                  <span className={cn('text-sm', active ? 'text-accent/80' : 'text-muted')}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <div className="flex items-center justify-between gap-2">
        <p className="text-base text-muted-strong">
          {visible.length} de {rows.length} enlaces
          {query.trim() ? ` para “${query.trim()}”` : ''}
        </p>
        {(query || filter !== 'todos') && (
          <button
            type="button"
            onClick={clearFilters}
            className="text-sm font-semibold text-accent hover:underline"
          >
            Limpiar filtros
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <section className="rounded-xl border border-dashed border-line bg-panel p-8 text-center">
          <Link2 className="mx-auto size-8 text-muted-soft" aria-hidden />
          <h2 className="mt-2 text-lg font-semibold text-foreground">
            Todavía no compartiste ninguna propuesta
          </h2>
          <p className="mx-auto mt-2 max-w-md text-base leading-relaxed text-muted-strong">
            Cargá un diseño en el editor y usá «Compartir con tu cliente». Acá vas a ver las
            respuestas y el historial de cada propuesta.
          </p>
          <Link
            href="/editor?nuevo=1"
            className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'mt-4')}
          >
            Ir al editor
          </Link>
        </section>
      ) : visible.length === 0 ? (
        <section className="rounded-xl border border-dashed border-line bg-panel p-8 text-center">
          <Search className="mx-auto size-8 text-muted-soft" aria-hidden />
          <h2 className="mt-2 text-lg font-semibold text-foreground">No hay enlaces que coincidan</h2>
          <p className="mt-2 text-base text-muted-strong">
            Probá con otro texto o quitá los filtros para ver todos tus enlaces.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className={cn(buttonVariants({ variant: 'outline', size: 'md' }), 'mt-4')}
          >
            Limpiar filtros
          </button>
        </section>
      ) : (
        <ul className="space-y-2">
          {visible.map((row) => {
            const state = linkManagementState(row, nowMs);
            const timeLeft = linkTimeLeftLabel(Date.parse(row.expiresAt) || 0, nowMs);
            const expired = linkExpired(row, nowMs);
            /* Copiar/compartir solo mientras el link está vigente y el
             * proyecto todavía se puede editar. Un proyecto archivado puede
             * tener un link viejo aún visible, pero ya no se comparte. */
            const shareable = linkShareable(row, nowMs);
            const backupMs = row.backupUntil ? Date.parse(row.backupUntil) : Number.NaN;
            const backupLabel = Number.isFinite(backupMs)
              ? backupRemainingLabel(backupMs, nowMs)
              : null;
            const linkPath = publicLinkPath(row.linkId, workshopSlug);
            const projectPath = `/editor?project=${row.projectId}`;
            const observationTitle =
              row.decision === 'rejected' ? 'Motivo del rechazo' : 'Observación del cliente';

            return (
              <li key={row.linkId} className="rounded-xl border border-line bg-panel p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'rounded-full border px-2.5 py-1 text-sm font-semibold uppercase tracking-wide',
                          badgeClass(state),
                        )}
                      >
                        {editionBadgeText(state)}
                      </span>
                      {editingTitleFor === row.linkId ? (
                        <span className="flex items-center gap-1">
                          <input
                            type="text"
                            autoFocus
                            value={titleDraft}
                            maxLength={LINK_TITLE_MAX}
                            onChange={(event) => setTitleDraft(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') void saveTitle(row.linkId);
                              if (event.key === 'Escape') setEditingTitleFor(null);
                            }}
                            aria-label={`Editar nombre del enlace ${row.linkId}`}
                            className="h-9 w-64 rounded-md border border-line-strong bg-surface px-2.5 text-base text-foreground outline-none focus:border-accent/60"
                          />
                          <button
                            type="button"
                            onClick={() => void saveTitle(row.linkId)}
                            disabled={titleSaving}
                            aria-label="Guardar nombre del enlace"
                            title="Guardar nombre"
                            className="rounded-md p-1 text-success hover:bg-foreground/[.04] disabled:opacity-60"
                          >
                            <Check className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTitleFor(null)}
                            disabled={titleSaving}
                            aria-label="Cancelar edición del nombre"
                            title="Cancelar"
                            className="rounded-md p-1 text-muted-soft hover:bg-foreground/[.04] hover:text-foreground/90 disabled:opacity-60"
                          >
                            <X className="size-3.5" />
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startTitleEdit(row.linkId, row.linkTitle)}
                          title="Editar nombre de este enlace"
                          className="group flex max-w-[18rem] items-center gap-1 text-left"
                        >
                          <span className="truncate text-base font-semibold text-foreground/90 group-hover:text-foreground">
                            {row.linkTitle}
                          </span>
                          <Pencil className="size-3.5 shrink-0 text-muted-soft group-hover:text-accent" />
                        </button>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      {expired ? (
                        <span className="font-mono text-base font-semibold text-muted-soft">
                          {linkPath}
                        </span>
                      ) : (
                        <a
                          href={linkPath}
                          target="_blank"
                          rel="noreferrer"
                          title="Abrir vista del cliente"
                          className="font-mono text-base font-semibold text-accent hover:underline"
                        >
                          {linkPath}
                        </a>
                      )}
                      <span className="text-sm text-muted">v{row.version}</span>
                      {row.mateModel && (
                        <span className="text-sm text-muted">· {row.mateModel}</span>
                      )}
                      {row.variantLabel && (
                        <span className="text-sm text-muted">· {row.variantLabel}</span>
                      )}
                      {row.approvalsCount > 0 && (
                        <span className="text-sm text-success">
                          · {row.approvalsCount} aprobación{row.approvalsCount === 1 ? '' : 'es'}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-sm text-muted">
                      Creado {formatLinkDate(row.createdAt)}
                      {state === 'aprobado'
                        ? ` · Aprobado${row.decidedAt ? ` ${formatLinkDate(row.decidedAt)}` : ''}`
                        : state === 'rechazado'
                          ? ` · Rechazado${row.decidedAt ? ` ${formatLinkDate(row.decidedAt)}` : ''}`
                          : ` · Vence ${formatLinkDate(row.expiresAt)} (${timeLeft})`}
                    </p>
                    {row.editableArchived ? (
                      <p className="mt-1 text-sm leading-relaxed text-info">
                        Proyecto archivado: se conserva el historial, pero ya no se puede compartir.
                      </p>
                    ) : backupLabel ? (
                      <p className="mt-1 text-sm leading-relaxed text-muted">
                        Quedan {backupLabel} para editar este proyecto (hasta el{' '}
                        {formatLinkDate(row.backupUntil ?? null)}). Descargá la ficha antes de esa
                        fecha.
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (shareable) void copyLink(row.linkId);
                      }}
                      aria-disabled={!shareable}
                      aria-label={
                        row.editableArchived
                          ? `Proyecto archivado: no se puede copiar ${row.linkId}`
                          : expired
                            ? `Enlace no disponible: no se puede copiar ${row.linkId}`
                            : `Copiar enlace ${row.linkId}`
                      }
                      title={
                        row.editableArchived
                          ? 'El respaldo del proyecto se limpió: no se puede compartir'
                          : expired
                            ? 'El enlace ya no está disponible para compartir'
                            : 'Copiar enlace'
                      }
                      className={cn(
                        'rounded-md p-2',
                        !shareable
                          ? 'cursor-not-allowed text-muted-soft/55'
                          : 'text-muted-soft hover:bg-foreground/[.04] hover:text-foreground/90',
                      )}
                    >
                      {copiedId === row.linkId && shareable ? (
                        <Check className="size-4 text-success" />
                      ) : (
                        <Copy className="size-4" />
                      )}
                    </button>
                    {!expired && (
                      <a
                        href={linkPath}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Abrir enlace ${row.linkId}`}
                        title="Abrir vista del cliente"
                        className="rounded-md p-2 text-muted-soft hover:bg-foreground/[.04] hover:text-foreground/90"
                      >
                        <ExternalLink className="size-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (shareable) shareWhatsApp(row.linkId, row.linkTitle);
                      }}
                      aria-disabled={!shareable}
                      aria-label={
                        row.editableArchived
                          ? `Proyecto archivado: no se puede compartir ${row.linkId}`
                          : expired
                            ? `Enlace no disponible: no se puede compartir ${row.linkId}`
                            : `Compartir enlace ${row.linkId} por WhatsApp`
                      }
                      title={
                        row.editableArchived
                          ? 'El respaldo del proyecto se limpió: no se puede compartir'
                          : expired
                            ? 'El enlace ya no está disponible para compartir'
                            : 'Compartir por WhatsApp'
                      }
                      className={cn(
                        'rounded-md p-2',
                        !shareable
                          ? 'cursor-not-allowed text-muted-soft/55'
                          : 'text-muted-soft hover:bg-foreground/[.04] hover:text-success',
                      )}
                    >
                      <MessageCircle className="size-4" />
                    </button>
                    <a
                      href={projectPath}
                      aria-label={
                        row.editableArchived
                          ? `Ver aviso de proyecto archivado de ${row.linkId}`
                          : `Abrir proyecto de ${row.linkId}`
                      }
                      title={
                        row.editableArchived
                          ? 'Ver aviso de proyecto archivado'
                          : 'Abrir proyecto en el editor'
                      }
                      className="rounded-md p-2 text-muted-soft hover:bg-foreground/[.04] hover:text-foreground/90"
                    >
                      <FolderOpen className="size-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDeleteId((current) =>
                          current === row.linkId ? null : row.linkId,
                        )
                      }
                      disabled={deletingId !== null}
                      aria-label={`Eliminar enlace ${row.linkId}`}
                      title="Eliminar enlace"
                      className={cn(
                        'rounded-md p-1.5 hover:bg-foreground/[.04]',
                        confirmDeleteId === row.linkId
                          ? 'text-danger'
                          : 'text-muted-soft hover:text-danger',
                      )}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>

                {row.observation && (
                  <details className="mt-2 rounded-md border border-line bg-surface-soft px-3 py-2.5">
                    <summary className="cursor-pointer text-sm font-semibold text-info">
                      {observationTitle}
                    </summary>
                    <p className="mt-1 whitespace-pre-wrap break-words text-base leading-relaxed text-foreground/90">
                      {row.observation}
                    </p>
                    <p className="mt-1 text-sm text-muted">
                      {formatLinkDate(row.observedAt)}
                    </p>
                  </details>
                )}

                {confirmDeleteId === row.linkId && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-danger/30 bg-danger/10 px-3 py-2">
                    <span className="text-base text-danger">
                      ¿Eliminar {linkPath} y sus respuestas?
                    </span>
                    <button
                      type="button"
                      onClick={() => void deleteLink(row.linkId)}
                      disabled={deletingId === row.linkId}
                      className="rounded-md border border-danger/40 px-2.5 py-1 text-sm font-semibold text-danger hover:bg-danger/20 disabled:opacity-60"
                    >
                      {deletingId === row.linkId ? 'Eliminando…' : 'Sí, eliminar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      disabled={deletingId === row.linkId}
                      className="px-2 py-1 text-sm text-muted-strong hover:text-foreground disabled:opacity-60"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      </div>
    </>
  );
}
