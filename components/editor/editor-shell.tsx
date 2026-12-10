'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Camera,
  CheckCircle2,
  FileDown,
  FileEdit,
  Link2,
  Lock,
  Move3d,
} from 'lucide-react';
import { gate, type Capability, type Plan } from '@/lib/permissions';
import { resolveBranding } from '@/lib/branding';
import {
  CATALOG,
  isBoardProduct,
  isBoxProduct,
  isMateBoxProduct,
  isThermoProduct,
  isTorpedoProduct,
  resolveProduct,
} from '@/lib/catalog';
import { thermoAssetAspect } from '@/lib/compose-thermo-engraving';
import { boxAssetAspect } from '@/lib/compose-box-print';
import { boardAssetAspect } from '@/lib/compose-board-print';
import { mateBoxAssetAspect } from '@/lib/compose-matebox-print';
import { overflowBannerText, type OverflowCheck } from '@/lib/overflow';
import { torpedoOverflowBannerText } from '@/lib/torpedo-design';
import { captureFichaSnapshot, currentOverflowCheck } from '@/lib/quote/snapshot';
import { torpedoDimensions } from '@/lib/torpedo-geometry';
import { useDialogFocus } from '@/lib/ui/use-dialog-focus';
import TopBar from '@/components/editor/top-bar';
import PaywallModal, { type PriceInfo } from '@/components/paywall/paywall-modal';
import QuoteModal from '@/components/quote/quote-modal';
import { runFotoHdExport } from '@/components/quote/foto-hd';
import PlanWatcher from '@/components/session/plan-watcher';
import ProductSelector from '@/components/studio/product-selector';
import DimensionsCard from '@/components/studio/dimensions-card';
import TorpedoDimensionsCard from '@/components/studio/torpedo-dimensions-card';
import ColorPickerCard from '@/components/studio/color-picker-card';
import ThermoColorCard from '@/components/studio/thermo-color-card';
import BoxColorCard from '@/components/studio/box-color-card';
import BoardWoodCard from '@/components/studio/board-wood-card';
import MateBoxCard from '@/components/studio/matebox-card';
import DesignCard from '@/components/studio/design-card';
import ImperialDesignCard from '@/components/studio/imperial-design-card';
import TorpedoDesignCard from '@/components/studio/torpedo-design-card';
import LinkModal from '@/components/links/link-modal';
import AutoGiroBar from '@/components/studio/auto-giro-bar';
import LegalFooter from '@/components/legal/legal-footer';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { cn } from '@/lib/cn';
import {
  DEV_DRAFT_KEY,
  defaultSnapshot,
  draftApplies,
  loadLatestProject,
  loadLocalDraft,
  type InitialProject,
} from '@/lib/projects/persistence';
import { restoreDesignAsset } from '@/lib/design-raster';
import {
  PROJECT_TITLE_MAX,
  defaultProjectTitle,
  normalizeProjectTitle,
} from '@/lib/projects/title';
import { useProjectPersistence } from '@/lib/projects/use-autosave';
import { useEditorStore } from '@/lib/store/editor';
import { Button } from '@/components/ui/button';

/**
 * La escena se carga lazy y sin SSR (R3F/Canvas es client-only): así la shell
 * hidrata siempre, y el motor 3D (three ~600 kB) no entra en el HTML inicial.
 */
const StudioScene = dynamic(() => import('@/components/studio/studio-scene'), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 flex items-center justify-center">
      <div className="text-center">
        <Box className="mx-auto h-8 w-8 animate-pulse text-accent" />
        <p className="mt-3 text-xs text-white/60">Cargando escena 3D…</p>
      </div>
    </div>
  ),
});

export interface ShellProfile {
  exists: boolean;
  baseName: string;
  /** Nombre comercial definido en el Perfil (posición 2). */
  brandName: string | null;
  /** Slug único del nombre comercial para la URL pública (sin fila ⇒ `taller`). */
  workshopSlug: string;
  plan: Plan;
  graceExpiresAt: string | null;
  /** URL firmada del thumb del logo (solo para el header del propio taller). */
  logoThumbUrl?: string | null;
  /** Pos 9 (R4): pie de la Ficha con CTA de WhatsApp. */
  whatsappE164: string | null;
  /** Pos 9 (R4): pie de la Ficha con el handle de Instagram. */
  instagramHandle: string | null;
}

/* Acciones pay-gated — pos 9: Foto HD y Ficha Técnica YA EXPORTAN (ticket R7
 * + confirmación de desborde). "Ficha" abre el modal #quoteModal para AMBOS
 * planes (FREE ve la grilla con candado: al exportar, el server responde 402
 * y abre el Paywall — jamás una decisión client-side). */
type GatedActionKind = 'foto' | 'ficha' | 'link';
const GATED_ACTIONS: Array<{
  cap: Capability;
  label: string;
  icon: typeof Camera;
  action: GatedActionKind;
}> = [
  { cap: 'export.hd', label: 'Descargar foto HD', icon: Camera, action: 'foto' },
  { cap: 'export.hd', label: 'Generar ficha técnica', icon: FileDown, action: 'ficha' },
  { cap: 'links.generate', label: 'Compartir con tu cliente', icon: Link2, action: 'link' },
];

/* CTA del confirm de desborde para la Foto HD (R5 spec_escala). El publish del
 * Enlace Comercial (10A) manda los SUYOS desde su modal (PUBLISH_CONFIRM_CTAS):
 * la shell JAMÁS inventa la voz del llamador. */
const FICHA_EXPORT_CTAS = ['Exportar de todas formas', 'Volver a ajustar'] as const;

function graceDaysLeft(graceExpiresAt: string | null): number | null {
  if (!graceExpiresAt) return null;
  const diff = Date.parse(graceExpiresAt) - Date.now();
  if (Number.isNaN(diff)) return null;
  return Math.max(0, Math.ceil(diff / 86_400_000));
}

/**
 * Chip de estado del autosave (spec §5: "al abrir el simulador se restaura el
 * último mateModel guardado" — muestra que no hay trabajo perdido).
 */
function SaveChip({ dirty, lastSavedAt }: { dirty: boolean; lastSavedAt: string | null }) {
  const label = dirty
    ? 'Guardando…'
    : lastSavedAt
      ? `Guardado ${new Date(lastSavedAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`
      : 'Sincronizado';
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium tabular-nums ${
        dirty
          ? 'border-accent/30 bg-accent/10 text-accent'
          : 'border-success/25 bg-success/10 text-success'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
          dirty ? 'animate-pulse bg-accent' : 'bg-success'
        }`}
      />
      {label}
    </span>
  );
}

export default function EditorShell({
  userId,
  profile,
  legalVersions,
  devBypass = false,
  initialPaywallOpen = false,
  initialProject = null,
  projectUnavailable = false,
  projectArchived = false,
  archivedProjectTitle = null,
  newProject = false,
}: {
  userId: string;
  profile: ShellProfile;
  /** Posición 12 (R13.7/R13.13): versiones vigentes leídas SERVER-SIDE. */
  legalVersions: { terms: string; privacy: string };
  /** DEV ONLY: sin sesión ni backend; el autosave vive en localStorage. */
  devBypass?: boolean;
  /** Posición 13: “Reactivar PRO” abre el paywall normal en el editor. */
  initialPaywallOpen?: boolean;
  /** Proyecto ya validado server-side (ownership) + diseño persistido. */
  initialProject?: InitialProject | null;
  /** `?project=` inválido/ajeno/inexistente: aviso neutro, sin filtrar datos. */
  projectUnavailable?: boolean;
  /** El respaldo editable ya se limpió: el historial vive en «Mis enlaces». */
  projectArchived?: boolean;
  /** Título del proyecto archivado (para el aviso, sin cargar su estado). */
  archivedProjectTitle?: string | null;
  /** «Nuevo diseño»: arranca un proyecto en blanco (sin reusar el último). */
  newProject?: boolean;
}) {
  const [price, setPrice] = useState<PriceInfo | null>(null);
  const [priceError, setPriceError] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(initialPaywallOpen);
  const [actionHint, setActionHint] = useState<string | null>(null);
  const [designRestoreError, setDesignRestoreError] = useState(false);
  /* R7: estado del auto-giro — dispositivo solamente, NO se persiste. La
   * interacción sobre el lienzo (OrbitControls 'start') pausa el giro y queda
   * en pausa hasta que el tallerista lo reactive con el botón. */
  const [spinning, setSpinning] = useState(false);
  const pauseSpin = useCallback(() => setSpinning(false), []);
  /* Atajo de cámara "Ver grabado": estado de DISPOSITIVO (como el giro), no
   * viaja al proyecto. Encuadra la corona (o la banda del Torpedo) para leer
   * el trazado de canto. */
  const [engravingView, setEngravingView] = useState(false);

  /* Estructura del panel derecho: 3 pasos (modelo → materiales/medidas → arte)
   * y, en Imperial/Torpedo, dos zonas de diseño. Es estado de VISTA: no viaja
   * al proyecto ni cambia ningún contrato del editor. */
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [designZone, setDesignZone] = useState<'main' | 'extra'>('main');
  const stepScrollRef = useRef<HTMLDivElement | null>(null);

  /* ── Pos 9: Ficha Técnica (modal #quoteModal) + Foto HD ───────────────────
   * obsText: R5/§5 — el texto libre es de SESIÓN (memoria de la shell): si el
   * modal se cierra y re-abre, las observaciones sobreviven; JAMÁS viaja al
   * jsonb de projects. */
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [obsText, setObsText] = useState('');
  const [fotoBusy, setFotoBusy] = useState(false);
  /* Pos 10A: modal del Enlace Comercial + linkId VIGENTE del proyecto (la
   * versión más nueva sin expirar) que se estampa en la Ficha (input dejado
   * en PASSTHROUGH por pos 9). */
  const [linkOpen, setLinkOpen] = useState(false);
  const [activeLinkId, setActiveLinkId] = useState<string | null>(null);
  const [activeLinkTitle, setActiveLinkTitle] = useState<string | null>(null);
  /* R5 spec_escala + R7 10A: confirmación de desborde como mini-diálogo
   * REUTILIZABLE — los CTA los manda el llamador (foto: "Exportar de todas
   * formas"; publish del enlace: "Publicar de todas formas"). */
  const [overflowConfirm, setOverflowConfirm] = useState<{
    check: OverflowCheck;
    ctas: readonly string[];
  } | null>(null);
  const overflowResolveRef = useRef<((ok: boolean) => void) | null>(null);

  const askOverflowConfirm = useCallback(
    (check: OverflowCheck, ctas: readonly string[] = FICHA_EXPORT_CTAS): Promise<boolean> => {
      return new Promise((resolve) => {
        overflowResolveRef.current = resolve;
        setOverflowConfirm({ check, ctas });
      });
    },
    [],
  );

  const answerOverflowConfirm = useCallback((ok: boolean) => {
    setOverflowConfirm(null);
    overflowResolveRef.current?.(ok);
    overflowResolveRef.current = null;
  }, []);

  const overflowDialogRef = useDialogFocus<HTMLDivElement>(
    overflowConfirm !== null,
    () => answerOverflowConfirm(false),
  );

  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const router = useRouter();
  const mateModel = useEditorStore((s) => s.mateModel);
  const setMateModel = useEditorStore((s) => s.setMateModel);

  useEffect(() => {
    setDesignZone('main');
  }, [mateModel]);

  useEffect(() => {
    stepScrollRef.current?.scrollTo({ top: 0 });
  }, [step]);

  const product = useMemo(() => resolveProduct(mateModel), [mateModel]);
  const thermo = isThermoProduct(product);
  const box = isBoxProduct(product);
  const board = isBoardProduct(product);
  const matebox = isMateBoxProduct(product);
  const torpedo = isTorpedoProduct(product);
  const dirty = useEditorStore((s) => s.dirty);
  const lastSavedAt = useEditorStore((s) => s.lastSavedAt);
  const offlineDraft = useEditorStore((s) => s.offlineDraft);
  /* R3 (pos 8): el contador del demo se AGOTA al cargar el primer diseño — el
   * asset es de sesión (el upload real al Storage llega en pos 10), así que el
   * badge cuenta el asset EN MEMORIA: reemplazo libre dentro del mismo slot. */
  const designAsset = useEditorStore((s) => s.designAsset);
  /* Pos 10A: projectId del store — el modal publica el diseño vigente. */
  const projectId = useEditorStore((s) => s.projectId);
  const freeDemo = profile.plan === 'free';
  const imperial = product.id === 'imperial';
  const needsDimensions = !thermo && !box && !board && !matebox;

  /* Acciones pay-gated del dock inferior (mismos contratos y permisos que la
   * tarjeta Exportar anterior; el orden visual sigue al mockup). */
  const fotoEntry = GATED_ACTIONS.find((entry) => entry.action === 'foto')!;
  const fichaEntry = GATED_ACTIONS.find((entry) => entry.action === 'ficha')!;
  const shareEntry = GATED_ACTIONS.find((entry) => entry.action === 'link')!;

  /* ── Título del proyecto (editable; default «Producto · DD/MM») ───────────
   * El input es la única fuente de verdad en la shell. El server asigna el
   * default al insertar el proyecto; si el taller escribió un título antes
   * del primer guardado, se manda por PATCH apenas existe el projectId. */
  const [projectTitle, setProjectTitle] = useState(initialProject?.title ?? '');
  const [titleSaving, setTitleSaving] = useState(false);
  const [titleError, setTitleError] = useState(false);
  const titleSavedRef = useRef(initialProject?.title ?? '');
  const titleTouchedRef = useRef(false);
  const titleProjectRef = useRef<string | null>(initialProject?.projectId ?? null);

  useEffect(() => {
    if (!initialProject) return;
    if (titleProjectRef.current === initialProject.projectId) return;
    titleProjectRef.current = initialProject.projectId;
    titleSavedRef.current = initialProject.title;
    titleTouchedRef.current = false;
    setProjectTitle(initialProject.title);
    setTitleError(false);
  }, [initialProject]);

  useEffect(() => {
    if (!projectId || titleProjectRef.current === projectId) return;
    titleProjectRef.current = projectId;
    if (!titleSavedRef.current) {
      /* Proyecto recién insertado: el server ya guardó el default. */
      const fallback = defaultProjectTitle(useEditorStore.getState().mateModel);
      titleSavedRef.current = fallback;
      setProjectTitle((current) => current || fallback);
    }
  }, [projectId]);

  useEffect(() => {
    if (devBypass || !projectId || !titleTouchedRef.current) return;
    const normalized = normalizeProjectTitle(projectTitle);
    if (!normalized || normalized === titleSavedRef.current) return;
    const targetProjectId = projectId;
    const timer = setTimeout(() => {
      setTitleSaving(true);
      setTitleError(false);
      void fetch(`/api/projects/${targetProjectId}/title`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: normalized }),
      })
        .then((res) => {
          if (!res.ok) throw new Error(String(res.status));
          /* El PATCH puede volver después de «Nuevo diseño»: no debe pisar
           * el estado del proyecto nuevo. */
          if (titleProjectRef.current !== targetProjectId) return;
          titleSavedRef.current = normalized;
        })
        .catch(() => {
          if (titleProjectRef.current === targetProjectId) setTitleError(true);
        })
        .finally(() => setTitleSaving(false));
    }, 700);
    return () => clearTimeout(timer);
  }, [projectTitle, projectId, devBypass]);

  function handleTitleBlur(): void {
    const normalized = normalizeProjectTitle(projectTitle);
    if (normalized) {
      setProjectTitle(normalized);
      return;
    }
    /* Vacío: default «Producto · DD/MM» (y PATCH si el proyecto ya existe). */
    if (!projectId) {
      titleTouchedRef.current = false;
      setProjectTitle('');
      return;
    }
    titleTouchedRef.current = true;
    setProjectTitle(defaultProjectTitle(mateModel));
  }

  /* El mismo input en dos lugares según breakpoint: header (xl+) y Paso 1
   * (mobile/tablet). Es el MISMO estado y los MISMOS handlers. */
  function renderTitleField(variant: 'header' | 'panel') {
    if (variant === 'header') {
      return (
        <div className="relative hidden min-w-0 items-center gap-2 rounded-lg border border-line bg-foreground/[.03] px-2.5 py-1.5 transition-colors focus-within:border-accent/50 focus-within:bg-foreground/[.05] xl:flex">
          <FileEdit className="h-3.5 w-3.5 shrink-0 text-muted-soft" aria-hidden />
          <input
            id="project-title"
            type="text"
            value={projectTitle}
            maxLength={PROJECT_TITLE_MAX}
            onChange={(event) => {
              titleTouchedRef.current = true;
              setProjectTitle(event.target.value);
            }}
            onBlur={handleTitleBlur}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
            }}
            placeholder="Producto · dd/mm"
            aria-label="Nombre del proyecto"
            className="w-40 min-w-0 bg-transparent text-[13px] font-medium text-foreground outline-none placeholder:text-muted-soft 2xl:w-56"
          />
          <SaveChip dirty={dirty || titleSaving} lastSavedAt={lastSavedAt} />
          {titleError && (
            <span
              role="alert"
              className="absolute left-0 top-full z-50 mt-1 whitespace-nowrap rounded-md border border-danger/30 bg-panel px-2 py-1 text-[10px] text-danger shadow-lg"
            >
              No pudimos guardar el nombre. Reintentá.
            </span>
          )}
        </div>
      );
    }

    return (
      <div className="xl:hidden">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="project-title-panel"
            className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted-soft"
          >
            Nombre del proyecto
          </label>
          <SaveChip dirty={dirty || titleSaving} lastSavedAt={lastSavedAt} />
        </div>
        <input
          id="project-title-panel"
          type="text"
          value={projectTitle}
          maxLength={PROJECT_TITLE_MAX}
          onChange={(event) => {
            titleTouchedRef.current = true;
            setProjectTitle(event.target.value);
          }}
          onBlur={handleTitleBlur}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
          placeholder="Producto · dd/mm"
          className="mt-1.5 h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-foreground outline-none transition placeholder:text-muted-soft hover:border-line-strong focus:border-accent/60 focus:ring-2 focus:ring-accent/15"
        />
        <p className="mt-1.5 text-[11px] text-muted-soft">
          Se usa para ordenar tus proyectos en Mis enlaces.
        </p>
        {titleError && (
          <p className="mt-1 text-xs text-danger">No pudimos guardar el nombre. Reintentá.</p>
        )}
      </div>
    );
  }

  /* Restore del proyecto (R1 Happy Path: "restaura su último proyecto
   * guardado… camionero por defecto si no existe estado"). En producción el
   * SERVER ya resolvió el proyecto y validó ownership:
   *   · `?project=` ⇒ ESE proyecto (no el último);
   *   · sin param ⇒ el más reciente.
   * El draft local SOLO pisa si pertenece al mismo proyecto y es más nuevo
   * (last-write-wins §6). El diseño original persistido se descarga aparte
   * con la URL firmada que el server entregó al dueño. */
  useEffect(() => {
    if (devBypass && !newProject) {
      // DEV ONLY: sin sesión no hay proyecto en Supabase; manda el draft local
      // aislado del bypass (el borrador real no se toca).
      const draft = loadLocalDraft(DEV_DRAFT_KEY);
      if (draft) {
        useEditorStore.getState().restoreState(draft.state, null);
        useEditorStore.getState().markDirty();
      }
      return;
    }

    /* «Nuevo diseño»: el store puede conservar el proyecto anterior (SPA).
     * Se limpia a un snapshot en blanco y el primer cambio crea un proyecto
     * nuevo — jamás se reusa ni se pisa el último proyecto. */
    if (newProject) {
      const store = useEditorStore.getState();
      store.restoreState(defaultSnapshot(), null);
      titleProjectRef.current = null;
      titleSavedRef.current = '';
      titleTouchedRef.current = false;
      setProjectTitle('');
      setTitleSaving(false);
      setTitleError(false);
      return;
    }

    if (initialProject) {
      const store = useEditorStore.getState();
      /* Idempotente ante router.refresh() (PlanWatcher, Realtime): si el store
       * YA apunta a este proyecto, no re-restauramos el snapshot server — así
       * un refresh no pisa ediciones en curso. Sí completamos el diseño si
       * todavía no está en memoria (primer render / StrictMode). */
      if (store.projectId !== initialProject.projectId) {
        const draft = loadLocalDraft();
        const useDraft = draftApplies(draft, {
          projectId: initialProject.projectId,
          updatedAt: initialProject.updatedAt,
        });
        const state = useDraft && draft ? draft.state : initialProject.state;
        store.restoreState(state, initialProject.projectId);
        if (useDraft) store.markDirty();
      }

      if (!initialProject.design) return;
      if (useEditorStore.getState().designAsset) return;

      const targetProjectId = initialProject.projectId;
      void (async () => {
        try {
          const restored = await restoreDesignAsset(initialProject.design!);
          const current = useEditorStore.getState();
          if (current.projectId !== targetProjectId) return; // cambió de proyecto
          if (current.designAsset) return; // el tallerista ya cargó otro archivo
          current.loadDesignAsset(restored.asset);
          current.setInkEnvelope(restored.inkEnvelope);
          current.setInkScanDegraded(restored.degraded);
          setDesignRestoreError(false);
        } catch (e) {
          console.error('[editor design restore]:', e instanceof Error ? e.message : e);
          if (useEditorStore.getState().projectId === targetProjectId) {
            setDesignRestoreError(true);
          }
        }
      })();
      return;
    }

    /* Proyecto archivado: no cargar OTRO proyecto detrás del aviso. El store
     * puede conservar el proyectoId de una visita anterior (SPA): se limpia
     * para que un autosave no escriba en un proyecto ajeno al pedido. */
    if (projectArchived) {
      const store = useEditorStore.getState();
      if (store.projectId !== null) {
        store.restoreState(defaultSnapshot(), null);
      }
      return;
    }

    // Fallback (sin proyecto server-side): último proyecto + draft local.
    void (async () => {
      const server = await loadLatestProject(supabase);
      const draft = loadLocalDraft();
      const store = useEditorStore.getState();
      if (store.projectId) return; // ya inicializado por otra vía
      const useDraft = draftApplies(
        draft,
        server?.projectId && server.updatedAt
          ? { projectId: server.projectId, updatedAt: server.updatedAt }
          : null,
      );
      if (useDraft && draft) {
        store.restoreState(draft.state, server?.projectId ?? null);
        store.markDirty();
      } else if (server) {
        store.restoreState(server.state, server.projectId);
      }
    })();
  }, [initialProject, supabase, devBypass, projectArchived, newProject]);

  /* «Nuevo diseño»: el primer autosave crea el proyecto. En cuanto existe,
   * la URL deja de pedir `nuevo=1` y pasa a apuntar a ESE proyecto: un
   * refresh reabre lo creado en vez de arrancar otro en blanco.
   * El guard contra el store evita navegar con el `projectId` VIEJO de una
   * visita anterior (SPA): sólo cuenta el proyecto que el autosave acaba de
   * crear, después de que el reset a blanco ya limpió el store. */
  useEffect(() => {
    if (!newProject || !projectId) return;
    if (useEditorStore.getState().projectId !== projectId) return;
    router.replace(`/editor?project=${projectId}`, { scroll: false });
  }, [newProject, projectId, router]);

  /* Autosave (debounce 2 s, last-write-wins, borrador offline con backoff).
   * DEV ONLY: en bypass guarda solo el borrador local (sin Supabase). */
  useProjectPersistence(supabase, { localOnly: devBypass });

  /* Pos 10A: link ACTIVO = la versión más nueva que NO expiró (el GET devuelve
   * versiones desc; la primera vigente gana). Se consulta al abrir la Ficha y
   * al cerrar el modal del enlace — así un publish fresco queda ligado al
   * snapshot DNA de la ficha sin estados extra. */
  const loadActiveLinkId = useCallback(async (): Promise<void> => {
    const pid = useEditorStore.getState().projectId;
    if (!pid) {
      setActiveLinkId(null);
      setActiveLinkTitle(null);
      return;
    }
    try {
      const res = await fetch(`/api/links?projectId=${pid}`);
      if (!res.ok) {
        setActiveLinkId(null);
        setActiveLinkTitle(null);
        return;
      }
      const data = (await res.json()) as {
        versions: Array<{ linkId: string; title?: string; expiresAt: string }>;
      };
      const now = Date.now();
      const active = data.versions.find((v) => Date.parse(v.expiresAt) > now) ?? null;
      setActiveLinkId(active?.linkId ?? null);
      setActiveLinkTitle(active?.title ?? null);
    } catch {
      setActiveLinkId(null); // sin red: la ficha sale sin enlace (honesto)
      setActiveLinkTitle(null);
    }
  }, []);

  useEffect(() => {
    if (quoteOpen) void loadActiveLinkId();
  }, [quoteOpen, loadActiveLinkId]);

  useEffect(() => {
    let alive = true;
    fetch('/api/config/pricing')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { amount: number; currency: string; updatedAt: string }) => {
        if (alive) setPrice({ amount: data.amount, currency: data.currency, updatedAt: data.updatedAt });
      })
      .catch(() => alive && setPriceError(true));
    return () => {
      alive = false;
    };
  }, []);

  const priceText = price
    ? new Intl.NumberFormat('es-AR', {
        style: 'currency',
        currency: price.currency,
        maximumFractionDigits: 0,
      }).format(price.amount)
    : null;

  function handleGatedClick(entry: (typeof GATED_ACTIONS)[number]): void {
    /* Ficha Técnica (pos 9): ENTRA libre Y pro — la grilla es la vista previa
     * del snapshot y el access real lo decide el SERVER al pedir el ticket
     * (402 ⇒ Paywall, R7). */
    if (entry.action === 'ficha') {
      setActionHint(null);
      setQuoteOpen(true);
      return;
    }
    if (gate(entry.cap, profile.plan)) {
      if (entry.action === 'foto') {
        void handleFotoHd();
        return;
      }
      /* Pos 10A: el Enlace Comercial YA PUBLICA — abre el modal de versiones;
       * el 402 real (paywall) lo dicta el SERVER al publicar (R8), jamás el
       * cliente: si el claim de plan quedó desactualizado, el modal muestra
       * el Paywall del mismo modo. */
      setLinkOpen(true);
      return;
    }
    // FREE: ningún error técnico — se abre el Paywall (§4 spec_auth).
    setPaywallOpen(true);
  }

  /* ── Pos 9: FOTO HD — ticket R7 + confirmación de desborde + descarga ───── */
  async function handleFotoHd(): Promise<void> {
    if (fotoBusy) return;
    setActionHint(null);
    const s = useEditorStore.getState();
    const activeProduct = resolveProduct(s.mateModel);
    const activeThermo = isThermoProduct(activeProduct) ? activeProduct : null;
    const activeBox = isBoxProduct(activeProduct) ? activeProduct : null;
    const activeBoard = isBoardProduct(activeProduct) ? activeProduct : null;
    const activeMateBox = isMateBoxProduct(activeProduct) ? activeProduct : null;
    /* Torpedo: el chequeo de la Foto HD usa la tira de la banda metálica fija,
     * no la envolvente polar de la virola ni los sliders globales. */
    const activeFixed = isTorpedoProduct(activeProduct) ? activeProduct.fixed : null;
    const activeTorpedo = isTorpedoProduct(activeProduct) ? activeProduct : null;
    const torpedoBandHeightMm = activeTorpedo
      ? (() => {
          const dims = torpedoDimensions(activeTorpedo);
          return dims.bandEngravingTopY - dims.bandEngravingBaseY;
        })()
      : 0;
    const brand = resolveBranding(
      {
        brandName: profile.brandName,
        displayName: profile.baseName,
        logoThumbUrl: profile.logoThumbUrl ?? null,
        instagramHandle: profile.instagramHandle,
      },
      { plan: profile.plan },
    );
    const check = currentOverflowCheck({
      hasDesignAsset: s.designAsset != null,
      inkEnvelope: s.inkEnvelope,
      inkScanDegraded: s.inkScanDegraded,
      baseSideMm:
        s.designAsset?.baseSideMm ??
        activeFixed?.engravingOuterDiameterMm ??
        s.extDiameter,
      extDiameterMm: activeFixed?.engravingOuterDiameterMm ?? s.extDiameter,
      intDiameterMm: activeFixed?.engravingInnerDiameterMm ?? s.intDiameter,
      scalePct: s.design.scale,
      thermo: activeThermo
        ? {
            spec: activeThermo.thermo,
            offsetYPct: s.thermo.offsetYPct,
            aspect: thermoAssetAspect(s.designAsset?.canvas ?? null),
          }
        : null,
      box: activeBox
        ? {
            spec: activeBox.box,
            rotationDeg: s.design.rotation,
            aspect: boxAssetAspect(s.designAsset?.canvas ?? null),
          }
        : null,
      board: activeBoard
        ? {
            spec: activeBoard.board,
            rotationDeg: s.design.rotation,
            aspect: boardAssetAspect(s.designAsset?.canvas ?? null),
          }
        : null,
      matebox: activeMateBox
        ? {
            spec: activeMateBox.matebox,
            aspect: mateBoxAssetAspect(s.designAsset?.canvas ?? null),
          }
        : null,
      torpedo: activeTorpedo ? { bandHeightMm: torpedoBandHeightMm } : null,
    });
    /* Hash ligado al contenido VIGENTE (R7): el mismo contrato de captura de
     * la ficha, sin observaciones (la foto no imprime texto). */
    const snap = captureFichaSnapshot({
      state: {
        mateModel: s.mateModel,
        extDiameter: s.extDiameter,
        intDiameter: s.intDiameter,
        bodyPreset: s.bodyPreset,
        metalPreset: s.metalPreset,
        bodyColor: s.bodyColor,
        virolaColor: s.virolaColor,
        design: s.design,
        thermo: s.thermo,
        box: s.box,
        board: s.board,
        matebox: s.matebox,
      },
      designAssetPresent: s.designAsset != null,
      designAspect: activeMateBox
        ? mateBoxAssetAspect(s.designAsset?.canvas ?? null)
        : activeBoard
          ? boardAssetAspect(s.designAsset?.canvas ?? null)
          : activeBox
            ? boxAssetAspect(s.designAsset?.canvas ?? null)
            : thermoAssetAspect(s.designAsset?.canvas ?? null),
      hasProject: s.projectId != null,
      overflow: check,
      inkDegraded: s.inkScanDegraded,
      brand,
      whatsappE164: profile.whatsappE164,
    });

    setFotoBusy(true);
    try {
      const downloaded = await runFotoHdExport({
        view: {
          mateModel: s.mateModel,
          extDiameterMm: s.extDiameter,
          intDiameterMm: s.intDiameter,
          bodyPreset: s.bodyPreset,
          metalPreset: s.metalPreset,
          bodyColor: s.bodyColor,
          virolaColor: s.virolaColor,
          rotationDeg: s.design.rotation,
          mirror: s.design.mirror,
          scalePct: s.design.scale,
          designAsset: s.designAsset?.canvas ?? null,
          thermo: s.thermo,
          box: s.box,
          board: s.board,
          matebox: s.matebox,
          boxTintApplies: Boolean(s.designAsset),
          imperialBodyDesign: s.imperialBodyAsset
            ? { canvas: s.imperialBodyAsset.canvas, config: s.imperialBody }
            : null,
          imperialBandDesign: s.imperialBandAsset
            ? { canvas: s.imperialBandAsset.canvas, config: s.imperialBand }
            : null,
          torpedoBodyDesign: s.torpedoBodyAsset
            ? { canvas: s.torpedoBodyAsset.canvas, config: s.torpedoBody }
            : null,
        },
        check,
        snapshotHash: snap.hash,
        tallerTitle: brand.title,
        productId: activeProduct.id,
        confirmOverflow: askOverflowConfirm,
        onPaywallRequest: () => setPaywallOpen(true),
        onError: (msg) => setActionHint(msg),
      });
      if (downloaded) setActionHint('Foto HD descargada ✓');
    } finally {
      setFotoBusy(false);
    }
  }

  /* R4 (pos 8): bloqueo de rutas DOM del lienzo SOLO en demo (la protección es
   * honesta: capturas del SO quedan cubiertas por la marca de agua cocida).
   * Blob URLs: NINGUNO se expone desde pos 8 — el asset vive como canvas en
   * memoria de sesión (sin URL descargable que arrastrar). */
  const blockFreeDownload = useCallback((e: React.SyntheticEvent) => e.preventDefault(), []);

  return (
    <div className="flex min-h-screen flex-col">
      {!devBypass && <PlanWatcher userId={userId} />}
      <TopBar
        plan={profile.plan}
        baseName={profile.brandName?.trim() || profile.baseName}
        logoThumbUrl={profile.logoThumbUrl}
        graceDaysLeft={profile.plan === 'pro_grace' ? graceDaysLeft(profile.graceExpiresAt) : null}
        priceText={priceText}
        demoUsed={designAsset != null}
        onUnlockRequest={() => setPaywallOpen(true)}
        contextSlot={renderTitleField('header')}
        wide
      />

      {projectUnavailable && (
        <div className="mx-auto mt-4 w-full max-w-[1440px] px-3 sm:px-5">
          <p
            role="status"
            className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2.5 text-xs leading-relaxed text-warning"
          >
            Ese proyecto no está disponible. Abrimos tu último proyecto guardado.
          </p>
        </div>
      )}

      {projectArchived && !projectId && (
        <div className="mx-auto mt-4 w-full max-w-[1440px] px-3 sm:px-5">
          <div
            role="status"
            className="rounded-xl border border-info/40 bg-info/10 px-3 py-2.5 text-xs leading-relaxed text-info"
          >
            <p>
              <span className="font-semibold">
                {archivedProjectTitle ? `«${archivedProjectTitle}»` : 'Este proyecto'}
              </span>{' '}
              ya no se puede editar. El historial de enlaces y respuestas sigue disponible.
            </p>
            <Link
              href="/enlaces"
              className="mt-1.5 inline-block font-semibold text-info underline underline-offset-2"
            >
              Ver el historial
            </Link>
          </div>
        </div>
      )}

      {designRestoreError && !designAsset && (
        <div className="mx-auto mt-2 w-full max-w-[1440px] px-3 sm:px-5">
          <p
            role="status"
            className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2.5 text-xs leading-relaxed text-warning"
          >
            No pudimos recuperar el diseño guardado. Volvé a cargar el archivo en la sección
            «Diseño» para seguir editando.
          </p>
        </div>
      )}

      <main className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 items-start gap-4 px-3 py-3 pb-28 sm:px-5 sm:py-4 lg:grid-cols-[1fr_390px] lg:gap-5 lg:pb-5">
        {/* Estudio 3D (posiciones 4–7: catálogo + medidas + color + grabado con rotación/
            escala + guías + auto-giro + pulso de desborde) · pos 8 R4: en demo, bloqueo
            DOM del lienzo (contextmenu/arrastre) + watermark cocida (prop watermark). */}
        <section
          className={[
            'relative h-[420px] overflow-hidden rounded-2xl border border-line bg-[#1C1A19] sm:h-[480px] lg:sticky lg:top-20 lg:h-[calc(100vh-6.25rem)] lg:min-h-0 lg:self-start',
            freeDemo ? 'select-none' : '',
          ].join(' ')}
          onContextMenu={freeDemo ? blockFreeDownload : undefined}
          onDragStart={freeDemo ? blockFreeDownload : undefined}
        >
          <StudioScene
            spinning={spinning}
            onUserInteracted={pauseSpin}
            watermark={freeDemo}
            engravingView={engravingView}
          />

          {/* HUD superior: identidad del estudio + producto activo. No captura
              el puntero para no bloquear la órbita. */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3.5 sm:p-4">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex min-w-0 items-center gap-2 rounded-xl border border-line bg-panel/80 px-3 py-1.5 backdrop-blur">
                <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-accent" />
                <span className="text-xs font-semibold tracking-wide text-foreground">Estudio 3D</span>
                <span className="max-w-[52vw] truncate border-l border-line pl-2 text-[11px] text-muted sm:max-w-none">
                  {product.label}
                </span>
              </div>
            </div>
          </div>

          <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden items-center gap-1.5 rounded-lg border border-line bg-black/40 px-2.5 py-1 text-[11px] text-muted-soft backdrop-blur xl:flex">
            <Move3d className="h-3.5 w-3.5 text-accent" aria-hidden />
            Arrastrá para orbitar · Rueda para zoom
          </div>

          {/* R7: barra flotante de la pestaña Estudio 3D — "Girar 360°"/"Pausar"
              + atajo de cámara "Ver grabado"/"Vista general". */}
          <AutoGiroBar
            spinning={spinning}
            onToggle={() => {
              /* Termo: el grabado vive al costado. Girar mientras "Ver grabado"
               * está activo lo saca de cuadro; el giro devuelve la vista
               * general (en los mates la corona se ve girar igual). */
              if (!spinning && thermo) setEngravingView(false);
              setSpinning((v) => !v);
            }}
            engravingView={engravingView}
            engravingLabel={box ? 'Ver estampado' : 'Ver grabado'}
            spinEnabled={!board}
            onToggleEngravingView={() => {
              /* Termo: congelar el giro al entrar al encuadre del grabado
               * (la cámara no puede seguir el giro sin anularlo). */
              if (!engravingView && thermo) setSpinning(false);
              setEngravingView((v) => !v);
            }}
          />
        </section>

        {/* Panel derecho: 3 pasos + dock de acciones fijo. */}
        <aside className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-panel-soft shadow-xl shadow-black/20 lg:sticky lg:top-20 lg:h-[calc(100vh-6.25rem)]">
          {/* Stepper de 3 pasos: reemplaza el índice sticky anterior. */}
          <div className="shrink-0 border-b border-line bg-background/40 p-2.5">
            <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Pasos de configuración">
              <button
                type="button"
                role="tab"
                id="step-tab-1"
                aria-selected={step === 1}
                aria-controls="step-panel-1"
                onClick={() => setStep(1)}
                className={cn(
                  'group flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-all',
                  step === 1
                    ? 'border-accent/50 bg-surface shadow-sm'
                    : 'border-transparent hover:bg-foreground/[.04]',
                )}
              >
                <span className="flex w-full items-center justify-between">
                  <span
                    className={cn(
                      'text-[10px] font-bold uppercase tracking-wider',
                      step === 1 ? 'text-accent' : 'text-muted-soft group-hover:text-muted',
                    )}
                  >
                    Paso 1
                  </span>
                  <CheckCircle2
                    className={cn('h-3.5 w-3.5 text-success', step !== 1 && 'opacity-60')}
                    aria-hidden
                  />
                </span>
                <span
                  className={cn(
                    'mt-0.5 w-full truncate text-xs',
                    step === 1
                      ? 'font-bold text-foreground'
                      : 'font-semibold text-muted group-hover:text-foreground',
                  )}
                >
                  Modelo
                </span>
              </button>

              <button
                type="button"
                role="tab"
                id="step-tab-2"
                aria-selected={step === 2}
                aria-controls="step-panel-2"
                onClick={() => setStep(2)}
                className={cn(
                  'group flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-all',
                  step === 2
                    ? 'border-accent/50 bg-surface shadow-sm'
                    : 'border-transparent hover:bg-foreground/[.04]',
                )}
              >
                <span className="flex w-full items-center justify-between">
                  <span
                    className={cn(
                      'text-[10px] font-bold uppercase tracking-wider',
                      step === 2 ? 'text-accent' : 'text-muted-soft group-hover:text-muted',
                    )}
                  >
                    Paso 2
                  </span>
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      step === 2 ? 'bg-accent' : 'bg-foreground/20',
                    )}
                  />
                </span>
                <span
                  className={cn(
                    'mt-0.5 w-full truncate text-xs',
                    step === 2
                      ? 'font-bold text-foreground'
                      : 'font-semibold text-muted group-hover:text-foreground',
                  )}
                >
                  Materiales
                </span>
              </button>

              <button
                type="button"
                role="tab"
                id="step-tab-3"
                aria-selected={step === 3}
                aria-controls="step-panel-3"
                onClick={() => setStep(3)}
                className={cn(
                  'group flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-all',
                  step === 3
                    ? 'border-accent/50 bg-surface shadow-sm'
                    : 'border-transparent hover:bg-foreground/[.04]',
                )}
              >
                <span className="flex w-full items-center justify-between">
                  <span
                    className={cn(
                      'text-[10px] font-bold uppercase tracking-wider',
                      step === 3 ? 'text-accent' : 'text-muted-soft group-hover:text-muted',
                    )}
                  >
                    Paso 3
                  </span>
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      step === 3 ? 'bg-accent' : 'bg-foreground/20',
                    )}
                  />
                </span>
                <span
                  className={cn(
                    'mt-0.5 w-full truncate text-xs',
                    step === 3
                      ? 'font-bold text-foreground'
                      : 'font-semibold text-muted group-hover:text-foreground',
                  )}
                >
                  Diseño
                </span>
              </button>
            </div>
          </div>

          {/* Contenido del paso activo. Los tres paneles quedan MONTADOS (solo
              se ocultan) para no perder estado local de las tarjetas. */}
          <div
            ref={stepScrollRef}
            className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 [scrollbar-color:rgba(244,241,234,0.14)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-foreground/15 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar]:w-1.5"
          >
            {!profile.exists && (
              <div className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2.5 text-xs leading-relaxed text-warning">
                Completá tu perfil para que tus fichas lleven tu marca.{' '}
                <Link href="/perfil" className="font-semibold underline underline-offset-2">
                  Ir a Perfil
                </Link>
              </div>
            )}

            <div
              id="step-panel-1"
              role="tabpanel"
              aria-labelledby="step-tab-1"
              className={step === 1 ? 'space-y-4' : 'hidden'}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-bold text-foreground">Elegí la pieza base</h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">
                    El color, el grabado y la escala se conservan al cambiar de producto.
                  </p>
                </div>
                <span className="shrink-0 rounded border border-line bg-foreground/[.04] px-2 py-0.5 font-mono text-[11px] text-muted-soft">
                  {CATALOG.length} modelos
                </span>
              </div>

              <div id="panel-producto" className="space-y-4">
                {renderTitleField('panel')}

                <ProductSelector
                  activeId={mateModel}
                  plan={profile.plan}
                  onSelect={setMateModel}
                  onLockedSelect={() => setPaywallOpen(true)}
                />

                {offlineDraft && (
                  <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-[11px] leading-relaxed text-warning">
                    Sin conexión. Tus cambios quedaron guardados en este dispositivo y se
                    sincronizan al reconectar.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setStep(2)}
                className="group flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-panel-raised"
              >
                <span>Continuar a Materiales y Medidas</span>
                <ArrowRight
                  className="h-4 w-4 text-accent transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </button>
            </div>

            <div
              id="step-panel-2"
              role="tabpanel"
              aria-labelledby="step-tab-2"
              className={step === 2 ? 'space-y-4' : 'hidden'}
            >
              <div>
                <h2 className="text-[15px] font-bold text-foreground">
                  {needsDimensions ? 'Materiales y medidas' : 'Materiales'}
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">
                  {needsDimensions
                    ? 'Configurá las terminaciones físicas y las cotas de la virola.'
                    : 'Configurá el color y la terminación del producto.'}
                </p>
              </div>

              {needsDimensions && (
                <section id="panel-medidas" className="scroll-mt-32">
                  {torpedo ? <TorpedoDimensionsCard /> : <DimensionsCard />}
                </section>
              )}

              <section id="panel-materiales" className="scroll-mt-32">
                {board ? (
                  <BoardWoodCard />
                ) : matebox ? (
                  <MateBoxCard />
                ) : box ? (
                  <BoxColorCard />
                ) : thermo ? (
                  <ThermoColorCard />
                ) : (
                  <ColorPickerCard />
                )}
              </section>

              <button
                type="button"
                onClick={() => setStep(3)}
                className="group flex w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-panel-raised"
              >
                <span>Continuar a Arte y Grabado</span>
                <ArrowRight
                  className="h-4 w-4 text-accent transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </button>
            </div>

            <div
              id="step-panel-3"
              role="tabpanel"
              aria-labelledby="step-tab-3"
              className={step === 3 ? 'space-y-4' : 'hidden'}
            >
              <div>
                <h2 className="text-[15px] font-bold text-foreground">Arte y grabado</h2>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">
                  Subí tu vector o logo y ajustá escala y orientación.
                </p>
              </div>

              {(imperial || torpedo) && (
                <div
                  className="grid grid-cols-2 gap-1.5 rounded-xl border border-line bg-background/40 p-1"
                  role="tablist"
                  aria-label="Zonas de diseño"
                >
                  <button
                    type="button"
                    role="tab"
                    id="design-zone-tab-main"
                    aria-selected={designZone === 'main'}
                    aria-controls="design-zone-main"
                    onClick={() => setDesignZone('main')}
                    className={cn(
                      'rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors',
                      designZone === 'main'
                        ? 'border border-line bg-surface text-foreground shadow-sm'
                        : 'text-muted hover:text-foreground',
                    )}
                  >
                    Virola / Banda
                  </button>
                  <button
                    type="button"
                    role="tab"
                    id="design-zone-tab-extra"
                    aria-selected={designZone === 'extra'}
                    aria-controls="design-zone-extra"
                    onClick={() => setDesignZone('extra')}
                    className={cn(
                      'rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors',
                      designZone === 'extra'
                        ? 'border border-line bg-surface text-foreground shadow-sm'
                        : 'text-muted hover:text-foreground',
                    )}
                  >
                    Cuerpo de cuero
                  </button>
                </div>
              )}

              <section id="panel-diseno" className="scroll-mt-32 space-y-4">
                <div
                  id="design-zone-main"
                  role={imperial || torpedo ? 'tabpanel' : undefined}
                  aria-labelledby={imperial || torpedo ? 'design-zone-tab-main' : undefined}
                  className={designZone === 'main' || (!imperial && !torpedo) ? undefined : 'hidden'}
                >
                  <DesignCard />
                </div>
                {imperial && (
                  <div
                    id="design-zone-extra"
                    role="tabpanel"
                    aria-labelledby="design-zone-tab-extra"
                    className={designZone === 'extra' ? undefined : 'hidden'}
                  >
                    <ImperialDesignCard />
                  </div>
                )}
                {torpedo && (
                  <div
                    id="design-zone-extra"
                    role="tabpanel"
                    aria-labelledby="design-zone-tab-extra"
                    className={designZone === 'extra' ? undefined : 'hidden'}
                  >
                    <TorpedoDesignCard />
                  </div>
                )}
              </section>
            </div>
          </div>

          {/* Dock inferior fijo: siempre accesible, en cualquier paso. */}
          <section
            id="panel-exportar"
            aria-label="Exportar"
            className="shrink-0 space-y-2 border-t border-line bg-background/40 p-3.5"
          >
            {actionHint && (
              <div
                role="status"
                className="rounded-lg border border-accent/30 bg-accent/10 px-3 py-2 text-[11px] text-accent"
              >
                {actionHint}
              </div>
            )}

            <Button
              variant="primary"
              size="md"
              className="w-full justify-center shadow-lg shadow-primary/25"
              onClick={() => handleGatedClick(shareEntry)}
            >
              <Link2 className="h-4 w-4" aria-hidden />
              <span>Compartir con tu cliente</span>
              {!gate(shareEntry.cap, profile.plan) && (
                <>
                  <Lock className="h-3.5 w-3.5 text-[#FFF9F5]/70" aria-hidden />
                  <span className="sr-only">Disponible en Plan PRO</span>
                </>
              )}
            </Button>

            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                size="sm"
                className="w-full justify-center"
                onClick={() => handleGatedClick(fichaEntry)}
              >
                <FileDown className="h-3.5 w-3.5 text-accent" aria-hidden />
                <span>Ficha técnica</span>
                {!gate(fichaEntry.cap, profile.plan) && (
                  <>
                    <Lock className="h-3 w-3 text-muted-soft" aria-hidden />
                    <span className="sr-only">Disponible en Plan PRO</span>
                  </>
                )}
              </Button>

              <Button
                variant="secondary"
                size="sm"
                className="w-full justify-center"
                disabled={fotoBusy}
                onClick={() => handleGatedClick(fotoEntry)}
              >
                <Camera className="h-3.5 w-3.5 text-accent" aria-hidden />
                <span>Foto HD</span>
                {!gate(fotoEntry.cap, profile.plan) && (
                  <>
                    <Lock className="h-3 w-3 text-muted-soft" aria-hidden />
                    <span className="sr-only">Disponible en Plan PRO</span>
                  </>
                )}
              </Button>
            </div>

            <p className="text-[11px] leading-relaxed text-muted-soft">
              {profile.plan === 'free'
                ? 'Las descargas y los enlaces para clientes están disponibles en Plan PRO.'
                : 'La ficha y el enlace quedan guardados en Mis enlaces.'}
            </p>
          </section>
        </aside>
      </main>

      <footer className="border-t border-line px-4 pt-5 pb-20 md:pb-5">
        <div className="mx-auto max-w-3xl">
          <LegalFooter variant="compact" />
          <p className="mt-4 text-center text-[11px] text-muted-soft">
            MOCAP 3D · Simulador de mates
          </p>
        </div>
      </footer>

      {/* Pos 9: modal #quoteModal — snapshot inmutable + grilla + export.
          Las observaciones viven en la shell (sesión): sobreviven re-abrir.
          Pos 10A: linkId = enlace VIGENTE del proyecto (PASSTHROUGH al DNA).
          El modal del enlace se apila ENCIMA de la ficha (mismo z, va después
          en el DOM) para generar/compartir sin cerrar la Ficha. */}
      <QuoteModal
        open={quoteOpen}
        onClose={() => setQuoteOpen(false)}
        plan={profile.plan}
        linkId={activeLinkId}
        linkTitle={activeLinkTitle}
        profile={{
          brandName: profile.brandName,
          baseName: profile.baseName,
          workshopSlug: profile.workshopSlug,
          logoThumbUrl: profile.logoThumbUrl ?? null,
          whatsappE164: profile.whatsappE164,
          instagramHandle: profile.instagramHandle,
        }}
        onPaywallRequest={() => setPaywallOpen(true)}
        observaciones={obsText}
        onObservacionesChange={setObsText}
        onGenerateLink={() => setLinkOpen(true)}
      />

      {/* Pos 10A: modal del Enlace Comercial — publish congelado + versiones.
          El caller manda su propio confirm (CTAs "Publicar/Volver"); los
          errores de publish/copiar viven DENTRO del modal (la shell queda
          detrás del overlay). */}
      <LinkModal
        open={linkOpen}
        onClose={() => {
          setLinkOpen(false);
          void loadActiveLinkId(); // un publish fresco queda ligado a la ficha
        }}
        projectId={projectId}
        projectTitle={projectTitle}
        designAsset={designAsset}
        workshopSlug={profile.workshopSlug}
        onPaywallRequest={() => setPaywallOpen(true)}
        onPublishConfirm={(check, ctas) => askOverflowConfirm(check, ctas)}
      />

      {/* R5 spec_escala (pos 9): mini-diálogo de confirmación EXACTA ante desborde
          para la Foto HD y el publish del enlace — va DESPUÉS de los modales que
          lo invocan para quedar visible por encima (mismo z-index). */}
      {overflowConfirm && (
        <div
          ref={overflowDialogRef}
          tabIndex={-1}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm outline-none"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar export con desborde"
          onClick={(e) => {
            if (e.target === e.currentTarget) answerOverflowConfirm(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-warning/45 bg-panel p-5 shadow-2xl">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
              <p className="text-xs leading-relaxed text-warning">
                {isTorpedoProduct(product)
                  ? torpedoOverflowBannerText(overflowConfirm.check)
                  : overflowBannerText(overflowConfirm.check)}
              </p>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => answerOverflowConfirm(true)}>
                {overflowConfirm.ctas[0] ?? 'Exportar de todas formas'}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => answerOverflowConfirm(false)}>
                {overflowConfirm.ctas[1] ?? 'Volver a ajustar'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Paywall al TOPE: lo abren la Ficha y el Enlace (402 server-side), y
          debe quedar por encima de ambos modales. */}
      <PaywallModal
        open={paywallOpen}
        price={price}
        priceError={priceError}
        legalVersions={legalVersions}
        onClose={() => setPaywallOpen(false)}
      />
    </div>
  );
}
